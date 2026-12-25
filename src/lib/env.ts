/**
 * Runtime environment configuration checks.
 * Optional integrations (Razorpay, Account Aggregator) gracefully report
 * unconfigured status instead of crashing or simulating live connections.
 */

export function getEnv(key: string): string {
  return (process.env[key] ?? '').trim();
}

export function isDatabaseConfigured(): boolean {
  return Boolean(
    getEnv('SQL_HOST') &&
      getEnv('SQL_DB_NAME') &&
      (getEnv('SQL_USER') || getEnv('SQL_ADMIN_USER')) &&
      (getEnv('SQL_PASSWORD') || getEnv('SQL_ADMIN_PASSWORD')),
  );
}

export function isGeminiConfigured(): boolean {
  return Boolean(getEnv('GEMINI_API_KEY'));
}

export function isRazorpayConfigured(): boolean {
  return Boolean(getEnv('RAZORPAY_KEY_ID') && getEnv('RAZORPAY_KEY_SECRET'));
}

export function isRazorpayWebhookConfigured(): boolean {
  return Boolean(getEnv('RAZORPAY_WEBHOOK_SECRET'));
}

export function isBankProviderConfigured(): boolean {
  return Boolean(
    getEnv('BANK_AA_PROVIDER') &&
      getEnv('BANK_AA_API_URL') &&
      getEnv('BANK_AA_CLIENT_ID') &&
      getEnv('BANK_AA_CLIENT_SECRET') &&
      getEnv('BANK_TOKEN_ENCRYPTION_KEY').length >= 32,
  );
}

export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();
  const appUrl = getEnv('APP_URL');
  if (appUrl) {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // ignore malformed URL
    }
  }
  const extra = getEnv('ALLOWED_ORIGINS');
  if (extra) {
    for (const part of extra.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        origins.add(new URL(trimmed).origin);
      } catch {
        // ignore malformed origin
      }
    }
  }
  return Array.from(origins);
}
