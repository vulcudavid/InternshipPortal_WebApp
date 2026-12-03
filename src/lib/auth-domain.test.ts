import { describe, it, expect, vi, beforeEach } from "vitest";
import { UserRole } from "@prisma/client";
import { isUlbsEmail, isAllowedPublicRegistrationRole } from "./auth";

const mockRegisterUser = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth")>();
  return {
    ...actual,
    registerUser: (...args: unknown[]) => mockRegisterUser(...args),
  };
});

import { registerAction } from "@/app/actions/auth";

function buildRegisterForm(email: string, role: UserRole) {
  const fd = new FormData();
  fd.set("email", email);
  fd.set("password", "ParolaSigura2026!");
  fd.set("firstName", "Test");
  fd.set("lastName", "User");
  fd.set("role", role);
  return fd;
}

describe("Validare domeniu email ULBS (Issue #8)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("respinge @student.ulbsibiu.ro și alte subdomenii/domenii externe în isUlbsEmail", () => {
    expect(isUlbsEmail("alexandru.radu@student.ulbsibiu.ro")).toBe(false);
    expect(isUlbsEmail("cineva@sub.ulbsibiu.ro")).toBe(false);
    expect(isUlbsEmail("user@gmail.com")).toBe(false);
    expect(isUlbsEmail("user@fake-ulbsibiu.ro")).toBe(false);
  });

  it("acceptă exclusiv domeniul @ulbsibiu.ro în isUlbsEmail", () => {
    expect(isUlbsEmail("alexandru.radu@ulbsibiu.ro")).toBe(true);
    expect(isUlbsEmail("  Elena.Marinescu@ULBSIBIU.RO ")).toBe(true);
  });

  it("respinge înregistrarea unui STUDENT cu @student.ulbsibiu.ro în registerAction", async () => {
    const res = await registerAction(
      null,
      buildRegisterForm("ion.popescu@student.ulbsibiu.ro", UserRole.STUDENT)
    );

    expect(res.success).toBe(false);
    expect(res.error).toContain("@ulbsibiu.ro");
    expect(res.error).not.toContain("@student.ulbsibiu.ro");
    expect(mockRegisterUser).not.toHaveBeenCalled();
  });

  it("acceptă înregistrarea unui STUDENT cu @ulbsibiu.ro în registerAction", async () => {
    mockRegisterUser.mockResolvedValue({
      requiresVerification: true,
      email: "ion.popescu@ulbsibiu.ro",
    });

    const res = await registerAction(
      null,
      buildRegisterForm("ion.popescu@ulbsibiu.ro", UserRole.STUDENT)
    );

    expect(res.success).toBe(true);
    expect(res.requiresVerification).toBe(true);
    expect(mockRegisterUser).toHaveBeenCalledTimes(1);
  });

  it("acceptă domenii externe pentru rolul COMPANY_TUTOR în registerAction", async () => {
    mockRegisterUser.mockResolvedValue({
      requiresVerification: false,
      email: "hr@continental-sibiu.com",
    });

    const res = await registerAction(
      null,
      buildRegisterForm("hr@continental-sibiu.com", UserRole.COMPANY_TUTOR)
    );

    expect(res.success).toBe(true);
    expect(mockRegisterUser).toHaveBeenCalledTimes(1);
  });

  it("respinge escaladarea de privilegii cu role=ADMIN în registerAction (Issue #40)", async () => {
    const res = await registerAction(
      null,
      buildRegisterForm("atacator@ulbsibiu.ro", UserRole.ADMIN)
    );

    expect(res.success).toBe(false);
    expect(res.error).toContain("403 Forbidden");
    expect(mockRegisterUser).not.toHaveBeenCalled();
  });

  it("respinge auto-înregistrarea cu role=COORDINATOR în registerAction (Issue #40)", async () => {
    const res = await registerAction(
      null,
      buildRegisterForm("coord.fals@ulbsibiu.ro", UserRole.COORDINATOR)
    );

    expect(res.success).toBe(false);
    expect(res.error).toContain("403 Forbidden");
    expect(mockRegisterUser).not.toHaveBeenCalled();
  });

  it("permite exclusiv STUDENT și COMPANY_TUTOR în isAllowedPublicRegistrationRole", () => {
    expect(isAllowedPublicRegistrationRole(UserRole.STUDENT)).toBe(true);
    expect(isAllowedPublicRegistrationRole(UserRole.COMPANY_TUTOR)).toBe(true);
    expect(isAllowedPublicRegistrationRole(UserRole.ADMIN)).toBe(false);
    expect(isAllowedPublicRegistrationRole(UserRole.COORDINATOR)).toBe(false);
    expect(isAllowedPublicRegistrationRole("SUPERADMIN")).toBe(false);
  });
});
