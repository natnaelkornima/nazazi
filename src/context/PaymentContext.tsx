'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { PaymentSubmission, PaymentStatus } from '../types';
import { canonicalPhone, phoneMatches } from '../lib/validation';
import { normalizePlanAndAmount } from '../lib/planUtils';

export interface DatabaseConnectionInfo {
  isSupabaseConfigured: boolean;
  isFromSupabase: boolean;
  isCloudinaryConfigured: boolean;
  dbError: string | null;
}

interface PaymentContextType {
  submissions: PaymentSubmission[];
  selectedPlanForCheckout: string | null;
  isLoading: boolean;
  connectionInfo: DatabaseConnectionInfo;
  setSelectedPlanForCheckout: (plan: string | null) => void;
  fetchRegistrations: (silent?: boolean) => Promise<void>;
  submitPayment: (data: {
    id?: string;
    userName: string;
    userPhone: string;
    planName: string;
    amount: number;
    screenshotUrl?: string;
    userId?: string;
    userEmail?: string;
    payerName?: string;
    transactionId?: string;
    status?: PaymentStatus;
    verificationMethod?: 'verify_et' | 'manual' | 'sms_verified';
    bank?: string;
    verifiedAt?: string;
    verifyRequestId?: string;
    confirmPlanChange?: boolean;
  }) => Promise<PaymentSubmission>;
  verifyPaymentOnline: (data: {
    reference: string;
    bank?: string;
    name: string;
    phone: string;
    planName: string;
    amount: number;
    screenshotUrl?: string;
    suffix?: string;
    confirmPlanChange?: boolean;
  }) => Promise<{
    success: boolean;
    verified: boolean;
    status: string;
    submission?: PaymentSubmission;
    message?: string;
    error?: string;
    details?: unknown;
    alreadyExists?: boolean;
    currentPlan?: string;
    currentStatus?: string;
    existingRegistration?: unknown;
  }>;
  approvePayment: (id: string, phone?: string) => Promise<void>;
  rejectPayment: (id: string, phone?: string) => Promise<void>;
  updatePaymentPlan: (id: string, planName: string, amount: number, phone?: string) => Promise<void>;
  deletePayment: (id: string, phone?: string) => Promise<void>;
  resetAllData: () => Promise<void>;
  getSubmissionByPhone: (phone: string) => PaymentSubmission | undefined;
  checkStatusLive: (phone: string) => Promise<PaymentSubmission | null>;
}

const PaymentContext = createContext<PaymentContextType | undefined>(undefined);

function getAdminToken(): string {
  if (typeof window === 'undefined') return '';
  return (
    sessionStorage.getItem('nazazi_admin_token') ||
    localStorage.getItem('nazazi_admin_token') ||
    ''
  );
}

function getAdminAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getAdminToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-admin-token'] = token;
  }
  return headers;
}

