import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient, getSupabaseCredentials, isSupabaseConfigured } from '@/lib/supabaseServer';
import { isCloudinaryConfigured } from '@/lib/cloudinaryServer';
import { getVerifyEtDiagnostics } from '@/lib/verifyEt';
import { authorizeAdminRequest } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = authorizeAdminRequest(req);
  if (!auth.authorized) {
    return NextResponse.json(
      { success: false, error: auth.error || 'Unauthorized access to admin diagnostics.' },
      { status: 401 }
    );
  }

  let supabaseTableStatus = 'not_checked';
  let supabaseError: string | null = null;
  let tableRowCount = 0;
  let clientInitialized = false;

  const client = getSupabaseClient();
  const creds = getSupabaseCredentials();

  if (client) {
    clientInitialized = true;
    try {
      const { data, error, count } = await client
        .from('registrations')
        .select('id', { count: 'exact' })
        .limit(1);

      if (error) {
        supabaseTableStatus = 'table_error';
        supabaseError = `${error.message} (Code: ${error.code || 'N/A'})`;
      } else {
        supabaseTableStatus = 'connected_ready';
        tableRowCount = count ?? (data?.length || 0);
      }
    } catch (err: unknown) {
      supabaseTableStatus = 'connection_failed';
      supabaseError = err instanceof Error ? err.message : 'Unknown exception connecting to Supabase';
    }
  } else {
    supabaseTableStatus = 'unconfigured';
    supabaseError =
      'Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY) are missing.';
  }

  return NextResponse.json({
    success: true,
    diagnostics: {
      isConfigured: isSupabaseConfigured(),
      clientInitialized,
      usingServiceRole: creds.usingServiceRole,
      supabaseUrl: creds.url || null,
      keyConfigured: Boolean(creds.key),
      status: supabaseTableStatus,
      rowCount: tableRowCount,
      readError: supabaseError,
    },
    verifyEt: getVerifyEtDiagnostics(),
    cloudinary: {
      isConfigured: isCloudinaryConfigured,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME || null,
    },
  });
}
