import crypto from "crypto";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { sendVerificationCodeEmail } from "@/lib/mailer";
import { UserRole, EngineeringDomain } from "@prisma/client";
import { isRateLimited, recordFailedAttempt, resetRateLimit } from "@/lib/rate-limit";

const SESSION_COOKIE_NAME = "web2_session_user_id";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 zile

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET lipsește din variabilele de mediu.");
    }
    return "dev-fallback-secret-local";
  }
  return secret;
}

/**
 * Generează un cod numeric OTP de 6 cifre folosind CSPRNG (crypto.randomInt).
 */
export function generateOtpCode(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function signSessionUserId(
  userId: string,
  ttlMs = SESSION_TTL_MS,
  now = Date.now()
): string {
  const exp = now + ttlMs;
  const payloadB64 = Buffer.from(JSON.stringify({ uid: userId, exp }), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadB64)
    .digest("hex");
  return `${payloadB64}.${sig}`;
}

export function verifySessionCookie(
  cookieValue: string | undefined,
  now = Date.now()
): string | null {
  if (!cookieValue) return null;
  const dotIndex = cookieValue.lastIndexOf(".");
  if (dotIndex === -1) return null;

  const payloadB64 = cookieValue.slice(0, dotIndex);
  const sig = cookieValue.slice(dotIndex + 1);
  if (!payloadB64 || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(payloadB64)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "hex");
  const expectedBuf = Buffer.from(expectedSig, "hex");
  if (sigBuf.length === 0 || sigBuf.length !== expectedBuf.length) return null;

  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      uid?: unknown;
      exp?: unknown;
    };
    if (typeof parsed?.uid !== "string" || parsed.uid.length === 0) {
      return null;
    }
    if (typeof parsed?.exp !== "number" || !Number.isFinite(parsed.exp)) {
      return null;
    }
    if (now >= parsed.exp) {
      return null;
    }
    return parsed.uid;
  } catch {
    return null;
  }
}

/**
 * Hash securizat folosind scrypt din modulul nativ Node.js crypto
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString("hex")}`;
}

export function verifyPassword(password: string, combinedHash: string): boolean {
  try {
    const [salt, key] = combinedHash.split(":");
    if (!salt || !key) return false;
    const derivedKey = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(Buffer.from(key, "hex"), derivedKey);
  } catch {
    return false;
  }
}

/**
 * Verifică dacă adresa de email aparține domeniului instituțional ULBS (@ulbsibiu.ro)
 */
export function isUlbsEmail(email: string): boolean {
  if (!email || !email.includes("@")) return false;
  const domain = email.toLowerCase().trim().split("@")[1];
  if (!domain) return false;
  return domain === "ulbsibiu.ro";
}

/**
 * Înregistrare student cu verificare obligatorie prin cod OTP din 6 cifre (@ulbsibiu.ro)
 */
export async function registerStudent(params: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  specialization?: string;
  studyYear?: number;
  group?: string;
  domain?: EngineeringDomain;
}) {
  const email = params.email.toLowerCase().trim();

  if (!isUlbsEmail(email)) {
    throw new Error(
      "Înregistrarea studenților este permisă exclusiv cu adresa de email instituțională (@ulbsibiu.ro)."
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw new Error("Un cont cu această adresă de email există deja.");
  }

  const passwordHash = hashPassword(params.password);

  // Generare cod numeric aleatoriu din 6 cifre folosind CSPRNG
  const code = generateOtpCode();
  const verificationCodeHash = await bcrypt.hash(code, 10);
  const verificationCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minute

  const newUser = await prisma.user.create({
    data: {
      email,
      passwordHash,
      firstName: params.firstName.trim(),
      lastName: params.lastName.trim(),
      role: UserRole.STUDENT,
      emailVerified: false,
      verificationCodeHash,
      verificationCodeExpiresAt,
      isActive: true,
    },
  });

  await prisma.studentProfile.create({
    data: {
      userId: newUser.id,
      faculty: "Facultatea de Inginerie ULBS",
      specialization: params.specialization || "Calculatoare",
      studyYear: Number(params.studyYear) || 3,
      group: params.group || "Grupa 331",
      domain: params.domain || EngineeringDomain.COMPUTER_SCIENCE_IT,
      headline: `Student la ${params.specialization || "Inginerie"}`,
    },
  });

  // Trimitere email cu codul OTP (fără sesiune de login)
  await sendVerificationCodeEmail(
    newUser.email,
    `${newUser.firstName} ${newUser.lastName}`,
    code
  );

  return {
    requiresVerification: true,
    email: newUser.email,
    user: newUser,
  };
}

/**
 * Whitelist strict de roluri permise la auto-înregistrarea publică.
 * Conturile ADMIN și COORDINATOR pot fi create exclusiv prin seed sau de către un ADMIN autentificat.
 */
export const ALLOWED_PUBLIC_REGISTRATION_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.STUDENT,
  UserRole.COMPANY_TUTOR,
]);

