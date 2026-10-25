"use client";

import { ClerkLoaded, ClerkLoading, UserButton } from "@clerk/nextjs";

/**
 * Avatar do usuário com o menu do Clerk (conta, sair). As classes deixam o
 * botão no mesmo traço minimalista da barra lateral; as cores do menu vêm das
 * variáveis do tema passadas ao ClerkProvider.
 */
export function UserMenu() {
  return (
    <div className="grid size-9 place-items-center">
      <ClerkLoading>
        <span className="size-8 animate-pulse rounded-full bg-surface-muted" />
      </ClerkLoading>
      <ClerkLoaded>
        <UserButton
          appearance={{
            elements: {
              userButtonTrigger:
                "rounded-full focus:shadow-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              avatarBox:
                "size-8 ring-1 ring-border transition hover:ring-2 hover:ring-accent/60",
              userButtonPopoverCard:
                "rounded-2xl border border-border shadow-2xl",
            },
          }}
        />
      </ClerkLoaded>
    </div>
  );
}
