import crypto from "crypto";
import { jwtVerify, SignJWT } from "jose";

function getSecret() {
  const secret = process.env.JWT_SECRET || "smkn2parepare-jadwal-jwt-secret-key-2026";
  return new TextEncoder().encode(secret);
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function hashOtp(email: string, otpCode: string): string {
  return crypto
    .createHash("sha256")
    .update(`${email.toLowerCase().trim()}:${otpCode.trim()}`)
    .digest("hex");
}

export async function signOtpResetToken(email: string, otpCode: string): Promise<string> {
  const normalizedEmail = email.toLowerCase().trim();
  return await new SignJWT({
    purpose: "admin-password-reset",
    email: normalizedEmail,
    otpHash: hashOtp(normalizedEmail, otpCode),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getSecret());
}

export async function verifyOtpResetToken(
  token: string,
  email: string,
  otpCode: string
): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (payload.purpose !== "admin-password-reset") return false;
    const normalizedEmail = email.toLowerCase().trim();
    if (payload.email !== normalizedEmail) return false;
    return payload.otpHash === hashOtp(normalizedEmail, otpCode);
  } catch {
    return false;
  }
}
