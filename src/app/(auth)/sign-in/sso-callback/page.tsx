import type { Metadata } from "next";
import { Suspense } from "react";
import { SsoCallback } from "@/components/auth/sso-callback";

export const metadata: Metadata = { title: "Entrando…" };

export default function SsoCallbackPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
      <span className="size-6 animate-spin rounded-full border-2 border-border border-t-accent" />
      Entrando com o Google…
      {/* Lê a URL de retorno do Google: fica dentro de Suspense. */}
      <Suspense>
        <SsoCallback />
      </Suspense>
    </div>
  );
}
