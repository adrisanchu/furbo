import { describe, expect, it } from "vitest";
import { authErrorMessage, passwordFormSchema, resetPasswordSchema, signUpSchema } from "./auth";

describe("auth validation", () => {
  const identity = { firstName: " Álex ", lastName: " Martín ", nickname: " @AlexM " };

  it("normalises email, names and nickname on sign up", () => {
    const parsed = signUpSchema.parse({ ...identity, email: " Alex@Ejemplo.COM ", password: "12345678" });
    expect(parsed).toEqual({
      firstName: "Álex",
      lastName: "Martín",
      nickname: "alexm",
      email: "alex@ejemplo.com",
      password: "12345678",
    });
  });

  it("requires 8+ character passwords and a valid nickname", () => {
    expect(signUpSchema.safeParse({ ...identity, email: "a@b.es", password: "1234567" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...identity, nickname: "a b", email: "a@b.es", password: "12345678" }).success).toBe(
      false,
    );
  });

  it("checks that both reset passwords match", () => {
    const result = resetPasswordSchema.safeParse({ password: "12345678", confirm: "87654321" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["confirm"]);
  });

  it("asks for the current password only when the account has one", () => {
    const values = { currentPassword: "", password: "12345678", confirm: "12345678" };
    const change = passwordFormSchema(true).safeParse(values);
    expect(change.success).toBe(false);
    expect(change.error?.issues[0]?.path).toEqual(["currentPassword"]);
    expect(passwordFormSchema(false).safeParse(values).success).toBe(true);
    expect(passwordFormSchema(true).safeParse({ ...values, currentPassword: "old-pass" }).success).toBe(true);
  });

  it("validates the new profile password like a reset", () => {
    const set = passwordFormSchema(false);
    expect(set.safeParse({ currentPassword: "", password: "1234567", confirm: "1234567" }).success).toBe(false);
    const mismatch = set.safeParse({ currentPassword: "", password: "12345678", confirm: "87654321" });
    expect(mismatch.error?.issues[0]?.path).toEqual(["confirm"]);
  });

  it("maps Better Auth errors to Spanish copy", () => {
    expect(authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" })).toBe("Email o contraseña incorrectos.");
    expect(authErrorMessage({ status: 429 })).toMatch(/Demasiados intentos/);
    expect(authErrorMessage({ code: "SOMETHING_NEW" })).toMatch(/Algo ha fallado/);
    expect(authErrorMessage({ code: "NICKNAME_TAKEN" })).toMatch(/cogido/);
    expect(authErrorMessage({ code: "INVALID_PASSWORD", status: 400 })).toBe("La contraseña actual no es correcta.");
  });
});
