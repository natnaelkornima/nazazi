import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { canonicalPhone, phoneMatches } from './validation';
import { normalizePlanAndAmount } from './planUtils';

function sanitizeSupabaseUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  let url = rawUrl.trim().replace(/^['"]|['"]$/g, '');
  url = url.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return url;
  }
}

function sanitizeKey(rawKey: string): string {
  if (!rawKey) return '';
  return rawKey.trim().replace(/^['"]|['"]$/g, '');
}

export interface RegistrationRecord {
  id: string;
  name: string;
  phone_number: string;
  payment_image_url: string;
  plan_name?: string;
  amount?: number;
  status?: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_at?: string | null;
  transaction_id?: string;
  bank?: string;
  verification_method?: 'verify_et' | 'manual' | 'sms_verified';
  verified_at?: string | null;
  verify_request_id?: string | null;
}

let cachedClient: SupabaseClient | null = null;
let cachedUrl = '';
let cachedKey = '';

export function getSupabaseCredentials() {
  const url = sanitizeSupabaseUrl(
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      process.env.SUPABASE_DATABASE_URL ||
      ''
  );

  const serviceRoleKey = sanitizeKey(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SERVICE_KEY ||
      process.env.SUPABASE_SECRET_KEY ||
      ''
  );

  const anonKey = sanitizeKey(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.SUPABASE_KEY ||
      ''
  );

  const key = serviceRoleKey || anonKey;
  const usingServiceRole = Boolean(serviceRoleKey);

  const isConfigured = Boolean(
    url &&
      key &&
      !url.toLowerCase().includes('your-project') &&
      !key.toLowerCase().includes('your-supabase') &&
      !url.toLowerCase().includes('placeholder')
  );

  return { url, key, usingServiceRole, isConfigured };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseCredentials().isConfigured;
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, key, isConfigured } = getSupabaseCredentials();
  if (!isConfigured) {
    return null;
  }

  if (cachedClient && cachedUrl === url && cachedKey === key) {
    return cachedClient;
  }

  try {
    cachedUrl = url;
    cachedKey = key;
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
      },
    });
    return cachedClient;
  } catch (err) {
    console.error('Failed to initialize Supabase client:', err);
    return null;
  }
}

export const supabaseServer = getSupabaseClient();

// Kept as a no-op export for API compatibility; Supabase is the single source of truth.
export function getDeletedTombstonesList(): string[] {
  return [];
}

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache')
  );
}

/**
 * Ensures only genuine HTTP/HTTPS links are stored in Supabase (no raw base64 blobs).
 */
function sanitizeImageUrlForSupabase(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (
    (trimmed.startsWith('https://') || trimmed.startsWith('http://')) &&
    !trimmed.includes(';base64,') &&
    trimmed.length < 2000
  ) {
    return trimmed;
  }
  return null;
}

/**
 * Extracts normalized row data directly from a Supabase row.
 */
