import { ptBR } from "@clerk/localizations";
import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppToaster } from "@/components/ui/app-toaster";
import { ROUTES } from "@/lib/routes";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "Organizer", template: "%s · Organizer" },
  description: "Agenda semanal, quadro de trabalho e captura rápida de ideias.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f5ee" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1815" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* O app tem tema escuro próprio: pede à extensão Dark Reader para não
            reescrever a página (ela altera os SVGs e quebra a hidratação). */}
        <meta name="darkreader-lock" />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: script fixo do próprio app, aplica o tema antes da primeira pintura.
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-full bg-background font-sans text-foreground">
        <ClerkProvider
          // Nome próprio no .env (sem NEXT_PUBLIC_); a chave publicável é
          // pública por natureza e vai para o navegador de qualquer forma.
          publishableKey={process.env.CLERK_PUBLISHABLE_KEY}
          localization={ptBR}
          signInUrl={ROUTES.signIn}
          signInFallbackRedirectUrl={ROUTES.calendar}
          appearance={{
            cssLayerName: "clerk",
            // As cores seguem os tokens do tema, então o Clerk troca junto
            // entre claro e escuro.
            variables: {
              colorPrimary: "var(--accent)",
              colorPrimaryForeground: "var(--accent-foreground)",
              colorBackground: "var(--surface)",
              colorForeground: "var(--foreground)",
              colorMutedForeground: "var(--muted-foreground)",
              colorMuted: "var(--surface-muted)",
              colorInput: "var(--surface-muted)",
              colorInputForeground: "var(--foreground)",
              colorBorder: "var(--border)",
              colorNeutral: "var(--foreground)",
              colorDanger: "var(--danger)",
              borderRadius: "0.75rem",
              fontFamily: "var(--font-geist-sans)",
            },
          }}
        >
          {children}
          <AppToaster />
        </ClerkProvider>
      </body>
    </html>
  );
}
