import { CustomerDetails } from '../types/models';

export interface CustomerValidationErrors {
  name?: string;
  mobile?: string;
  email?: string;
  disclaimer?: string;
  sessions?: string;
}

export function validateGmailAddress(email: string): string | undefined {
  const normalized = email.trim();
  const [localPart, domain] = normalized.split('@');
  if (
    normalized.length > 254 ||
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    domain?.toLowerCase() !== 'gmail.com' ||
    !/^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(localPart)
  ) {
    return 'Enter a valid Gmail address to receive your verification code.';
  }
  return undefined;
}

export function validateCustomerDetails(customer: CustomerDetails): {
  valid: boolean;
  errors: CustomerValidationErrors;
} {
  const errors: CustomerValidationErrors = {};
  const trimmedName = customer.name.trim();
  const digits = customer.mobile.replace(/\D/g, '');

  if (trimmedName.length < 2) {
    errors.name = 'Please enter a name with at least 2 characters.';
  }

  if (digits.length < 10 || digits.length > 13) {
    errors.mobile = 'Please enter a valid mobile number with 10 to 13 digits.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateCheckoutForm(params: {
  customer: CustomerDetails;
  disclaimerAccepted: boolean;
  sessionCount: number;
}): {
  valid: boolean;
  errors: CustomerValidationErrors;
} {
  const { errors } = validateCustomerDetails(params.customer);

  if (params.sessionCount < 1) {
    errors.sessions = 'Please add at least one available gaming session before confirming.';
  }

  if (!params.disclaimerAccepted) {
    errors.disclaimer = 'You must accept the gaming disclaimer to confirm your booking.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
