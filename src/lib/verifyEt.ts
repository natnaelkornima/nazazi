/**
 * Verify.et API Adapter for Nazazi
 *
 * Provides automated verification for Ethiopian banking & mobile money:
 * - Commercial Bank of Ethiopia (CBE) — modern Receipt ID / mbreciept link & legacy FT references
 * - Telebirr (Ethio Telecom) — transactionNumber / receipt link
 * - CBE Birr, Dashen Bank, Bank of Abyssinia, Awash Bank, M-Pesa
 *
 * Secure: Keep all API keys server-side only. Never expose to client bundles.
 */

import http from 'node:http';
import https from 'node:https';
import { URL } from 'node:url';
import {
  type ParsedPaymentInput,
  type ReceiverValidationResult,
  VALID_SUBSCRIPTION_AMOUNTS,
  OFFICIAL_NAZAZI_ACCOUNTS,
  extractNumericAmount,
  validateSubscriptionAmount,
  validatePaymentReceiver,
  parseEthiopianPaymentSms,
  normalizeTransactionReference,
} from './smsParser';

export {
  type ParsedPaymentInput,
  type ReceiverValidationResult,
  VALID_SUBSCRIPTION_AMOUNTS,
  OFFICIAL_NAZAZI_ACCOUNTS,
  extractNumericAmount,
  validateSubscriptionAmount,
  validatePaymentReceiver,
  parseEthiopianPaymentSms,
  normalizeTransactionReference,
};

export interface VerifyEtParams {
  reference: string;
  bank?: 'cbe' | 'telebirr' | 'cbebirr' | 'dashen' | 'boa' | 'awash' | 'siinqee' | 'kaafiebirr' | 'mpesa' | 'auto';
  suffix?: string;
  phoneNumber?: string;
  settlementAccount?: string;
  idempotencyKey?: string;
  waitMs?: number;
}

export interface VerifyEtResult {
  success: boolean;
  verified: boolean;
  status: 'success' | 'pending' | 'not_found' | 'failed';
  processingStatus?: 'completed' | 'queued' | 'running' | 'failed';
  requestId?: string;
  bank?: string;
  amount?: number;
  senderName?: string;
  receiverName?: string;
  receiverAccount?: string;
  settlementAccountMatch?: {
    matched?: boolean;
    ambiguous?: boolean;
    reason?: string;
  };
  transactionNumber?: string;
  receiptNumber?: string;
  timestamp?: string;
  confirmedBefore?: boolean;
  errorMessage?: string;
  errorCode?: string;
  httpStatus?: number;
  configError?: boolean;
  transientError?: boolean;
  raw?: unknown;
}

