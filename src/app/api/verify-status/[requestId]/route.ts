import { NextRequest, NextResponse } from 'next/server';
import {
  checkVerifyEtStatus,
  validateSubscriptionAmount,
  validatePaymentReceiver,
} from '@/lib/verifyEt';
import { updateRegistrationStatus } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ requestId: string }> }
) {
  try {
    const { requestId } = await params;
    if (!requestId) {
      return NextResponse.json(
        { success: false, error: 'Request ID is required' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const verification = await checkVerifyEtStatus(requestId);

    if (verification.verified && verification.status === 'success') {
      // 1. Check receiver account & holder (CBE: 1000428935083 / Abel Merga Gonder or Telebirr: 0953886865 / Abel Merga Gonder)
      const receiverValidation = validatePaymentReceiver(verification);
      if (!receiverValidation.isValidReceiver) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            status: 'failed',
            error: receiverValidation.errorAm || receiverValidation.error,
            receiverName: verification.receiverName,
            receiverAccount: verification.receiverAccount,
          },
          { status: 422, headers: NO_CACHE_HEADERS }
        );
      }

      // 2. Check payment amount (strictly 200, 600, or 1000 Birr)
      const amountValidation = validateSubscriptionAmount(verification.amount);
      if (!amountValidation.isValidTier) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            status: 'failed',
            error: amountValidation.errorAm || amountValidation.error,
            amount: verification.amount,
          },
          { status: 422, headers: NO_CACHE_HEADERS }
        );
      }

      const { searchParams } = new URL(req.url);
      const regId = searchParams.get('regId');
      const phone = searchParams.get('phone');

      if (regId || phone) {
        const updateRes = await updateRegistrationStatus(regId || '', 'approved', phone || undefined);
        if (!updateRes.success) {
          return NextResponse.json(
            {
              success: false,
              verified: true,
              status: 'failed',
              error: updateRes.error || 'Payment verified, but failed to update status in Supabase.',
            },
            { status: 503, headers: NO_CACHE_HEADERS }
          );
        }
      }

      return NextResponse.json(
        {
          success: true,
          verified: true,
          status: 'approved',
          message: 'Payment verified successfully by Verify.ET',
          details: {
            bank: verification.bank,
            amount: amountValidation.matchedAmount,
            senderName: verification.senderName,
            receiverName: verification.receiverName,
            timestamp: verification.timestamp,
            transactionNumber: verification.transactionNumber,
          },
        },
        { headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: verification.processingStatus === 'queued' || verification.processingStatus === 'running',
        verified: false,
        status: verification.status,
        processingStatus: verification.processingStatus,
        errorMessage: verification.errorMessage,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    const error = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ success: false, error }, { status: 500, headers: NO_CACHE_HEADERS });
  }
}
