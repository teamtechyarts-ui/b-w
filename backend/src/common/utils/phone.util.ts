import { BadRequestException } from '@nestjs/common';

/**
 * Validates and normalizes an Indian 10-digit mobile number to E.164 (`+91XXXXXXXXXX`).
 */
export function normalizeIndianPhone(rawPhone: string): string {
  const cleaned = String(rawPhone ?? '')
    .trim()
    .replace(/[\s\-()]/g, '');

  let localDigits = cleaned;
  if (localDigits.startsWith('+91')) {
    localDigits = localDigits.slice(3);
  } else if (localDigits.startsWith('91') && localDigits.length === 12) {
    localDigits = localDigits.slice(2);
  } else if (localDigits.startsWith('0') && localDigits.length === 11) {
    localDigits = localDigits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(localDigits)) {
    throw new BadRequestException(
      'Please enter a valid 10-digit Indian mobile number starting with 6-9.',
    );
  }

  return `+91${localDigits}`;
}