function extractRowData(row: Record<string, unknown>): RegistrationRecord {
  const idStr = String(row.id || row.uuid || '');

  const nameStr = String(
    row.name ||
      row.full_name ||
      row.fullname ||
      row.user_name ||
      row.username ||
      row.payer_name ||
      row.customer_name ||
      row.client_name ||
      ''
  ).trim();

  const phoneStr = String(
    row.phone_number ||
      row.phone ||
      row.user_phone ||
      row.mobile ||
      row.telephone ||
      ''
  ).trim();

  const imageStr = String(
    row.payment_image_url ||
      row.image_url ||
      row.screenshot_url ||
      row.receipt_url ||
      row.payment_image ||
      row.screenshot ||
      row.receipt ||
      row.file_url ||
      row.url ||
      ''
  ).trim();

  const rawPlanValue =
    row.plan_name ||
    row.plan ||
    row.subscription_plan ||
    row.package ||
    row.tier ||
    row.selected_plan ||
    row.plan_type ||
    row.pricing_plan ||
    row.membership ||
    '';

  const rawAmountValue =
    row.amount !== undefined
      ? row.amount
      : row.price !== undefined
      ? row.price
      : row.fee !== undefined
      ? row.fee
      : row.cost !== undefined
      ? row.cost
      : undefined;

  const rawNotesValue =
    row.notes ||
    row.description ||
    row.remark ||
    row.comment ||
    row.details ||
    '';

  const { planName: planStr, amount: amountVal } = normalizePlanAndAmount(
    rawPlanValue,
    rawAmountValue,
    rawNotesValue
  );

  let rawStatus = String(
    row.status || row.state || row.subscription_status || row.payment_status || ''
  )
    .toLowerCase()
    .trim();

  if (!rawStatus && typeof rawNotesValue === 'string') {
    const statusMatch = rawNotesValue.match(/\[STATUS:\s*([a-zA-Z]+)/i);
    if (statusMatch) {
      rawStatus = statusMatch[1].toLowerCase().trim();
    }
  }

  let status: 'pending' | 'approved' | 'rejected' = 'pending';
  if (
    rawStatus === 'approved' ||
    rawStatus === 'active' ||
    rawStatus === 'verified' ||
    rawStatus === 'completed' ||
    rawStatus === 'success' ||
    rawStatus === 'confirmed' ||
    rawStatus === 'accept' ||
    rawStatus === 'accepted' ||
    row.is_approved === true ||
    row.approved === true ||
    row.is_verified === true ||
    row.verified === true ||
    row.is_active === true ||
    row.active === true ||
    String(row.is_approved) === 'true' ||
    String(row.approved) === 'true' ||
    String(row.is_active) === 'true'
  ) {
    status = 'approved';
  } else if (
    rawStatus === 'rejected' ||
    rawStatus === 'declined' ||
    rawStatus === 'denied' ||
    rawStatus === 'canceled' ||
    rawStatus === 'cancelled' ||
    rawStatus === 'failed' ||
    rawStatus === 'reject' ||
    rawStatus === 'decline' ||
    row.is_rejected === true ||
    row.rejected === true ||
    row.is_declined === true ||
    row.declined === true ||
    String(row.is_rejected) === 'true' ||
    String(row.rejected) === 'true' ||
    String(row.is_declined) === 'true'
  ) {
    status = 'rejected';
  }

  const transactionId =
    row.transaction_id || row.reference || row.txn_id ? String(row.transaction_id || row.reference || row.txn_id).trim() : undefined;
  const bank = row.bank ? String(row.bank).trim() : undefined;
  const rawMethod = row.verification_method ? String(row.verification_method).trim() : undefined;
  const verification_method: RegistrationRecord['verification_method'] =
    rawMethod === 'verify_et' || rawMethod === 'manual' || rawMethod === 'sms_verified'
      ? rawMethod
      : undefined;

  return {
    id: idStr,
    name: nameStr,
    phone_number: phoneStr,
    payment_image_url: imageStr,
    plan_name: planStr,
    amount: amountVal,
    status,
    created_at: String(row.created_at || new Date().toISOString()),
    reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
    transaction_id: transactionId,
    bank,
    verification_method,
    verified_at: row.verified_at ? String(row.verified_at) : null,
    verify_request_id: row.verify_request_id ? String(row.verify_request_id) : null,
  };
}

/**
 * Discovers the active Supabase table live (no stale cache after DB resets/migrations).
 */
async function resolveActiveTable(
  client: SupabaseClient
): Promise<{ tableName: string; columns: Set<string>; error?: string } | null> {
  const candidateTables = ['registrations', 'payments'];

  let lastError: string | undefined;
  for (const tableName of candidateTables) {
    const { data, error } = await client.from(tableName).select('*').limit(1);
    if (!error && Array.isArray(data)) {
      const columns = new Set<string>();
      if (data.length > 0 && data[0] && typeof data[0] === 'object') {
        Object.keys(data[0] as Record<string, unknown>).forEach((k) => columns.add(k.toLowerCase()));
      }
      return { tableName, columns };
    }
    if (error && !isMissingTableError(error)) {
      // Table exists (e.g. RLS blocked select) — return it so caller surfaces the real error
      return { tableName, columns: new Set<string>(), error: `${error.message} (Code: ${error.code || 'N/A'})` };
    }
    if (error) {
      lastError = `${error.message} (Code: ${error.code || 'N/A'})`;
    }
  }

  console.error('Supabase table lookup failed:', lastError);
  return null;
}

/**
 * Strips unknown columns automatically if PostgREST reports a missing column on insert/update.
 */
function extractMissingColumn(errorMessage?: string): string | null {
  if (!errorMessage) return null;
  // PostgREST: Could not find the 'verify_request_id' column of 'registrations' in the schema cache
  const pgrstMatch = errorMessage.match(/Could not find the '([^']+)' column/i);
  if (pgrstMatch && pgrstMatch[1]) return pgrstMatch[1];
  // Postgres: column "verify_request_id" of relation "registrations" does not exist
  const pgMatch = errorMessage.match(/column "([^"]+)" (?:of relation "[^"]+" )?does not exist/i);
  if (pgMatch && pgMatch[1]) return pgMatch[1];
  return null;
}

