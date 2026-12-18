import { NextRequest, NextResponse } from 'next/server';
import {
  verifyTransactionWithVerifyEt,
  isVerifyEtConfigured,
  parseEthiopianPaymentSms,
  validateSubscriptionAmount,
  validatePaymentReceiver,
  OFFICIAL_NAZAZI_ACCOUNTS,
} from '@/lib/verifyEt';
import {
  saveRegistrationToSupabase,
  getRegistrationByPhone,
  updateRegistrationPlan,
  updateRegistrationStatus,
  isSupabaseConfigured,
} from '@/lib/supabaseServer';
import { validateFullName, validateStrict09Phone } from '@/lib/validation';
import { normalizePlanAndAmount } from '@/lib/planUtils';
import { isRegistrationClosed } from '@/lib/deadlineConfig';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    // 1. Check registration deadline
    if (isRegistrationClosed()) {
      return NextResponse.json(
        {
          success: false,
          error: 'Registration is officially closed. No new registrations are being accepted at this time.',
          isClosed: true,
        },
        { status: 403 }
      );
    }

    // 2. Ensure Supabase database is configured so registrations sync across all devices
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          status: 'failed',
          error:
            'Database is not configured on the server. Please set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment variables.',
        },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawReference = String(
      body.reference || body.transactionId || body.transaction_id || body.receiptNumber || ''
    ).trim();
    const rawBank = String(body.bank || 'auto').trim();
    const rawName = String(body.name || body.userName || body.payerName || '').trim();
    const rawPhone = String(
      body.phone || body.phoneNumber || body.userPhone || body.phone_number || ''
    ).trim();
    const rawPlan = body.planName || body.plan_name || body.plan;
    const rawAmount = body.amount;
    const screenshotUrl = typeof body.screenshotUrl === 'string' ? body.screenshotUrl : typeof body.payment_image_url === 'string' ? body.payment_image_url : '';
    const suffix = typeof body.suffix === 'string' ? body.suffix : undefined;

    // 3. Parse SMS or Transaction Reference intelligently
    const parsedInput = parseEthiopianPaymentSms(rawReference);
    const reference = parsedInput.reference;
    const detectedBank = parsedInput.detectedBank;
    const smsAmount = parsedInput.extractedAmount;
    const bank = rawBank !== 'auto' ? rawBank : (detectedBank || 'auto');

    if (!reference) {
      return NextResponse.json(
        {
          success: false,
          error: 'እባክዎ የትራንዛክሽን መለያ ቁጥር (Transaction ID / Reference Number) ወይም ከባንክ የደረሰዎትን ሙሉ SMS ያስገቡ።',
        },
        { status: 400 }
      );
    }

    const nameValidation = validateFullName(rawName);
    if (!nameValidation.isValid) {
      return NextResponse.json(
        {
          success: false,
          error: nameValidation.error || 'Please enter a valid full name.',
        },
        { status: 400 }
      );
    }

    const phoneValidation = validateStrict09Phone(rawPhone);
    if (!phoneValidation.isValid) {
      return NextResponse.json(
        {
          success: false,
          error: phoneValidation.error || 'Phone number must be in 09 format (10 digits, e.g. 0911234567).',
        },
        { status: 400 }
      );
    }

    const cleanPhone = phoneValidation.cleanPhone;
    const { planName: initialPlanName, amount: initialAmount } = normalizePlanAndAmount(rawPlan, rawAmount);

    // 4. Prevent duplicate registration directly against Supabase
    const confirmPlanChange = Boolean(body.confirmPlanChange || body.changePlan || body.isPlanChange);
    const existingRegistration = await getRegistrationByPhone(cleanPhone);

    if (existingRegistration && !confirmPlanChange) {
      const currentPlan = existingRegistration.plan_name || 'የቀድሞ እቅድ';
      return NextResponse.json(
        {
          success: false,
          alreadyExists: true,
          currentPlan,
          currentStatus: existingRegistration.status,
          currentAmount: existingRegistration.amount,
          error: `ይህ ስልክ ቁጥር (${cleanPhone}) ቀድሞ የተመዘገበ አገልግሎት አለው (${currentPlan})። እቅድዎን መቀየር (Change Plan) ይፈልጋሉ?`,
          errorEn: `This phone number (${cleanPhone}) already has an active registration (${currentPlan}). Would you like to change your plan?`,
          existingRegistration: {
            id: existingRegistration.id,
            name: existingRegistration.name,
            phone_number: existingRegistration.phone_number,
            plan_name: existingRegistration.plan_name,
            amount: existingRegistration.amount,
            status: existingRegistration.status,
          },
        },
        { status: 409 }
      );
    }

    // 5. Ensure Verify.ET is configured explicitly (never fake success)
    if (!isVerifyEtConfigured()) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          status: 'failed',
          error:
            'Verify.ET API key is not configured on the server. Please set VERIFY_ET_API_KEY in environment variables.',
        },
        { status: 503 }
      );
    }

    // 6. Verify with Verify.ET directly
    const expectedSettlement =
      bank === 'cbe' || detectedBank === 'cbe'
        ? OFFICIAL_NAZAZI_ACCOUNTS.cbe.accountNumber
        : bank === 'telebirr' || detectedBank === 'telebirr'
        ? OFFICIAL_NAZAZI_ACCOUNTS.telebirr.accountNumber
        : undefined;

    const verification = await verifyTransactionWithVerifyEt({
      reference,
      bank: bank !== 'auto' ? (bank as 'cbe' | 'telebirr' | 'cbebirr' | 'dashen' | 'boa' | 'awash' | 'siinqee' | 'kaafiebirr' | 'mpesa') : undefined,
      suffix,
      phoneNumber: cleanPhone,
      settlementAccount: expectedSettlement,
      waitMs: 6000,
    });

    const nowIso = new Date().toISOString();

    if (verification.verified && verification.status === 'success') {
      // Strict receiver account & holder validation
      const receiverValidation = validatePaymentReceiver(verification, bank);
      if (!receiverValidation.isValidReceiver) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            status: 'failed',
            error: receiverValidation.errorAm || receiverValidation.error,
            requestId: verification.requestId,
            receiverName: verification.receiverName,
            receiverAccount: verification.receiverAccount,
          },
          { status: 422 }
        );
      }

      // Strict amount validation (must be confirmed by Verify.ET as 200, 600, or 1000 Birr)
      const paidAmount = verification.amount ?? smsAmount;
      const amountValidation = validateSubscriptionAmount(paidAmount, initialAmount);

      if (!amountValidation.isValidTier || !amountValidation.isCovered) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            status: 'failed',
            error: amountValidation.errorAm || amountValidation.error,
            requestId: verification.requestId,
            paidAmount,
            expectedAmount: initialAmount,
          },
          { status: 422 }
        );
      }

      const finalAmount = amountValidation.matchedAmount;
      const finalPlanName = amountValidation.matchedPlanNameAm;

      if (existingRegistration?.id && confirmPlanChange) {
        const planRes = await updateRegistrationPlan(existingRegistration.id, finalPlanName, finalAmount, cleanPhone);
        const statusRes = await updateRegistrationStatus(existingRegistration.id, 'approved', cleanPhone);
        if (!planRes.success || !statusRes.success) {
          return NextResponse.json(
            {
              success: false,
              verified: false,
              status: 'failed',
              error: planRes.error || statusRes.error || 'Failed to update existing registration in Supabase.',
            },
            { status: 503 }
          );
        }

        const updatedRecord = {
          ...existingRegistration,
          plan_name: finalPlanName,
          amount: finalAmount,
          status: 'approved' as const,
          transaction_id: verification.transactionNumber || reference,
          bank: verification.bank || (bank !== 'auto' ? bank : detectedBank || 'cbe'),
          verification_method: 'verify_et' as const,
          verified_at: nowIso,
          reviewed_at: nowIso,
        };

        return NextResponse.json(
          {
            success: true,
            verified: true,
            status: 'approved',
            message: `ክፍያዎ በ Verify.ET ተረጋግጧል (${finalAmount} ብር)! እቅድዎ ወዲያውኑ ተቀይሯል`,
            registration: updatedRecord,
            savedToSupabase: true,
            verificationDetails: {
              bank: verification.bank || detectedBank,
              amount: finalAmount,
              senderName: verification.senderName,
              receiverName: verification.receiverName,
              timestamp: verification.timestamp,
              transactionNumber: verification.transactionNumber || reference,
              receiptNumber: verification.receiptNumber,
              confirmedBefore: verification.confirmedBefore,
            },
          },
          { status: 200 }
        );
      }

      const { record, savedToSupabase, error: dbError } = await saveRegistrationToSupabase({
        name: rawName,
        phone_number: cleanPhone,
        payment_image_url: screenshotUrl,
        plan_name: finalPlanName,
        amount: finalAmount,
        status: 'approved',
        transaction_id: verification.transactionNumber || reference,
        bank: verification.bank || (bank !== 'auto' ? bank : detectedBank || 'cbe'),
        verification_method: 'verify_et',
        verified_at: nowIso,
        verify_request_id: verification.requestId,
      });

      if (!savedToSupabase || !record) {
        return NextResponse.json(
          {
            success: false,
            verified: true,
            status: 'failed',
            savedToSupabase: false,
            error: dbError || 'Payment was verified, but saving to Supabase failed. Please try again.',
          },
          { status: 503 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          verified: true,
          status: 'approved',
          message: `ክፍያዎ በ Verify.ET ተረጋግጧል (${finalAmount} ብር)! የአገልግሎት ምዝገባዎ ወዲያውኑ ገቢር ሆኗል`,
          registration: record,
          savedToSupabase: true,
          verificationDetails: {
            bank: verification.bank || detectedBank,
            amount: finalAmount,
            senderName: verification.senderName,
            receiverName: verification.receiverName,
            timestamp: verification.timestamp,
            transactionNumber: verification.transactionNumber || reference,
            receiptNumber: verification.receiptNumber,
            confirmedBefore: verification.confirmedBefore,
          },
        },
        { status: 200 }
      );
    }

    // 7. Queued by Verify.ET bank workers — save pending to Supabase
    if (verification.processingStatus === 'queued' || verification.status === 'pending') {
      const { record, savedToSupabase, error: dbError } = await saveRegistrationToSupabase({
        name: rawName,
        phone_number: cleanPhone,
        payment_image_url: screenshotUrl,
        plan_name: initialPlanName,
        amount: isNaN(initialAmount) ? 200 : initialAmount,
        status: 'pending',
        transaction_id: reference,
        bank: verification.bank || (bank !== 'auto' ? bank : detectedBank),
        verification_method: 'verify_et',
        verify_request_id: verification.requestId,
      });

      if (!savedToSupabase || !record) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            status: 'failed',
            error: dbError || 'Could not save pending verification to Supabase.',
          },
          { status: 503 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          verified: false,
          status: 'pending',
          queued: true,
          requestId: verification.requestId,
          message: 'የክፍያ ማረጋገጫ በባንክ በማረጋገጥ ላይ ነው። እባክዎ ጥቂት ሰከንዶች ይጠብቁ...',
          registration: record,
          savedToSupabase: true,
        },
        { status: 202 }
      );
    }

    // 8. Surface Verify.ET configuration/auth errors directly
    if (verification.configError) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          status: 'failed',
          error: verification.errorMessage || 'Verify.ET API key configuration error.',
          requestId: verification.requestId,
        },
        { status: 502 }
      );
    }

    // 9. Explicit not_found or invalid transaction — NEVER silently accept as pending!
    if (verification.status === 'not_found') {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          status: 'not_found',
          error:
            verification.errorMessage ||
            'የተጠቀሰው የክፍያ መረጃ በባንክ አልተገኘም። እባክዎ የትራንዛክሽን ቁጥር ወይም የደረሰኝ ሊንክ በትክክል ያረጋግጡ።',
          requestId: verification.requestId,
        },
        { status: 404 }
      );
    }

    // 10. Transient bank/Verify.ET outage (timeout / 5xx) — save pending so payment isn't lost
    if (verification.transientError) {
      const { record, savedToSupabase } = await saveRegistrationToSupabase({
        name: rawName,
        phone_number: cleanPhone,
        payment_image_url: screenshotUrl,
        plan_name: initialPlanName,
        amount: isNaN(initialAmount) ? 200 : initialAmount,
        status: 'pending',
        transaction_id: reference,
        bank: verification.bank || (bank !== 'auto' ? bank : detectedBank || 'cbe'),
        verification_method: 'manual',
        verify_request_id: verification.requestId,
      });

      if (savedToSupabase && record) {
        return NextResponse.json(
          {
            success: true,
            verified: false,
            status: 'pending',
            queued: true,
            requestId: verification.requestId,
            verificationError: verification.errorMessage,
            message:
              'የባንክ ማረጋገጫ ኔትወርክ ለጊዜው ስላልመለሰ የክፍያ መረጃዎ በመጠባበቅ (Pending) ተመዝግቧል።',
            registration: record,
            savedToSupabase: true,
          },
          { status: 202 }
        );
      }
    }

    // 11. Any other rejection from Verify.ET (e.g. 400 invalid reference format)
    return NextResponse.json(
      {
        success: false,
        verified: false,
        status: 'failed',
        error:
          verification.errorMessage ||
          'የክፍያ ማረጋገጫ አልተሳካም። እባክዎ የትራንዛክሽን ቁጥርዎን በትክክል ያረጋግጡ።',
        requestId: verification.requestId,
      },
      { status: 422 }
    );
  } catch (error: unknown) {
    console.error('Verify payment error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json(
      {
        success: false,
        verified: false,
        error: errorMessage,
      },
      { status: 500 }
    );
  }
}