export const PaymentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [submissions, setSubmissions] = useState<PaymentSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<string | null>(null);
  const [connectionInfo, setConnectionInfo] = useState<DatabaseConnectionInfo>({
    isSupabaseConfigured: false,
    isFromSupabase: false,
    isCloudinaryConfigured: false,
    dbError: null,
  });

  // Remove any legacy browser-cached registrations/tombstones so every device matches Supabase.
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('nazazi_payment_submissions');
        localStorage.removeItem('nazazi_deleted_tombstones');
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const mapRecordToSubmission = (record: {
    id: string;
    name?: string;
    userName?: string;
    phone_number?: string;
    userPhone?: string;
    payment_image_url?: string;
    screenshotUrl?: string;
    plan_name?: string;
    planName?: string;
    amount?: number;
    status?: string;
    created_at?: string;
    submittedAt?: string;
    reviewed_at?: string | null;
    transaction_id?: string;
    transactionId?: string;
    reference?: string;
    verification_method?: string;
    verificationMethod?: string;
    bank?: string;
    verified_at?: string | null;
    verify_request_id?: string | null;
    verifyRequestId?: string | null;
  }): PaymentSubmission => {
    const rawStatus = String(record.status || 'pending').toLowerCase().trim();
    const status: PaymentStatus =
      rawStatus === 'approved' ||
      rawStatus === 'active' ||
      rawStatus === 'verified' ||
      rawStatus === 'completed' ||
      rawStatus === 'success' ||
      rawStatus === 'confirmed' ||
      rawStatus === 'accepted'
        ? 'approved'
        : rawStatus === 'rejected' ||
          rawStatus === 'declined' ||
          rawStatus === 'denied' ||
          rawStatus === 'canceled' ||
          rawStatus === 'cancelled' ||
          rawStatus === 'failed'
        ? 'rejected'
        : 'pending';

    const phone = record.phone_number || record.userPhone || '';
    const name = record.name || record.userName || 'Member';
    const imageUrl = record.payment_image_url || record.screenshotUrl || '';
    const rawPlan = record.plan_name || record.planName;
    const rawAmount = record.amount;
    const { planName: plan, amount } = normalizePlanAndAmount(rawPlan, rawAmount);
    const submittedAt = record.created_at || record.submittedAt || new Date().toISOString();

    const transactionId =
      record.transaction_id ||
      record.transactionId ||
      record.reference ||
      `TXN-${String(record.id).replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase() || 'SUB'}`;

    const rawMethod = record.verification_method || record.verificationMethod;
    const verificationMethod: 'verify_et' | 'manual' =
      rawMethod === 'verify_et' || (status === 'approved' && Boolean(record.transaction_id || record.transactionId))
        ? 'verify_et'
        : 'manual';

    return {
      id: String(record.id),
      userId: `usr_${String(record.id).replace(/\D/g, '').slice(-6) || 'member'}`,
      userName: name,
      userEmail: `${phone.replace(/\D/g, '') || 'user'}@subscriber.nazazi.io`,
      userPhone: phone,
      planName: plan,
      amount,
      currency: 'ETB',
      payerName: name,
      transactionId,
      screenshotUrl: imageUrl,
      status,
      submittedAt,
      reviewedAt: record.reviewed_at || undefined,
      verificationMethod,
      bank: record.bank || undefined,
      verifiedAt: record.verified_at || (status === 'approved' ? record.reviewed_at || undefined : undefined),
      verifyRequestId: record.verify_request_id || record.verifyRequestId || undefined,
    };
  };

  /**
   * Fetches the authoritative list directly from Supabase via /api/admin/registrations.
   * Never merges or resurrects browser-cached records.
   */
  const fetchRegistrations = useCallback(async (silent = false) => {
    const token = getAdminToken();
    if (!token) {
      setSubmissions([]);
      return;
    }

    if (!silent) {
      setIsLoading(true);
    }
    try {
      const res = await fetch('/api/admin/registrations', {
        headers: getAdminAuthHeaders(),
        cache: 'no-store',
      });

      if (res.status === 401 || res.status === 403) {
        setSubmissions([]);
        return;
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.registrations)) {
          const seenIds = new Set<string>();
          const cleanList: PaymentSubmission[] = [];
          for (const raw of data.registrations) {
            const item = mapRecordToSubmission(raw);
            if (item.id && seenIds.has(item.id)) continue;
            if (item.id) seenIds.add(item.id);
            cleanList.push(item);
          }
          setSubmissions(cleanList);
        }
        if (data.connection) {
          setConnectionInfo(data.connection);
        }
      }
    } catch (err) {
      console.warn('Live registrations fetch notice:', err);
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  // Poll Supabase every 3 seconds when authenticated as admin so all devices stay in sync
  useEffect(() => {
    if (getAdminToken()) {
      fetchRegistrations(false);
    }

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (!getAdminToken()) return;
      fetchRegistrations(true);
    }, 3000);

    const handleFocus = () => {
      if (getAdminToken()) {
        fetchRegistrations(true);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleFocus);
      document.addEventListener('visibilitychange', handleFocus);
    }

    return () => {
      clearInterval(interval);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleFocus);
        document.removeEventListener('visibilitychange', handleFocus);
      }
    };
  }, [fetchRegistrations]);

  const submitPayment = async (data: {
    id?: string;
    userName: string;
    userPhone: string;
    planName: string;
    amount: number;
    screenshotUrl?: string;
    userId?: string;
    userEmail?: string;
    payerName?: string;
    transactionId?: string;
    status?: PaymentStatus;
    verificationMethod?: 'verify_et' | 'manual' | 'sms_verified';
    bank?: string;
    verifiedAt?: string;
    verifyRequestId?: string;
    confirmPlanChange?: boolean;
  }): Promise<PaymentSubmission> => {
    if (data.id) {
      return mapRecordToSubmission({
        id: data.id,
        userName: data.userName,
        userPhone: data.userPhone,
        planName: data.planName,
        amount: data.amount,
        screenshotUrl: data.screenshotUrl,
        transactionId: data.transactionId,
        status: data.status,
        verificationMethod: data.verificationMethod,
        bank: data.bank,
        verified_at: data.verifiedAt,
        verify_request_id: data.verifyRequestId,
      });
    }

    const response = await fetch('/api/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: data.userName,
        phone_number: data.userPhone,
        payment_image: data.screenshotUrl || '',
        plan_name: data.planName,
        amount: data.amount,
        transaction_id: data.transactionId,
        bank: data.bank,
        confirmPlanChange: Boolean(data.confirmPlanChange),
      }),
    });

    const resData = await response.json().catch(() => ({}));

    if (response.status === 409) {
      const err = new Error(resData.error || 'Phone number already registered') as Error & {
        alreadyExists?: boolean;
        currentPlan?: string;
        currentStatus?: string;
        existingRegistration?: unknown;
      };
      err.alreadyExists = true;
      err.currentPlan = resData.currentPlan;
      err.currentStatus = resData.currentStatus;
      err.existingRegistration = resData.existingRegistration;
      throw err;
    }

    if (!response.ok || !resData.success || !resData.registration) {
      throw new Error(resData.error || 'Failed to save registration to Supabase.');
    }

    const finalSubmission = mapRecordToSubmission(resData.registration);
    if (getAdminToken()) {
      setSubmissions((prev) => [finalSubmission, ...prev.filter((s) => s.id !== finalSubmission.id)]);
    }
    return finalSubmission;
  };

  /**
   * Online Verification via Verify.et API (Automated Bank Check)
   */
  const verifyPaymentOnline = async (data: {
    reference: string;
    bank?: string;
    name: string;
    phone: string;
    planName: string;
    amount: number;
    screenshotUrl?: string;
    suffix?: string;
    confirmPlanChange?: boolean;
  }) => {
    try {
      const response = await fetch('/api/verify-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      });

      const resJson = await response.json().catch(() => ({}));

      if (resJson.alreadyExists || response.status === 409) {
        return {
          success: false,
          verified: false,
          status: 'exists',
          alreadyExists: true,
          currentPlan: resJson.currentPlan,
          currentStatus: resJson.currentStatus,
          existingRegistration: resJson.existingRegistration,
          error: resJson.error || 'This phone number already has an active registration.',
        };
      }

      if (response.ok && resJson.success && resJson.registration) {
        const finalSubmission = mapRecordToSubmission(resJson.registration);
        if (getAdminToken()) {
          setSubmissions((prev) => [finalSubmission, ...prev.filter((s) => s.id !== finalSubmission.id)]);
        }

        return {
          success: true,
          verified: Boolean(resJson.verified),
          status: resJson.status || (resJson.verified ? 'approved' : 'pending'),
          submission: finalSubmission,
          message: resJson.message,
          details: resJson.verificationDetails,
        };
      }

      return {
        success: false,
        verified: false,
        status: resJson.status || 'failed',
        error: resJson.error || 'Verification failed. Please check your transaction reference.',
      };
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Network error during verification';
      return {
        success: false,
        verified: false,
        status: 'failed',
        error: errorMsg,
      };
    }
  };

  const approvePayment = async (id: string, phone?: string) => {
    const existing = submissions.find((s) => s.id === id);
    const targetPhone = phone || existing?.userPhone || '';

    const res = await fetch('/api/admin/registrations', {
      method: 'PATCH',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ id, phone: targetPhone, status: 'approved' }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to approve registration.');
    }
    await fetchRegistrations(true);
  };

  const rejectPayment = async (id: string, phone?: string) => {
    const existing = submissions.find((s) => s.id === id);
    const targetPhone = phone || existing?.userPhone || '';

    const res = await fetch('/api/admin/registrations', {
      method: 'PATCH',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ id, phone: targetPhone, status: 'rejected' }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to reject registration.');
    }
    await fetchRegistrations(true);
  };

  const updatePaymentPlan = async (id: string, planName: string, amount: number, phone?: string) => {
    const existing = submissions.find((s) => s.id === id);
    const targetPhone = phone || existing?.userPhone || '';

    const res = await fetch('/api/admin/registrations', {
      method: 'PATCH',
      headers: getAdminAuthHeaders(),
      body: JSON.stringify({ id, phone: targetPhone, planName, amount }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to update plan.');
    }
    await fetchRegistrations(true);
  };

  const deletePayment = async (id: string, phone?: string) => {
    const existing = submissions.find((s) => s.id === id);
    const targetPhone = phone || existing?.userPhone || '';

    const params = new URLSearchParams();
    if (id) params.append('id', id);
    if (!id && targetPhone) params.append('phone', targetPhone);

    const res = await fetch(`/api/admin/registrations?${params.toString()}`, {
      method: 'DELETE',
      headers: getAdminAuthHeaders(),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to delete registration.');
    }
    await fetchRegistrations(true);
  };

  const resetAllData = async () => {
    const res = await fetch('/api/admin/registrations?action=reset', {
      method: 'DELETE',
      headers: getAdminAuthHeaders(),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to reset database.');
    }
    setSubmissions([]);
    await fetchRegistrations(true);
  };

  const getSubmissionByPhone = useCallback(
    (phone: string): PaymentSubmission | undefined => {
      if (!phone) return undefined;
      return submissions.find((sub) => phoneMatches(sub.userPhone, phone));
    },
    [submissions]
  );

  /**
   * Live lookup directly against Supabase via /api/registrations?phone=...
   * Never falls back to browser localStorage so every device sees identical status.
   */
  const checkStatusLive = useCallback(async (phone: string): Promise<PaymentSubmission | null> => {
    const raw = (phone || '').trim();
    if (!raw) return null;

    const lookupPhone = canonicalPhone(raw) || raw;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    try {
      const res = await fetch(`/api/registrations?phone=${encodeURIComponent(lookupPhone)}`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.status === 404) {
        return null;
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.registration) {
          return mapRecordToSubmission(data.registration);
        }
      }
      return null;
    } catch (err) {
      clearTimeout(timeoutId);
      console.warn('Live status check network notice:', err);
      return null;
    }
  }, []);

  return (
    <PaymentContext.Provider
      value={{
        submissions,
        selectedPlanForCheckout,
        isLoading,
        connectionInfo,
        setSelectedPlanForCheckout,
        fetchRegistrations,
        submitPayment,
        verifyPaymentOnline,
        approvePayment,
        rejectPayment,
        updatePaymentPlan,
        deletePayment,
        resetAllData,
        getSubmissionByPhone,
        checkStatusLive,
      }}
    >
      {children}
    </PaymentContext.Provider>
  );
};

export const usePayment = () => {
  const context = useContext(PaymentContext);
  if (!context) {
    throw new Error('usePayment must be used within a PaymentProvider');
  }
  return context;
};