/**
 * Saves a new registration record directly into Supabase (single source of truth).
 * Never caches or fakes success in local server memory or disk.
 */
export async function saveRegistrationToSupabase(data: {
  name: string;
  phone_number: string;
  payment_image_url?: string;
  plan_name?: string;
  amount?: number;
  status?: 'pending' | 'approved' | 'rejected';
  transaction_id?: string;
  bank?: string;
  verification_method?: 'verify_et' | 'manual' | 'sms_verified';
  verified_at?: string;
  verify_request_id?: string;
}): Promise<{ record: RegistrationRecord | null; savedToSupabase: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      record: null,
      savedToSupabase: false,
      error:
        'Supabase is not configured. Please set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment variables.',
    };
  }

  const nowIso = new Date().toISOString();
  const { planName: normalizedPlanName, amount: normalizedAmount } = normalizePlanAndAmount(
    data.plan_name,
    data.amount
  );
  const safeSupabaseImageUrl = sanitizeImageUrlForSupabase(data.payment_image_url || '');

  const tableInfo = await resolveActiveTable(client);
  if (!tableInfo) {
    return {
      record: null,
      savedToSupabase: false,
      error: 'Supabase table "registrations" does not exist. Please run supabase-schema.sql in your Supabase SQL Editor.',
    };
  }

  const targetTable = tableInfo.tableName;
  const knownCols = tableInfo.columns;

  const payload: Record<string, unknown> = {};

  if (knownCols.has('full_name') && !knownCols.has('name')) {
    payload.full_name = data.name.trim();
  } else {
    payload.name = data.name.trim();
  }

  if (knownCols.has('phone') && !knownCols.has('phone_number')) {
    payload.phone = data.phone_number.trim();
  } else {
    payload.phone_number = data.phone_number.trim();
  }

  if (safeSupabaseImageUrl !== null || knownCols.size === 0 || knownCols.has('payment_image_url')) {
    if (knownCols.has('image_url') && !knownCols.has('payment_image_url')) {
      payload.image_url = safeSupabaseImageUrl || '';
    } else if (knownCols.has('screenshot_url') && !knownCols.has('payment_image_url')) {
      payload.screenshot_url = safeSupabaseImageUrl || '';
    } else {
      payload.payment_image_url = safeSupabaseImageUrl || '';
    }
  }

  if (knownCols.size === 0 || knownCols.has('plan_name')) {
    payload.plan_name = normalizedPlanName;
  } else if (knownCols.has('plan')) {
    payload.plan = normalizedPlanName;
  }

  if (knownCols.size === 0 || knownCols.has('amount')) {
    payload.amount = normalizedAmount;
  } else if (knownCols.has('price')) {
    payload.price = normalizedAmount;
  }

  if (knownCols.size === 0 || knownCols.has('status')) {
    payload.status = data.status || 'pending';
  }

  if (data.status === 'approved') {
    payload.reviewed_at = data.verified_at || nowIso;
  }

  if (data.transaction_id) {
    if (knownCols.size === 0 || knownCols.has('transaction_id')) {
      payload.transaction_id = data.transaction_id;
    } else if (knownCols.has('reference')) {
      payload.reference = data.transaction_id;
    }
  }

  if (data.bank) {
    payload.bank = data.bank;
  }
  if (data.verification_method) {
    payload.verification_method = data.verification_method;
  }
  if (data.verified_at) {
    payload.verified_at = data.verified_at;
  }
  if (data.verify_request_id) {
    payload.verify_request_id = data.verify_request_id;
  }

  // Insert with adaptive stripping of optional missing columns (max 6 retries)
  const workingPayload = { ...payload };
  for (let attempt = 0; attempt < 8; attempt++) {
    const { data: insertedData, error: insertError } = await client
      .from(targetTable)
      .insert([workingPayload])
      .select('*');

    if (!insertError && Array.isArray(insertedData) && insertedData.length > 0) {
      return {
        record: extractRowData(insertedData[0] as Record<string, unknown>),
        savedToSupabase: true,
      };
    }

    if (insertError) {
      const missingCol = extractMissingColumn(insertError.message);
      if (missingCol && missingCol in workingPayload && missingCol !== 'name' && missingCol !== 'phone_number') {
        delete workingPayload[missingCol];
        continue;
      }

      // If insert succeeded without select permission (RLS), retry blind insert
      if (insertError.code === '42501') {
        const { error: blindErr } = await client.from(targetTable).insert([workingPayload]);
        if (!blindErr) {
          return {
            record: {
              id: '',
              name: data.name.trim(),
              phone_number: data.phone_number.trim(),
              payment_image_url: safeSupabaseImageUrl || '',
              plan_name: normalizedPlanName,
              amount: normalizedAmount,
              status: data.status || 'pending',
              created_at: nowIso,
              reviewed_at: data.status === 'approved' ? (data.verified_at || nowIso) : null,
              transaction_id: data.transaction_id,
              bank: data.bank,
              verification_method: data.verification_method,
              verified_at: data.verified_at || null,
              verify_request_id: data.verify_request_id || null,
            },
            savedToSupabase: true,
          };
        }
      }

      return {
        record: null,
        savedToSupabase: false,
        error: `Supabase insert error: ${insertError.message} (Code: ${insertError.code || 'N/A'})`,
      };
    }

    // No error and no data returned (unexpected RLS hide)
    break;
  }

  return {
    record: null,
    savedToSupabase: false,
    error: 'Supabase did not confirm the saved registration.',
  };
}

