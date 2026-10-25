import { clerkMiddleware } from "@clerk/nextjs/server";
import { ROUTES } from "@/lib/routes";

// Next 16: o antigo middleware.ts agora se chama proxy.ts.

/**
 * Checagem otimista: quem não está logado vai para o login antes de renderizar.
 * A autorização de verdade continua em cada consulta e server action
 * (getUserIdOrRedirect / getUserIdOrThrow + filtro por userId).
 */
export default clerkMiddleware(
  async (auth, request) => {
    if (!request.nextUrl.pathname.startsWith(ROUTES.signIn)) {
      await auth.protect();
    }
  },
  {
    // A CLERK_SECRET_KEY o Clerk já lê sozinho do ambiente; repassá-la aqui
    // exigiria também uma CLERK_ENCRYPTION_KEY.
    publishableKey: process.env.CLERK_PUBLISHABLE_KEY,
    signInUrl: ROUTES.signIn,
  },
);

export const config = {
  matcher: [
    // Tudo, exceto arquivos internos do Next e estáticos.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