export function isAllowedPublicRegistrationRole(role: unknown): role is UserRole {
  return typeof role === "string" && ALLOWED_PUBLIC_REGISTRATION_ROLES.has(role as UserRole);
}

/**
 * Înregistrare utilizator nou cu crearea profilului asociat rolului
 */
export async function registerUser(params: {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  // Date specifice Student
  specialization?: string;
  studyYear?: number;
  group?: string;
  domain?: EngineeringDomain;
  // Date specifice Companie
  companyName?: string;
  cuiCif?: string;
  city?: string;
  address?: string;
}) {
  // Whitelist strict pe server: blocăm escaladarea de privilegii (ADMIN / COORDINATOR)
  if (!isAllowedPublicRegistrationRole(params.role)) {
    throw new Error(
      "403 Forbidden: Auto-înregistrarea este permisă exclusiv pentru rolurile STUDENT și COMPANY_TUTOR."
    );
  }

  // Dacă rolul este STUDENT, aplicăm fluxul obligatoriu cu verificare email prin OTP (@ulbsibiu.ro)
  if (params.role === UserRole.STUDENT) {
    return registerStudent({
      email: params.email,
      password: params.password,
      firstName: params.firstName,
      lastName: params.lastName,
      specialization: params.specialization,
      studyYear: params.studyYear,
      group: params.group,
      domain: params.domain,
    });
  }

  const existingUser = await prisma.user.findUnique({
    where: { email: params.email.toLowerCase().trim() },
  });

  if (existingUser) {
    throw new Error("Un cont cu această adresă de email există deja.");
  }

  const passwordHash = hashPassword(params.password);

  const newUser = await prisma.user.create({
    data: {
      email: params.email.toLowerCase().trim(),
      passwordHash,
      firstName: params.firstName.trim(),
      lastName: params.lastName.trim(),
      role: params.role,
      emailVerified: true, // Companiile partenere sunt pre-activate (sau aprobate de admin)
      isActive: true,
    },
  });

  if (params.role === UserRole.COMPANY_TUTOR) {
    await prisma.companyProfile.create({
      data: {
        userId: newUser.id,
        companyName: params.companyName || "Companie Parteneră",
        cuiCif: params.cuiCif || `RO${Date.now().toString().slice(-8)}`,
        city: params.city || "Sibiu",
        address: params.address || "Str. Principală",
      },
    });
  }

  // Setare sesiune în cookie pentru conturile verificate direct
  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, signSessionUserId(newUser.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 zile
    });
  } catch {
    // ignoră în context de test/scripturi
  }

  return {
    requiresVerification: false,
    email: newUser.email,
    user: newUser,
  };
}

/**
 * Validare cod numeric de verificare din 6 cifre trimis pe email
 */
export async function verifyEmailCode(email: string, code: string) {
  const normalizedEmail = email.toLowerCase().trim();
  const cleanCode = code.trim();
  const otpRateKey = `otp:${normalizedEmail}`;

  const rateCheck = isRateLimited(otpRateKey);
  if (rateCheck.limited) {
    throw new Error(
      `Prea multe încercări eșuate pentru codul OTP. Solicitați un cod nou sau încercați peste ${rateCheck.retryAfterSeconds} secunde.`
    );
  }

  if (!cleanCode || cleanCode.length !== 6) {
    throw new Error("Codul de verificare trebuie să conțină exact 6 cifre.");
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      studentProfile: true,
      companyProfile: true,
    },
  });

  if (!user) {
    throw new Error("Utilizatorul specificat nu a fost găsit.");
  }

  if (user.emailVerified) {
    resetRateLimit(otpRateKey);
    return {
      success: true,
      message: "Adresa de email este deja verificată.",
      alreadyVerified: true,
      user,
    };
  }

  if (!user.verificationCodeHash || !user.verificationCodeExpiresAt) {
    throw new Error("Nu există niciun cod de verificare activ pentru acest cont.");
  }

  if (new Date() > user.verificationCodeExpiresAt) {
    throw new Error("Codul de verificare a expirat. Vă rugăm să solicitați un cod nou.");
  }

  const isMatch = await bcrypt.compare(cleanCode, user.verificationCodeHash);
  if (!isMatch) {
    const attempt = recordFailedAttempt(otpRateKey);
    if (attempt.limited) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          verificationCodeHash: null,
          verificationCodeExpiresAt: null,
        },
      });
      throw new Error(
        "Prea multe încercări eșuate. Codul OTP a fost invalidat; vă rugăm să solicitați un cod nou."
      );
    }
    throw new Error("Codul de verificare introdus este incorect.");
  }

  resetRateLimit(otpRateKey);

  // Marcare email ca verificat și ștergere hash OTP
  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerified: true,
      verificationCodeHash: null,
      verificationCodeExpiresAt: null,
    },
    include: {
      studentProfile: true,
      companyProfile: true,
    },
  });

  // Setare sesiune cookie
  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, signSessionUserId(user.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  } catch {
    // ignoră în context de test
  }

  return {
    success: true,
    message: "Adresa de email a fost verificată cu succes!",
    user: updatedUser,
  };
}