/**
 * Looks up a single registration directly from Supabase by phone number.
 */
export async function getRegistrationByPhone(phone: string): Promise<RegistrationRecord | null> {
  const rawInput = (phone || '').trim();
  if (!rawInput) return null;

  const client = getSupabaseClient();
  if (!client) return null;

  const cleanDigits = rawInput.replace(/\D/g, '');
  const last8 = cleanDigits.slice(-8);
  const canon = canonicalPhone(rawInput);

  const tableInfo = await resolveActiveTable(client);
  if (!tableInfo) return null;

  const tableName = tableInfo.tableName;
  const phoneCols = ['phone_number', 'phone', 'user_phone', 'mobile'];

  try {
    // 1. Direct indexed suffix lookup using sanitized digits only
    if (/^\d{7,8}$/.test(last8)) {
      for (const colName of phoneCols) {
        if (tableInfo.columns.size > 0 && !tableInfo.columns.has(colName)) continue;

        let query = client
          .from(tableName)
          .select('*')
          .ilike(colName, `%${last8}%`)
          .order('created_at', { ascending: false })
          .limit(1);

        let { data, error } = await query;
        if (error && error.message?.toLowerCase().includes('created_at')) {
          ({ data, error } = await client.from(tableName).select('*').ilike(colName, `%${last8}%`).limit(1));
        }

        if (!error && Array.isArray(data) && data.length > 0) {
          const matched = data.find((row) => {
            const r = row as Record<string, unknown>;
            const rowPhone = String(r[colName] || '');
            return phoneMatches(rowPhone, rawInput);
          });
          if (matched) {
            return extractRowData(matched as Record<string, unknown>);
          }
        }
      }
    }

    // 2. Exact match fallback on canonical / raw input
    for (const colName of phoneCols) {
      if (tableInfo.columns.size > 0 && !tableInfo.columns.has(colName)) continue;
      const targets = Array.from(new Set([rawInput, canon].filter(Boolean)));
      if (targets.length === 0) continue;

      const { data, error } = await client
        .from(tableName)
        .select('*')
        .in(colName, targets)
        .limit(1);

      if (!error && Array.isArray(data) && data.length > 0) {
        return extractRowData(data[0] as Record<string, unknown>);
      }
    }
  } catch (err) {
    console.warn('Supabase getRegistrationByPhone error:', err);
  }

  return null;
}

/**
 * Fetches ALL registrations directly from Supabase (single source of truth).
 * An empty table legitimately returns `registrations: []` with `isFromSupabase: true`.
 */
