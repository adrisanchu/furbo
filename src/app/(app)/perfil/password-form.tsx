"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { TextField } from "@/components/form/text-field";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { passwordFormSchema, type PasswordFormInput } from "@/lib/validation/auth";
import { updatePassword } from "@/server/actions/profile";

/** Change the password, or set the first one for magic-link accounts. Collapsed by default. */
export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const form = useForm<PasswordFormInput>({
    resolver: zodResolver(passwordFormSchema(hasPassword)),
    defaultValues: { currentPassword: "", password: "", confirm: "" },
  });

  async function onSubmit(values: PasswordFormInput) {
    const result = await updatePassword(values);
    if (!result.ok) return void toast.error(result.error);
    toast.success(
      hasPassword ? "Contraseña cambiada. Hemos cerrado tus otras sesiones." : "Contraseña creada. Ya puedes entrar con ella.",
    );
    form.reset();
    setOpen(false);
  }

  const description = hasPassword
    ? "Al cambiarla cerraremos tus sesiones en otros dispositivos."
    : "Entras con enlace mágico. Crea una contraseña si también quieres entrar con ella.";

  if (!open) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-muted-foreground">{description}</p>
        <Button variant="outline" size="lg" onClick={() => setOpen(true)}>
          <KeyRound aria-hidden="true" />
          {hasPassword ? "Cambiar contraseña" : "Crear contraseña"}
        </Button>
      </div>
    );
  }

  const pending = form.formState.isSubmitting;

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
      <p className="text-[13px] text-muted-foreground">{description}</p>
      {hasPassword && (
        <TextField
          control={form.control}
          name="currentPassword"
          label="Contraseña actual"
          type="password"
          autoComplete="current-password"
        />
      )}
      <TextField
        control={form.control}
        name="password"
        label="Nueva contraseña"
        type="password"
        autoComplete="new-password"
        placeholder="Mínimo 8 caracteres"
      />
      <TextField control={form.control} name="confirm" label="Repítela" type="password" autoComplete="new-password" />
      <div className="grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={pending}
          onClick={() => {
            form.reset();
            setOpen(false);
          }}
        >
          Cancelar
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending && <Spinner />}
          Guardar
        </Button>
      </div>
    </form>
  );
}
