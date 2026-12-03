import { describe, it, expect, beforeEach } from "vitest";
import {
  generateOtpCode,
  signSessionUserId,
  verifySessionCookie,
  SESSION_TTL_MS,
} from "./auth";
import { isRateLimited, recordFailedAttempt, resetRateLimit } from "./rate-limit";
import { validateExternalCvUrl } from "./cv-url";

describe("Security Hardening Suite (Issue #41)", () => {
  beforeEach(() => {
    resetRateLimit();
  });

  describe("1. Generare OTP criptografică", () => {
    it("generează cod numeric de exact 6 cifre (100000..999999)", () => {
      for (let i = 0; i < 20; i++) {
        const code = generateOtpCode();
        expect(code).toMatch(/^\d{6}$/);
        const num = Number(code);
        expect(num).toBeGreaterThanOrEqual(100000);
        expect(num).toBeLessThanOrEqual(999999);
      }
    });
  });

  describe("2. Rate Limiting pe login & OTP", () => {
    it("permite până la 5 încercări, blochează după prag și resetează la succes/fereastră", () => {
      const key = "login:student@ulbsibiu.ro";
      const t0 = 1_700_000_000_000;

      for (let i = 1; i <= 4; i++) {
        const res = recordFailedAttempt(key, 5, 15 * 60 * 1000, t0);
        expect(res.limited).toBe(false);
        expect(isRateLimited(key, 5, 15 * 60 * 1000, t0).limited).toBe(false);
      }

      const fifth = recordFailedAttempt(key, 5, 15 * 60 * 1000, t0);
      expect(fifth.limited).toBe(true);
      expect(isRateLimited(key, 5, 15 * 60 * 1000, t0).limited).toBe(true);

      // După expirarea ferestrei de 15 min, limita este ridicată
      const afterWindow = t0 + 15 * 60 * 1000 + 1;
      expect(isRateLimited(key, 5, 15 * 60 * 1000, afterWindow).limited).toBe(false);

      // Reset explicit (ex. la login reușit)
      recordFailedAttempt("otp:student@ulbsibiu.ro", 5, 15 * 60 * 1000, t0);
      resetRateLimit("otp:student@ulbsibiu.ro");
      expect(isRateLimited("otp:student@ulbsibiu.ro", 5, 15 * 60 * 1000, t0).remaining).toBe(5);
    });
  });

  describe("3. Expirare verificată criptografic în token-ul HMAC de sesiune", () => {
    it("validează token-ul înainte de exp, respinge după exp și respinge payload modificat", () => {
      const now = 1_700_000_000_000;
      const token = signSessionUserId("user-123", SESSION_TTL_MS, now);

      // Valid înainte de expirare
      expect(verifySessionCookie(token, now + 1000)).toBe("user-123");

      // Respins după expirare
      expect(verifySessionCookie(token, now + SESSION_TTL_MS + 1)).toBeNull();

      // Respins dacă payload-ul (exp) este modificat manual fără semnătură validă
      const [, sig] = token.split(".");
      const tamperedPayload = Buffer.from(
        JSON.stringify({ uid: "user-123", exp: now + SESSION_TTL_MS * 10 }),
        "utf8"
      ).toString("base64url");
      expect(verifySessionCookie(`${tamperedPayload}.${sig}`, now + 1000)).toBeNull();
    });

    it("respinge token-uri fără exp sau în format vechi (userId.sig)", () => {
      expect(verifySessionCookie("user-123.deadbeef")).toBeNull();
      expect(verifySessionCookie(undefined)).toBeNull();
    });
  });

  describe("4. Protecție Open Redirect pe link extern CV (validateExternalCvUrl)", () => {
    it("acceptă URL-uri valide https://", () => {
      expect(validateExternalCvUrl("https://drive.google.com/file/d/123/view")).toBe(
        "https://drive.google.com/file/d/123/view"
      );
      expect(validateExternalCvUrl("  https://linkedin.com/in/student-ulbs  ")).toBe(
        "https://linkedin.com/in/student-ulbs"
      );
    });

    it("respinge http://, javascript:, //evil.com, credențiale și localhost", () => {
      expect(() => validateExternalCvUrl("http://example.com/cv.pdf")).toThrow(/https:\/\//i);
      expect(() => validateExternalCvUrl("javascript:alert(1)")).toThrow();
      expect(() => validateExternalCvUrl("data:text/html,<script>alert(1)</script>")).toThrow();
      expect(() => validateExternalCvUrl("//evil.com/phish")).toThrow(/https:\/\//i);
      expect(() => validateExternalCvUrl("https://user:pass@example.com/cv.pdf")).toThrow(
        /credențiale/i
      );
      expect(() => validateExternalCvUrl("https://localhost:3000/admin")).toThrow(/locală/i);
      expect(() => validateExternalCvUrl("https://127.0.0.1/internal")).toThrow(/locală/i);
    });
  });
});