export async function getAllRegistrations(): Promise<{
  registrations: RegistrationRecord[];
  isFromSupabase: boolean;
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      registrations: [],
      isFromSupabase: false,
      error: 'Supabase credentials are not configured in environment variables.',
    };
  }

  const candidateTables = ['registrations', 'payments'];

  for (const tableName of candidateTables) {
    try {
      const PAGE_SIZE = 1000;
      const allRows: unknown[] = [];
      let page = 0;
      let hasMore = true;
      let hasOrder = true;
      let tableExists = false;
      let queryError: string | undefined;

      while (hasMore) {
        const from = page * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        let query = client.from(tableName).select('*');
        if (hasOrder) {
          query = query.order('created_at', { ascending: false });
        }
        query = query.range(from, to);

        const res = await query;

        if (res.error) {
          if (hasOrder && page === 0 && res.error.message?.toLowerCase().includes('created_at')) {
            hasOrder = false;
            continue;
          }
          if (isMissingTableError(res.error)) {
            break;
          }
          queryError = `${res.error.message} (Code: ${res.error.code || 'N/A'})`;
          tableExists = true;
          break;
        }

        tableExists = true;
        if (!Array.isArray(res.data) || res.data.length === 0) {
          hasMore = false;
          break;
        }

        allRows.push(...res.data);

        if (res.data.length < PAGE_SIZE) {
          hasMore = false;
        } else {
          page++;
          if (page > 100) break;
        }
      }

      if (!tableExists) {
        continue;
      }

      if (queryError) {
        return {
          registrations: [],
          isFromSupabase: false,
          error: queryError,
        };
      }

      const list: RegistrationRecord[] = allRows.map((row) =>
        extractRowData((row && typeof row === 'object' ? row : {}) as Record<string, unknown>)
      );

      return {
        registrations: list,
        isFromSupabase: true,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected database query error';
      return {
        registrations: [],
        isFromSupabase: false,
        error: msg,
      };
    }
  }

  return {
    registrations: [],
    isFromSupabase: false,
    error: 'Supabase table "registrations" was not found. Please run supabase-schema.sql in your Supabase SQL Editor.',
  };
}

/**
 * Updates a registration's plan and amount directly in Supabase.
 */
export async function updateRegistrationPlan(
  id: string,
  planName: string,
  amount: number,
  phoneNumber?: string
): Promise<{ success: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const tableInfo = await resolveActiveTable(client);
  if (!tableInfo) {
    return { success: false, error: 'Supabase table "registrations" was not found.' };
  }

  const payload: Record<string, unknown> = {};
  if (tableInfo.columns.size === 0 || tableInfo.columns.has('plan_name')) {
    payload.plan_name = planName;
  } else if (tableInfo.columns.has('plan')) {
    payload.plan = planName;
  }
  if (tableInfo.columns.size === 0 || tableInfo.columns.has('amount')) {
    payload.amount = amount;
  } else if (tableInfo.columns.has('price')) {
    payload.price = amount;
  }

  const rawPhone = (phoneNumber || '').trim();
  const last8 = rawPhone.replace(/\D/g, '').slice(-8);

  if (id && !id.startsWith('reg_')) {
    const { error } = await client.from(tableInfo.tableName).update(payload).eq('id', id);
    if (!error) return { success: true };
    return { success: false, error: error.message };
  }

  if (/^\d{7,8}$/.test(last8)) {
    const phoneCol = tableInfo.columns.has('phone') && !tableInfo.columns.has('phone_number') ? 'phone' : 'phone_number';
    const { error } = await client.from(tableInfo.tableName).update(payload).ilike(phoneCol, `%${last8}%`);
    if (!error) return { success: true };
    return { success: false, error: error.message };
  }

  return { success: false, error: 'Valid registration ID or phone number is required.' };
}

/**
 * Updates a registration's approval status directly in Supabase.
 */
export async function updateRegistrationStatus(
  id: string,
  status: 'pending' | 'approved' | 'rejected',
  phoneNumber?: string
): Promise<{ success: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const tableInfo = await resolveActiveTable(client);
  if (!tableInfo) {
    return { success: false, error: 'Supabase table "registrations" was not found.' };
  }

  const nowIso = new Date().toISOString();
  const workingPayload: Record<string, unknown> = { status, reviewed_at: nowIso };
  const rawPhone = (phoneNumber || '').trim();
  const last8 = rawPhone.replace(/\D/g, '').slice(-8);

  for (let attempt = 0; attempt < 3; attempt++) {
    let resultError: { message: string } | null = null;

    if (id && !id.startsWith('reg_')) {
      const { error } = await client.from(tableInfo.tableName).update(workingPayload).eq('id', id);
      resultError = error;
    } else if (/^\d{7,8}$/.test(last8)) {
      const phoneCol = tableInfo.columns.has('phone') && !tableInfo.columns.has('phone_number') ? 'phone' : 'phone_number';
      const { error } = await client.from(tableInfo.tableName).update(workingPayload).ilike(phoneCol, `%${last8}%`);
      resultError = error;
    } else {
      return { success: false, error: 'Valid registration ID or phone number is required.' };
    }

    if (!resultError) return { success: true };

    const missingCol = extractMissingColumn(resultError.message);
    if (missingCol && missingCol in workingPayload && missingCol !== 'status') {
      delete workingPayload[missingCol];
      continue;
    }

    return { success: false, error: resultError.message };
  }

  return { success: false, error: 'Failed to update registration status in Supabase.' };
}

