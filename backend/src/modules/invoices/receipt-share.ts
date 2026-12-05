import { createHmac, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../../errors/app-error.js";

export const RECEIPT_SHARE_MAX_SECONDS = 7 * 24 * 60 * 60;
const issuer = "repairtrack-receipt-share";
const audience = "repairtrack-public-receipt-pdf";
const purpose = "receipt-pdf";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const signingKey = () => createHmac("sha256", env.JWT_SECRET).update("repairtrack:receipt-pdf-share:v1", "utf8").digest();
const invalid = () => new AppError(401, "INVALID_RECEIPT_SHARE_LINK", "This receipt link is invalid or expired. Ask the business for a new link.");

export function createReceiptShareToken(receiptId: string, businessId: string, now = new Date()): { token: string; expiresAt: string } {
  if (!uuid.test(receiptId) || !uuid.test(businessId) || !Number.isFinite(now.getTime())) throw invalid();
  const issuedAt = Math.floor(now.getTime() / 1000);
  const expiresAt = issuedAt + RECEIPT_SHARE_MAX_SECONDS;
  const token = jwt.sign({ purpose, businessId, iat: issuedAt, exp: expiresAt }, signingKey(), { algorithm: "HS256", issuer, audience, subject: receiptId, jwtid: randomUUID() });
  return { token, expiresAt: new Date(expiresAt * 1000).toISOString() };
}

export function verifyReceiptShareToken(token: string, now = new Date()): { receiptId: string; businessId: string } {
  try {
    if (token.length > 1200 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) || !Number.isFinite(now.getTime())) throw invalid();
    const currentTime = Math.floor(now.getTime() / 1000);
    const claims = jwt.verify(token, signingKey(), { algorithms: ["HS256"], issuer, audience, clockTimestamp: currentTime, maxAge: `${RECEIPT_SHARE_MAX_SECONDS}s` });
    if (typeof claims !== "object" || claims.purpose !== purpose || typeof claims.sub !== "string" || !uuid.test(claims.sub) || typeof claims.businessId !== "string" || !uuid.test(claims.businessId) || typeof claims.jti !== "string" || !uuid.test(claims.jti)
      || !Number.isSafeInteger(claims.iat) || !Number.isSafeInteger(claims.exp) || claims.iat! > currentTime || claims.exp! <= claims.iat! || claims.exp! - claims.iat! > RECEIPT_SHARE_MAX_SECONDS) throw invalid();
    return { receiptId: claims.sub, businessId: claims.businessId };
  } catch { throw invalid(); }
}

export const receiptShareUrl = (token: string): string => `${env.PUBLIC_WEB_URL.replace(/\/$/, "")}/api/v1/invoices/receipts/shared/${encodeURIComponent(token)}`;
