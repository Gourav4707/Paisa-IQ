import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { getAllowedOrigins, getEnv } from './env.ts';

/**
 * Security headers compatible with AI Studio iframe previews.
 * Deliberately omits X-Frame-Options so embedded previews keep working.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Options', 'off');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

/**
 * Restricted CORS middleware — never reflects arbitrary origins with wildcard credentials.
 */
export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  const allowed = getAllowedOrigins();
  const hostOrigin = req.headers.host ? `${req.protocol}://${req.headers.host}` : '';
  const isDevLocal =
    process.env.NODE_ENV !== 'production' &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

  if (origin === hostOrigin || allowed.includes(origin) || isDevLocal) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type,X-Request-Id');
    res.setHeader('Access-Control-Max-Age', '600');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

/**
 * In-memory sliding-window rate limiter keyed by user ID (when authenticated) or IP.
 */
export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  name: string;
  keyFn?: (req: Request) => string;
}) {
  const buckets = new Map<string, number[]>();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const kept = timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) buckets.delete(key);
      else buckets.set(key, kept);
    }
  }, Math.max(options.windowMs, 60_000));
  if (typeof cleanupInterval.unref === 'function') {
    cleanupInterval.unref();
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const authUser = (req as Request & { user?: { uid?: string } }).user?.uid;
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = options.keyFn ? options.keyFn(req) : `${options.name}:${authUser || ip}`;

    const recent = (buckets.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
}

/**
 * Defangs control characters and obvious prompt-delimiter breakouts before passing
 * user-supplied text (merchant names, notes, questions) into LLM context.
 */
export function sanitizeForPrompt(text: string, maxLength = 500): string {
  return String(text ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/```/g, "'''")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Neutralizes spreadsheet formula injection (CWE-1236) when exporting CSV files.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Builds a deterministic SHA-256 deduplication hash for transactions.
 */
export function computeTransactionDedupHash(params: {
  date: string;
  type: string;
  amountPaise: number;
  merchant: string;
  accountId?: number | null;
}): string {
  const normalizedMerchant = params.merchant.toLowerCase().replace(/\s+/g, ' ').trim();
  const payload = [
    params.date.trim(),
    params.type.trim(),
    String(params.amountPaise),
    normalizedMerchant,
    params.accountId ? String(params.accountId) : 'default',
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Derives a 32-byte key from BANK_TOKEN_ENCRYPTION_KEY for AES-256-GCM encryption at rest.
 */
function getEncryptionKey(): Buffer {
  const raw = getEnv('BANK_TOKEN_ENCRYPTION_KEY');
  if (!raw || raw.length < 32) {
    throw new Error('BANK_TOKEN_ENCRYPTION_KEY must be configured (minimum 32 characters).');
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format.');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Constant-time HMAC-SHA256 verification helper (for Razorpay & AA webhooks).
 */
export function verifyHmacSha256(
  payload: string | Buffer,
  signatureHex: string,
  secret: string,
): boolean {
  if (!signatureHex || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
