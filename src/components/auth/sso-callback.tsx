"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter, useSearchParams } from "next/navigation";
import { safeRedirectPath } from "@/lib/redirect";
import { ROUTES } from "@/lib/routes";

/**
 * Volta do Google: o Clerk conclui a sessão e decide o próximo passo.
 * Conta Google sem acesso (o Clerk tentaria cadastrar) volta para o login com
 * aviso — o app não tem cadastro.
 */
export function SsoCallback() {
  const router = useRouter();
  const params = useSearchParams();

  return (
    <HandleSSOCallback
      navigateToApp={({ decorateUrl }) => {
        const destino = safeRedirectPath(
          params.get("redirect_url"),
          window.location.origin,
        );
        // O Clerk pode devolver uma URL externa (atualização de cookie no Safari).
        const url = decorateUrl(destino);
        if (url.startsWith("http")) window.location.href = url;
        else router.replace(url);
      }}
      navigateToSignIn={() => router.replace(`${ROUTES.signIn}?error=failed`)}
      navigateToSignUp={() =>
        router.replace(`${ROUTES.signIn}?error=no-access`)
      }
    />
  );
}
