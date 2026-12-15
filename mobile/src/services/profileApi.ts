import {apiRequest} from './api';

export type CustomerProfile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  email?: string | null;
  avatar_path?: string | null;
};
export type CustomerRecord = {id: string; profile_id: string; profiles: CustomerProfile};

export function customerNameFromProfile(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as {full_name?: unknown; profile?: {full_name?: unknown}};
  const name = typeof record.full_name === 'string' ? record.full_name : record.profile?.full_name;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

export function validateName(value: string): string | null {
  const name = value.trim();
  if (name.length < 2 || name.length > 150) return 'Name must be between 2 and 150 characters.';
  if (!/^[\p{L}\p{M} .'’-]+$/u.test(name)) return 'Name contains unsupported characters.';
  return null;
}

export function validateIndianPhone(value: string): {
  normalized: string | null;
  error: string | null;
} {
  const cleaned = value.trim().replace(/[\s\-()]/g, '');
  let digits = cleaned;
  if (digits.startsWith('+91')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      normalized: null,
      error: 'Please enter a valid 10-digit Indian mobile number starting with 6-9.',
    };
  }
  return {normalized: `+91${digits}`, error: null};
}

export const getCustomerProfile = (accessToken: string) => apiRequest<CustomerRecord>('/customers/me', {accessToken});
export async function updateCustomerName(accessToken: string, fullName: string): Promise<CustomerProfile> {
  const issue = validateName(fullName);
  if (issue) throw new Error(issue);
  return apiRequest<CustomerProfile>('/customers/me', {method: 'PATCH', accessToken, body: {fullName: fullName.trim()}});
}
export async function updateCustomerPhone(accessToken: string, phone: string): Promise<CustomerProfile> {
  const {normalized, error} = validateIndianPhone(phone);
  if (error || !normalized) throw new Error(error || 'Invalid mobile number.');
  return apiRequest<CustomerProfile>('/customers/me', {method: 'PATCH', accessToken, body: {phone: normalized}});
}
export const deleteCustomerAccount = (accessToken: string) =>
  apiRequest<{deleted: boolean; message: string}>('/customers/me', {
    method: 'DELETE',
    accessToken,
  });

