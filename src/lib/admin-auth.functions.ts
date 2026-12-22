import { createServerFn } from "@tanstack/react-start";
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { z } from "zod";

const ADMIN_EMAIL = process.env["ADMIN_EMAIL"]?.trim().toLowerCase();
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Server configuration is missing ${name}`);
  return value;
}

function safeEqualText(a: string, b: string): boolean {
  const digestA = createHash("sha256").update(a).digest();
  const digestB = createHash("sha256").update(b).digest();
  return timingSafeEqual(digestA, digestB);
}

export const requestAdminEmailCode = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().email(), password: z.string().min(1) }))
  .handler(async ({ data }) => {
    const expectedEmail = required("ADMIN_EMAIL", ADMIN_EMAIL);
    const expectedPassword = required("ADMIN_PASSWORD", process.env["ADMIN_PASSWORD"]);
    const email = data.email.trim().toLowerCase();
    const emailMatches = safeEqualText(email, expectedEmail);
    const passwordMatches = safeEqualText(data.password, expectedPassword);
    if (!emailMatches || !passwordMatches) {
      throw new Error("ইমেইল বা পাসওয়ার্ড সঠিক নয়");
    }

    const sender = required("SMTP_USER", process.env["SMTP_USER"]);
    const appPassword = required("SMTP_APP_PASSWORD", process.env["SMTP_APP_PASSWORD"]);
    const secret = required("ADMIN_OTP_SECRET", process.env["ADMIN_OTP_SECRET"]);
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const expiresAt = Date.now() + CHALLENGE_TTL_MS;
    const signature = createHmac("sha256", secret)
      .update(`${email}:${code}:${expiresAt}`)
      .digest("hex");

    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: sender, pass: appPassword },
    });
    await transporter.sendMail({
      from: sender,
      to: email,
      subject: "Admin login confirmation code",
      text: `Your admin login code is ${code}. It expires in 5 minutes.`,
    });

    return { challenge: `${expiresAt}.${signature}` };
  });

export const verifyAdminEmailCode = createServerFn({ method: "POST" })
  .validator(
    z.object({
      email: z.string().email(),
      code: z.string().regex(/^\d{6}$/),
      challenge: z.string().min(1),
    }),
  )
  .handler(async ({ data }) => {
    const email = data.email.trim().toLowerCase();
    if (email !== ADMIN_EMAIL) return { verified: false };
    const [expiresAtText, signature] = data.challenge.split(".");
    const expiresAt = Number(expiresAtText);
    if (!Number.isSafeInteger(expiresAt) || expiresAt < Date.now() || !/^[a-f0-9]{64}$/.test(signature ?? "")) {
      return { verified: false };
    }

    const secret = required("ADMIN_OTP_SECRET", process.env["ADMIN_OTP_SECRET"]);
    const expected = createHmac("sha256", secret)
      .update(`${email}:${data.code}:${expiresAt}`)
      .digest();
    const actual = Buffer.from(signature, "hex");
    return { verified: actual.length === expected.length && timingSafeEqual(actual, expected) };
  });
