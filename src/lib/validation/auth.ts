import { z } from "zod";
import { identitySchema } from "./profile";

/** Shared client/server validation for auth forms (PRD §7: Zod as single source). */

// Normalise first: in Zod 4, checks run in declaration order.
const email = z.string().trim().toLowerCase().pipe(z.email("Introduce un email válido"));
const password = z
  .string()
  .min(8, "Mínimo 8 caracteres")
  .max(128, "Máximo 128 caracteres");

export const signUpSchema = identitySchema.extend({
  email,
  password,
});

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Introduce tu contraseña"),
});

export const emailOnlySchema = z.object({ email });

const passwordsMatch = (v: { password: string; confirm: string }) => v.password === v.confirm;
const mismatch = { message: "Las contraseñas no coinciden", path: ["confirm"] };

export const resetPasswordSchema = z
  .object({
    password,
    confirm: z.string(),
  })
  .refine(passwordsMatch, mismatch);

/**
 * Profile password form. The current password is only asked when the account
 * already has one; magic-link accounts set their first password without it.
 */
export function passwordFormSchema(hasPassword: boolean) {
  return z
    .object({
      currentPassword: hasPassword ? z.string().min(1, "Introduce tu contraseña actual") : z.string(),
      password,
      confirm: z.string(),
    })
    .refine(passwordsMatch, mismatch);
}

export type SignUpInput = z.input<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type EmailOnlyInput = z.infer<typeof emailOnlySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type PasswordFormInput = z.infer<ReturnType<typeof passwordFormSchema>>;

const AUTH_ERRORS: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "Email o contraseña incorrectos.",
  USER_ALREADY_EXISTS: "Ya hay una cuenta con ese email. Prueba a entrar.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ya hay una cuenta con ese email. Prueba a entrar.",
  INVALID_TOKEN: "El enlace no es válido o ha caducado. Pide uno nuevo.",
  PASSWORD_TOO_SHORT: "La contraseña es demasiado corta.",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga.",
  INVALID_PASSWORD: "La contraseña actual no es correcta.",
  PASSWORD_ALREADY_SET: "Tu cuenta ya tiene contraseña. Recarga la página para cambiarla.",
  CREDENTIAL_ACCOUNT_NOT_FOUND: "Tu cuenta aún no tiene contraseña. Recarga la página para crearla.",
  TOO_MANY_REQUESTS: "Demasiados intentos. Espera un momento.",
  NICKNAME_TAKEN: "Ese apodo ya está cogido. Prueba con otro.",
};

/** Maps Better Auth error codes to Spanish copy. */
export function authErrorMessage(
  error: { code?: string; status?: number; message?: string } | null | undefined,
): string {
  if (error?.status === 429) return AUTH_ERRORS.TOO_MANY_REQUESTS;
  // Our own sign-up hook already sends Spanish copy.
  if (error?.code === "INVALID_NICKNAME" && error.message) return error.message;
  return (error?.code && AUTH_ERRORS[error.code]) || "Algo ha fallado. Inténtalo de nuevo.";
}