/**
 * Deletes a registration directly from Supabase.
 */
export async function deleteRegistration(
  id: string,
  phoneNumber?: string
): Promise<{ success: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Supabase is not configured.' };
  }

  const tableInfo = await resolveActiveTable(client);
  if (!tableInfo) {
    return { success: false, error: 'Supabase table "registrations" was not found.' };
  }

  try {
    if (id && !id.startsWith('reg_')) {
      const { error } = await client.from(tableInfo.tableName).delete().eq('id', id);
      if (error) return { success: false, error: error.message };
      return { success: true };
    }

    const last8 = (phoneNumber || '').replace(/\D/g, '').slice(-8);
    if (/^\d{7,8}$/.test(last8)) {
      const phoneCol = tableInfo.columns.has('phone') && !tableInfo.columns.has('phone_number') ? 'phone' : 'phone_number';
      const { error } = await client.from(tableInfo.tableName).delete().ilike(phoneCol, `%${last8}%`);
      if (error) return { success: false, error: error.message };
      return { success: true };
    }

    return { success: false, error: 'Valid registration ID or phone number is required.' };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'Delete failed.' };
  }
}

/**
 * Resets all registrations directly in Supabase (works for UUID, TEXT, or numeric IDs).
 */
export async function resetAllRegistrations(): Promise<{ success: boolean; count: number; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, count: 0, error: 'Supabase is not configured.' };
  }

  const tableInfo = await resolveActiveTable(client);
  if (!tableInfo) {
    return { success: false, count: 0, error: 'Supabase table "registrations" was not found.' };
  }

  const { error, count } = await client
    .from(tableInfo.tableName)
    .delete({ count: 'exact' })
    .not('id', 'is', null);

  if (error) {
    return { success: false, count: 0, error: error.message };
  }

  return { success: true, count: count ?? 0 };
}

export interface BatchSyncRecordInput {
  id?: string;
  phone?: string;
  phoneNumber?: string;
  userPhone?: string;
  status?: 'pending' | 'approved' | 'rejected';
  planName?: string;
  amount?: number;
  reviewedAt?: string;
}

/**
 * Explicit admin batch update against Supabase only (no local/RAM caches).
 */
export async function batchSyncRegistrations(
  records: BatchSyncRecordInput[]
): Promise<{ success: boolean; updatedCount: number }> {
  if (!Array.isArray(records) || records.length === 0) {
    return { success: true, updatedCount: 0 };
  }

  let updatedCount = 0;
  for (const item of records) {
    const rawPhone = item.phone || item.phoneNumber || item.userPhone;
    if (item.status && ['pending', 'approved', 'rejected'].includes(item.status)) {
      const res = await updateRegistrationStatus(item.id || '', item.status, rawPhone);
      if (res.success) updatedCount++;
    }
    if (item.planName && typeof item.amount === 'number') {
      await updateRegistrationPlan(item.id || '', item.planName, item.amount, rawPhone);
    }
  }

  return { success: true, updatedCount };
}

/**
 * Clears any legacy base64 data URIs from Supabase.
 */
export async function cleanBase64ImagesFromSupabase(): Promise<{
  success: boolean;
  cleanedCount: number;
  message: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      success: false,
      cleanedCount: 0,
      message: 'Supabase is not connected.',
    };
  }

  let cleanedCount = 0;
  const tableInfo = await resolveActiveTable(client);
  if (!tableInfo) {
    return {
      success: false,
      cleanedCount: 0,
      message: 'Supabase table "registrations" was not found.',
    };
  }

  try {
    const { data, error } = await client
      .from(tableInfo.tableName)
      .select('id, payment_image_url')
      .like('payment_image_url', 'data:%')
      .limit(1000);

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const rowId = (row as Record<string, unknown>).id;
        if (rowId) {
          await client.from(tableInfo.tableName).update({ payment_image_url: '' }).eq('id', rowId);
          cleanedCount++;
        }
      }
    }
  } catch (err) {
    console.warn('Error cleaning base64 images:', err);
  }

  return {
    success: true,
    cleanedCount,
    message: `Cleaned ${cleanedCount} base64 image record(s) from Supabase.`,
  };
}
