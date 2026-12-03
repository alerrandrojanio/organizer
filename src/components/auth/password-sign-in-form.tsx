"use client";

import { useSignIn } from "@clerk/nextjs";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { SIGN_IN_GENERIC_ERROR, signInErrorMessage } from "@/lib/auth-errors";
import {
  type PasswordSignInInput,
  passwordSignInSchema,
} from "@/lib/auth-schemas";
import { safeRedirectPath } from "@/lib/redirect";

/** Entrada com e-mail (ou usuário) e senha, pelo fluxo `signIn.password` do Clerk. */
export function PasswordSignInForm() {
  const { signIn } = useSignIn();
  const router = useRouter();
  const params = useSearchParams();
  const [erro, setErro] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordSignInInput>({
    resolver: zodResolver(passwordSignInSchema),
    defaultValues: { identifier: "", password: "" },
  });

  const entrar = handleSubmit(async ({ identifier, password }) => {
    setErro(null);
    const destino = safeRedirectPath(
      params.get("redirect_url"),
      window.location.origin,
    );

    const { error } = await signIn.password({ identifier, password });
    if (error) {
      setErro(signInErrorMessage(error));
      return;
    }

    if (signIn.status !== "complete") {
      // Verificação em duas etapas / novo dispositivo: o app não tem essa tela.
      setErro(
        "Essa conta exige uma verificação extra. Entre com o Google ou desative a verificação em duas etapas no Clerk.",
      );
      return;
    }

    const { error: finalizeError } = await signIn.finalize({
      navigate: ({ decorateUrl }) => {
        // O Clerk pode devolver uma URL externa (atualização de cookie no Safari).
        const url = decorateUrl(destino);
        if (url.startsWith("http")) window.location.href = url;
        else router.replace(url);
      },
    });
    if (finalizeError) setErro(SIGN_IN_GENERIC_ERROR);
  });

  return (
    <form onSubmit={entrar} noValidate className="flex flex-col gap-4">
      <Field
        label="E-mail ou usuário"
        htmlFor="identifier"
        error={errors.identifier?.message}
      >
        <Input
          id="identifier"
          type="text"
          autoComplete="username"
          aria-invalid={!!errors.identifier}
          {...register("identifier")}
        />
      </Field>
      <Field label="Senha" htmlFor="password" error={errors.password?.message}>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          {...register("password")}
        />
      </Field>
      {erro ? (
        <p
          role="alert"
          className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger"
        >
          {erro}
        </p>
      ) : null}
      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting}
        className="w-full"
      >
        {isSubmitting ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
