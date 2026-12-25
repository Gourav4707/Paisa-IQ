import { getEnv, isBankProviderConfigured } from '../env.ts';

/**
 * Provider-independent Account Aggregator (AA) adapter contract.
 * Keeps bank sync logic decoupled from any specific vendor (Setu, Finvu, Sahamati, OneMoney).
 * Production connections remain strictly disabled until verified provider credentials are supplied.
 */

export interface ExternalBankTransaction {
  externalId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  type: 'expense' | 'income';
  merchant: string;
  note: string;
  paymentMethod: 'UPI' | 'Cash' | 'Card' | 'Bank';
  category?: string;
}

export interface BankConsentSession {
  consentId: string;
  redirectUrl: string;
  expiresAt: Date;
  provider: string;
}

export interface BankDataAdapter {
  readonly providerName: string;
  readonly isConfigured: boolean;
  createConsentSession(params: {
    userId: number;
    institutionName: string;
    callbackUrl: string;
  }): Promise<BankConsentSession>;
  fetchTransactions(params: {
    consentId: string;
    accessToken: string;
    fromDate: string;
    toDate: string;
  }): Promise<ExternalBankTransaction[]>;
  revokeConsent(consentId: string, accessToken?: string): Promise<void>;
}

export class ProviderNotConfiguredError extends Error {
  readonly code = 'PROVIDER_NOT_CONFIGURED';
  constructor(message = 'Bank Account Aggregator provider credentials are not configured yet.') {
    super(message);
    this.name = 'ProviderNotConfiguredError';
  }
}

class UnconfiguredAccountAggregatorAdapter implements BankDataAdapter {
  readonly providerName: string;
  readonly isConfigured = false;

  constructor(providerName: string) {
    this.providerName = providerName || 'unconfigured';
  }

  async createConsentSession(): Promise<BankConsentSession> {
    throw new ProviderNotConfiguredError();
  }

  async fetchTransactions(): Promise<ExternalBankTransaction[]> {
    throw new ProviderNotConfiguredError();
  }

  async revokeConsent(): Promise<void> {
    // Allow local revocation bookkeeping even when external credentials are absent.
  }
}

export function getBankDataAdapter(): BankDataAdapter {
  const provider = getEnv('BANK_AA_PROVIDER');
  if (!isBankProviderConfigured()) {
    return new UnconfiguredAccountAggregatorAdapter(provider);
  }

  // Real provider HTTP implementation plugs in here once credentials & vendor API schema are supplied.
  return new UnconfiguredAccountAggregatorAdapter(provider);
}

export function getBankIntegrationStatus() {
  const configured = isBankProviderConfigured();
  return {
    configured,
    provider: getEnv('BANK_AA_PROVIDER') || null,
    status: configured ? 'ready' : 'pending_credentials',
    message: configured
      ? 'Account Aggregator provider is configured.'
      : 'Pending provider credentials — production bank connections are disabled. Use CSV statement import or manual entry in the meantime.',
    supportedFallback: 'csv_import',
  };
}