export function getVerifyEtBaseUrl(): string {
  const raw = (process.env.VERIFY_ET_BASE_URL || 'https://verify.et').trim().replace(/^['"]|['"]$/g, '');
  return raw.replace(/\/+$/, '') || 'https://verify.et';
}

export function getVerifyEtApiKey(): string {
  const key =
    process.env.VERIFY_ET_API_KEY ||
    process.env.VERIFY_BANK_API_KEY ||
    process.env.VERIFY_BANK_ET_API_KEY ||
    '';
  return key.trim().replace(/^['"]|['"]$/g, '');
}

export function isVerifyEtConfigured(): boolean {
  const key = getVerifyEtApiKey();
  return Boolean(key && key.length >= 16);
}

export function getVerifyEtDiagnostics() {
  const key = getVerifyEtApiKey();
  return {
    isConfigured: isVerifyEtConfigured(),
    hasKey: Boolean(key),
    keyPrefixOk: Boolean(key && key.startsWith('VERIFY_BANK_ET_')),
    baseUrl: getVerifyEtBaseUrl(),
  };
}

/**
 * Robust HTTP/HTTPS client forcing IPv4 (family: 4) so Linux containers
 * without active IPv6 routes don't stall on DNS/socket connects.
 */
function verifyEtHttpRequest(
  urlStr: string,
  options: {
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: string;
    timeoutMs?: number;
  },
  retryCount = 0,
  redirectCount = 0
): Promise<{ status: number; ok: boolean; data: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    try {
      const parsedUrl = new URL(urlStr);
      const transport = parsedUrl.protocol === 'http:' ? http : https;
      const reqTimeoutMs = options.timeoutMs || 15000;

      const headers: Record<string, string> = {
        'User-Agent': 'Nazazi-Verifier/1.0',
        Accept: 'application/json',
        ...options.headers,
      };

      if (options.body) {
        headers['Content-Length'] = String(Buffer.byteLength(options.body));
      }

      const req = transport.request(
        parsedUrl,
        {
          method: options.method,
          family: 4,
          headers,
          timeout: reqTimeoutMs,
        },
        (res) => {
          const status = res.statusCode || 500;
          const location = res.headers.location;
          if (
            location &&
            [301, 302, 303, 307, 308].includes(status) &&
            redirectCount < 3
          ) {
            res.resume();
            try {
              const nextUrl = new URL(location, parsedUrl);
              if (nextUrl.protocol === 'https:' || nextUrl.protocol === 'http:') {
                const sameOrigin = nextUrl.host === parsedUrl.host;
                const nextHeaders = sameOrigin
                  ? options.headers
                  : { 'Content-Type': options.headers['Content-Type'] || 'application/json' };
                verifyEtHttpRequest(
                  nextUrl.toString(),
                  { ...options, headers: nextHeaders },
                  retryCount,
                  redirectCount + 1
                )
                  .then(resolve)
                  .catch(reject);
                return;
              }
            } catch {
              // Fall through to normal response handling
            }
          }

          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
          res.on('end', () => {
            const rawBody = Buffer.concat(chunks).toString('utf8');
            let data: Record<string, unknown>;
            try {
              const parsed = JSON.parse(rawBody);
              data = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { raw: rawBody };
            } catch {
              data = { raw: rawBody };
            }
            resolve({
              status,
              ok: status >= 200 && status < 300,
              data,
            });
          });
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error(`Verify.et connection timeout (${Math.round(reqTimeoutMs / 1000)}s)`));
      });

      req.on('error', (err: NodeJS.ErrnoException) => {
        if (retryCount === 0 && (err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT')) {
          setTimeout(() => {
            verifyEtHttpRequest(urlStr, options, retryCount + 1, redirectCount).then(resolve).catch(reject);
          }, 600);
          return;
        }
        reject(err);
      });

      if (options.body) {
        req.write(options.body);
      }
      req.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Verifies a transaction using Verify.et API docs schema:
 * - Telebirr: { bank: "telebirr", transactionNumber, settlementAccount }
 * - CBE modern Receipt ID / mbreciept URL: { bank: "cbe", reference, settlementAccount }
 * - CBE legacy FT reference: { bank: "cbe", reference, accountSuffix, settlementAccount }
 */
export async function verifyTransactionWithVerifyEt(params: VerifyEtParams): Promise<VerifyEtResult> {
  const apiKey = getVerifyEtApiKey();
  if (!apiKey || !isVerifyEtConfigured()) {
    return {
      success: false,
      verified: false,
      status: 'failed',
      configError: true,
      errorCode: 'missing_api_key',
      errorMessage: 'Verify.et API key (VERIFY_ET_API_KEY) is not configured on the server.',
    };
  }

  const parsedInput = normalizeTransactionReference(params.reference);
  const cleanRef = parsedInput.reference;
  const detectedBank = parsedInput.detectedBank;
  if (!cleanRef) {
    return {
      success: false,
      verified: false,
      status: 'failed',
      errorCode: 'missing_reference',
      errorMessage: 'Transaction reference or receipt number is required.',
    };
  }

  const chosenBank =
    params.bank && params.bank !== 'auto'
      ? params.bank
      : (detectedBank as VerifyEtParams['bank'] | undefined);

  const idempotencyKey =
    params.idempotencyKey ||
    `nazazi_${cleanRef.replace(/[^a-zA-Z0-9]/g, '').slice(-16)}_${Date.now()}`;
  const waitMs = params.waitMs ?? 6000;
  const baseUrl = getVerifyEtBaseUrl();

  // Build bank-accurate payload per Verify.et official API docs
  const payload: Record<string, unknown> = {};
  if (chosenBank && chosenBank !== 'auto') {
    payload.bank = chosenBank;
  }

  if (chosenBank === 'telebirr') {
    payload.transactionNumber = cleanRef;
  } else {
    payload.reference = cleanRef;
  }

  const isLegacyCbeFt = chosenBank === 'cbe' && /^FT[0-9A-Za-z]{8,18}$/i.test(cleanRef);
  const defaultCbeSuffix = OFFICIAL_NAZAZI_ACCOUNTS.cbe.accountNumber.slice(-8);

  if (params.suffix) {
    payload.accountSuffix = params.suffix.trim();
  } else if (isLegacyCbeFt) {
    payload.accountSuffix = defaultCbeSuffix;
  }

  if (params.phoneNumber && chosenBank !== 'cbe' && chosenBank !== 'telebirr') {
    payload.phoneNumber = params.phoneNumber.trim();
  }

  // Settlement account verification matching official Nazazi accounts
  const targetSettlementAccount =
    params.settlementAccount ||
    (chosenBank === 'cbe'
      ? OFFICIAL_NAZAZI_ACCOUNTS.cbe.accountNumber
      : chosenBank === 'telebirr'
      ? OFFICIAL_NAZAZI_ACCOUNTS.telebirr.accountNumber
      : undefined);

  if (targetSettlementAccount) {
    payload.settlementAccount = targetSettlementAccount.trim();
  }

  const postVerify = async (bodyPayload: Record<string, unknown>) => {
    const url = `${baseUrl}/api/verify?waitMs=${waitMs}`;
    return verifyEtHttpRequest(url, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Idempotency-Key': idempotencyKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
      timeoutMs: Math.max(15000, waitMs + 9000),
    });
  };

  try {
    let response = await postVerify(payload);
    let resJson = response.data;

    // Compatibility retry if Verify.et asks for alternate parameter names or bare receipt ID on 400
    if (response.status === 400) {
      const msg = JSON.stringify(resJson || {}).toLowerCase();
      if (isLegacyCbeFt && msg.includes('suffix') && !payload.suffix) {
        response = await postVerify({
          ...payload,
          suffix: defaultCbeSuffix,
          accountNumber: OFFICIAL_NAZAZI_ACCOUNTS.cbe.accountNumber,
        });
        resJson = response.data;
      } else if (chosenBank === 'telebirr' && msg.includes('reference') && !payload.reference) {
        response = await postVerify({ ...payload, reference: cleanRef });
        resJson = response.data;
      } else if (chosenBank === 'cbe' && msg.includes('transactionnumber') && !payload.transactionNumber) {
        response = await postVerify({ ...payload, transactionNumber: cleanRef });
        resJson = response.data;
      } else if (chosenBank === 'cbe' && parsedInput.receiptNumber && cleanRef !== parsedInput.receiptNumber) {
        response = await postVerify({ ...payload, reference: parsedInput.receiptNumber });
        resJson = response.data;
      }
    }

    // 401 / 403 — API key authentication/authorization issue
    if (response.status === 401 || response.status === 403) {
      const errorObj = resJson?.error as Record<string, unknown> | undefined;
      return {
        success: false,
        verified: false,
        status: 'failed',
        configError: true,
        httpStatus: response.status,
        errorCode: String(errorObj?.code || 'unauthorized'),
        errorMessage:
          String(errorObj?.message || resJson?.message || 'Verify.et rejected the API key. Please check VERIFY_ET_API_KEY.'),
        raw: resJson,
      };
    }

    // 200 — Check body carefully (even 200 responses may contain ok:false / failed / not_found)
    if (response.status === 200 && resJson) {
      const parsed = parseVerifyEtResponse(resJson, response.status);
      return parsed;
    }

    // 202 — Queued asynchronously; poll briefly before returning pending
    const queuedRequestId = typeof resJson?.requestId === 'string' ? resJson.requestId : undefined;
    if (response.status === 202 && queuedRequestId) {
      for (let i = 0; i < 3; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const polled = await checkVerifyEtStatus(queuedRequestId);
        if (
          polled.processingStatus === 'completed' ||
          polled.status === 'success' ||
          polled.status === 'not_found' ||
          polled.status === 'failed'
        ) {
          return polled;
        }
      }

      return {
        success: true,
        verified: false,
        status: 'pending',
        processingStatus: 'queued',
        requestId: queuedRequestId,
        httpStatus: 202,
        raw: resJson,
        errorMessage: 'Verification queued with Ethiopian bank network. Checking status...',
      };
    }

    // 404 / 400 / 422 / 5xx
    const errorObj = resJson?.error as Record<string, unknown> | undefined;
    const errorCode = String(errorObj?.code || resJson?.code || '').toLowerCase() || undefined;
    const errorMsg = String(
      errorObj?.message ||
        resJson?.errorMessage ||
        resJson?.message ||
        `Verification failed with HTTP status ${response.status}`
    );

    const verificationObj = resJson?.verification as Record<string, unknown> | undefined;
    const isNotFound =
      response.status === 404 ||
      errorCode === 'not_found' ||
      String(verificationObj?.status || '').toLowerCase() === 'not_found' ||
      errorMsg.toLowerCase().includes('not found');

    const isTransient = response.status >= 500 || response.status === 429;

    return {
      success: false,
      verified: false,
      status: isNotFound ? 'not_found' : 'failed',
      httpStatus: response.status,
      errorCode,
      transientError: isTransient,
      errorMessage: errorMsg,
      requestId: typeof resJson?.requestId === 'string' ? resJson.requestId : undefined,
      raw: resJson,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Network error communicating with Verify.et';
    console.error('Verify.et connection error:', err);
    return {
      success: false,
      verified: false,
      status: 'failed',
      transientError: true,
      errorCode: 'network_error',
      errorMessage: message,
    };
  }
}

/**
 * Checks verification status for a queued Verify.et requestId.
 */
export async function checkVerifyEtStatus(requestId: string): Promise<VerifyEtResult> {
  const apiKey = getVerifyEtApiKey();
  if (!apiKey || !isVerifyEtConfigured()) {
    return {
      success: false,
      verified: false,
      status: 'failed',
      configError: true,
      errorMessage: 'Verify.et API key is missing.',
    };
  }

  try {
    const baseUrl = getVerifyEtBaseUrl();
    const url = `${baseUrl}/api/verify/${encodeURIComponent(requestId)}`;
    const response = await verifyEtHttpRequest(url, {
      method: 'GET',
      headers: {
        'x-api-key': apiKey,
      },
      timeoutMs: 12000,
    });

    const resJson = response.data;
    if (!response.ok || !resJson) {
      return {
        success: false,
        verified: false,
        status: response.status === 404 ? 'not_found' : 'failed',
        httpStatus: response.status,
        transientError: response.status >= 500,
        errorMessage: String(resJson?.message || `Status check failed with HTTP ${response.status}`),
      };
    }

    return parseVerifyEtResponse(resJson, response.status);
  } catch (err: unknown) {
    return {
      success: false,
      verified: false,
      status: 'failed',
      transientError: true,
      errorMessage: err instanceof Error ? err.message : 'Failed to query Verify.et status',
    };
  }
}

/**
 * Parses any Verify.et JSON response variant into a standardized VerifyEtResult.
 */
function parseVerifyEtResponse(json: Record<string, unknown>, httpStatus = 200): VerifyEtResult {
  const rawData = json?.data;
  const dataItem = (Array.isArray(rawData) ? rawData[0] : rawData || {}) as Record<string, unknown>;
  const verification = (json?.verification || {}) as Record<string, unknown>;
  const result = (
    verification?.result ||
    dataItem?.result ||
    json?.result ||
    dataItem?.transaction ||
    dataItem?.receipt ||
    dataItem ||
    {}
  ) as Record<string, unknown>;

  const rawStatus = String(
    verification?.status ||
      dataItem?.status ||
      result?.status ||
      json?.status ||
      ''
  )
    .toLowerCase()
    .trim();

  const rawErrorObj = (json?.error || verification?.error || dataItem?.error) as Record<string, unknown> | undefined;
  const hasExplicitFailure =
    json?.success === false ||
    json?.ok === false ||
    rawStatus === 'failed' ||
    rawStatus === 'error' ||
    rawStatus === 'not_found';

  const verified = Boolean(
    !hasExplicitFailure &&
      (dataItem?.verified === true ||
        verification?.verified === true ||
        result?.verified === true ||
        json?.verified === true ||
        rawStatus === 'success' ||
        rawStatus === 'completed' ||
        rawStatus === 'verified')
  );

  const status: 'success' | 'pending' | 'not_found' | 'failed' = verified
    ? 'success'
    : rawStatus === 'not_found'
    ? 'not_found'
    : hasExplicitFailure
    ? 'failed'
    : 'pending';

  const rawProcessing = String(
    verification?.processingStatus ||
      dataItem?.processingStatus ||
      json?.processingStatus ||
      (verified ? 'completed' : hasExplicitFailure ? 'failed' : 'running')
  ).toLowerCase();

  const processingStatus: VerifyEtResult['processingStatus'] =
    rawProcessing === 'completed' || rawProcessing === 'queued' || rawProcessing === 'running' || rawProcessing === 'failed'
      ? rawProcessing
      : verified
      ? 'completed'
      : 'running';

  const amount =
    extractNumericAmount(result?.amount) ??
    extractNumericAmount(dataItem?.amount) ??
    extractNumericAmount(result?.transferredAmount) ??
    extractNumericAmount(dataItem?.transferredAmount) ??
    extractNumericAmount(result?.totalPaidAmount) ??
    extractNumericAmount(dataItem?.totalPaidAmount) ??
    extractNumericAmount(result?.amountValue) ??
    extractNumericAmount(dataItem?.amountValue) ??
    extractNumericAmount(result?.paidAmount) ??
    extractNumericAmount(dataItem?.paidAmount) ??
    extractNumericAmount(verification?.amount) ??
    extractNumericAmount(json?.amount);

  const bank = String(result?.bank || dataItem?.bank || verification?.bank || json?.bank || '').trim() || undefined;
  const senderName =
    String(result?.senderName || dataItem?.senderName || result?.payerName || dataItem?.payerName || '').trim() || undefined;

  const receiverName =
    String(
      result?.receiverName ||
        dataItem?.receiverName ||
        result?.receiver_name ||
        dataItem?.receiver_name ||
        result?.recipientName ||
        dataItem?.recipientName ||
        result?.payeeName ||
        dataItem?.payeeName ||
        result?.creditedName ||
        dataItem?.creditedName ||
        result?.toName ||
        dataItem?.toName ||
        result?.creditorName ||
        dataItem?.creditorName ||
        result?.beneficiaryName ||
        dataItem?.beneficiaryName ||
        ''
    ).trim() || undefined;

  const receiverAccount =
    String(
      result?.receiverAccount ||
        dataItem?.receiverAccount ||
        result?.receiver_account ||
        dataItem?.receiver_account ||
        result?.recipientAccount ||
        dataItem?.recipientAccount ||
        result?.payeeAccount ||
        dataItem?.payeeAccount ||
        result?.toAccount ||
        dataItem?.toAccount ||
        result?.accountNumber ||
        dataItem?.accountNumber ||
        result?.account_number ||
        dataItem?.account_number ||
        result?.creditedAccount ||
        dataItem?.creditedAccount ||
        result?.creditedAccountNumber ||
        dataItem?.creditedAccountNumber ||
        result?.settlementAccount ||
        dataItem?.settlementAccount ||
        result?.receiverPhone ||
        dataItem?.receiverPhone ||
        ''
    ).trim() || undefined;

  const settlementAccountMatch = (
    dataItem?.settlementAccountMatch ||
    result?.settlementAccountMatch ||
    verification?.settlementAccountMatch ||
    json?.settlementAccountMatch ||
    undefined
  ) as VerifyEtResult['settlementAccountMatch'];

  const transactionNumber =
    String(
      result?.transactionNumber ||
        result?.referenceNumber ||
        result?.reference ||
        dataItem?.transactionNumber ||
        dataItem?.referenceNumber ||
        dataItem?.reference ||
        ''
    ).trim() || undefined;

  const receiptNumber =
    String(result?.receiptNumber || dataItem?.receiptNumber || '').trim() || undefined;
  const timestamp =
    String(result?.timestamp || dataItem?.timestamp || result?.date || dataItem?.date || '').trim() || undefined;

  const dataHistory = dataItem?.confirmationHistory as Record<string, unknown> | undefined;
  const resHistory = result?.confirmationHistory as Record<string, unknown> | undefined;
  const confirmedBefore = Boolean(dataHistory?.confirmedBefore || resHistory?.confirmedBefore);

  const errorMessage = String(
    rawErrorObj?.message ||
      verification?.errorMessage ||
      json?.errorMessage ||
      json?.message ||
      (!verified && status === 'not_found'
        ? 'የተጠቀሰው የክፍያ መረጃ በባንክ አልተገኘም። እባክዎ የትራንዛክሽን ቁጥር ወይም የደረሰኝ ሊንክ በትክክል ያስገቡ።'
        : '')
  ).trim() || undefined;

  return {
    success: verified || status === 'success' || (!hasExplicitFailure && (processingStatus === 'queued' || processingStatus === 'running')),
    verified,
    status,
    processingStatus,
    requestId: String(json?.requestId || verification?.requestId || dataItem?.requestId || '').trim() || undefined,
    bank,
    amount,
    senderName,
    receiverName,
    receiverAccount,
    settlementAccountMatch,
    transactionNumber,
    receiptNumber,
    timestamp,
    confirmedBefore,
    httpStatus,
    errorCode: rawErrorObj?.code ? String(rawErrorObj.code) : undefined,
    errorMessage,
    raw: json,
  };
}