/**
 * Retrimitere cod OTP pe email cu cooldown strict de 60 de secunde
 */
export async function resendVerificationCode(email: string) {
  const normalizedEmail = email.toLowerCase().trim();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!user) {
    throw new Error("Utilizatorul specificat nu a fost găsit.");
  }

  if (user.emailVerified) {
    return {
      success: true,
      message: "Adresa de email este deja verificată.",
      alreadyVerified: true,
    };
  }

  // Verificare cooldown de 60 de secunde
  if (user.verificationCodeExpiresAt) {
    const msUntilExpiry = user.verificationCodeExpiresAt.getTime() - Date.now();
    const cooldownThresholdMs = 14 * 60 * 1000; // Mai mult de 14 minute rămase înseamnă sub 60s scurse

    if (msUntilExpiry > cooldownThresholdMs) {
      const waitSeconds = Math.ceil((msUntilExpiry - cooldownThresholdMs) / 1000);
      const error = new Error(`Vă rugăm să așteptați ${waitSeconds} secunde înainte de a solicita un nou cod.`);
      (error as any).code = "RESEND_COOLDOWN";
      throw error;
    }
  }

  const code = generateOtpCode();
  const verificationCodeHash = await bcrypt.hash(code, 10);
  const verificationCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  resetRateLimit(`otp:${normalizedEmail}`);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      verificationCodeHash,
      verificationCodeExpiresAt,
    },
  });

  await sendVerificationCodeEmail(
    user.email,
    `${user.firstName} ${user.lastName}`,
    code
  );

  return {
    success: true,
    message: "Un nou cod de verificare a fost trimis pe adresa de email.",
  };
}

/**
 * Verifică dacă autentificarea demonstrativă (1-click demo login) este activată
 */
export function isDemoLoginEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";
}

/**
 * Autentificare utilizator
 */
export async function loginUser(email: string, password: string) {
  const normalizedEmail = email.toLowerCase().trim();
  const loginRateKey = `login:${normalizedEmail}`;

  const rateCheck = isRateLimited(loginRateKey);
  if (rateCheck.limited) {
    throw new Error(
      `Prea multe încercări eșuate de autentificare. Încercați din nou peste ${rateCheck.retryAfterSeconds} secunde.`
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      studentProfile: true,
      companyProfile: true,
    },
  });

  if (!user) {
    recordFailedAttempt(loginRateKey);
    throw new Error("Date de autentificare incorecte (email sau parolă greșită).");
  }

  // Blocare autentificare dacă emailul nu a fost verificat (EMAIL_NOT_VERIFIED)
  if (user.emailVerified === false) {
    const error = new Error("EMAIL_NOT_VERIFIED: Adresa de email nu a fost verificată. Vă rugăm să introduceți codul de 6 cifre primit pe email.");
    (error as any).code = "EMAIL_NOT_VERIFIED";
    throw error;
  }

  // Protecție Producție: blocare încercări demo login dacă flag-ul nu este "true"
  const isDemoAccountOrPass =
    user.passwordHash.startsWith("demo_") || password.startsWith("demo_");

  if (isDemoAccountOrPass && !isDemoLoginEnabled()) {
    throw new Error("403 Forbidden: Autentificarea demo este blocată pe server în acest mediu.");
  }

  // Verificare hash parolă (suportă atât scrypt, cât și demo hashes)
  const isMatch =
    user.passwordHash.includes(":") 
      ? verifyPassword(password, user.passwordHash)
      : user.passwordHash === password || user.passwordHash.startsWith("demo_");

  if (!isMatch) {
    recordFailedAttempt(loginRateKey);
    throw new Error("Date de autentificare incorecte (email sau parolă greșită).");
  }

  resetRateLimit(loginRateKey);

  try {
    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, signSessionUserId(user.id), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  } catch {
    // ignoră în context de test/scripturi
  }

  return user;
}

/**
 * Deconectare utilizator
 */
export async function logoutUser() {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(SESSION_COOKIE_NAME);
  } catch {
    // ignoră în context de test
  }
}

/**
 * Obține utilizatorul curent din sesiune
 */
export async function getCurrentUser() {
  try {
    const cookieStore = await cookies();
    const userId = verifySessionCookie(cookieStore.get(SESSION_COOKIE_NAME)?.value);
    if (!userId) return null;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: {
          include: {
            tags: {
              include: { tag: true },
            },
          },
        },
        companyProfile: {
          include: {
            offers: true,
          },
        },
      },
    });

    if (!user || !user.isActive) return null;

    return user;
  } catch {
    return null;
  }
}
