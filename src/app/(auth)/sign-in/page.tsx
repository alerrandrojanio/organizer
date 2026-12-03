import { CalendarDays, Check, Kanban, Mic } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AppPreview } from "@/components/auth/app-preview";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { PasswordSignInForm } from "@/components/auth/password-sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

const FEATURES = [
  { icon: CalendarDays, text: "Agenda semanal com arrastar e soltar" },
  { icon: Kanban, text: "Quadro de tarefas que avança sozinho" },
  { icon: Mic, text: "Ideias e eventos por voz, em segundos" },
];

export default function SignInPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="mx-auto flex w-full max-w-[520px] flex-col justify-center p-8">
        <div className="mb-10 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground">
            <Check className="size-5" strokeWidth={2.5} />
          </span>
          <span className="leading-tight">
            <span className="block font-bold">Organizer</span>
            <span className="block text-xs font-extrabold tracking-wider text-accent-text">
              AGENDA · TRABALHO · IDEIAS
            </span>
          </span>
        </div>

        <h1 className="mb-3 text-4xl font-extrabold tracking-tight">
          Bem-vindo
        </h1>
        <p className="mb-6 text-muted-foreground">
          Sua semana, suas tarefas e suas ideias num lugar só — com captura por
          voz para não deixar nada escapar.
        </p>

        <ul className="mb-8 space-y-3">
          {FEATURES.map((feature) => (
            <li key={feature.text} className="flex items-center gap-3 text-sm">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text">
                <feature.icon className="size-4" />
              </span>
              {feature.text}
            </li>
          ))}
        </ul>

        {/* Os componentes leem ?redirect_url= e ?error= da URL: ficam dentro de Suspense. */}
        <Suspense
          fallback={
            <div className="h-64 animate-pulse rounded-xl bg-surface-muted" />
          }
        >
          <PasswordSignInForm />
          <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            ou
            <span className="h-px flex-1 bg-border" />
          </div>
          <GoogleSignInButton />
        </Suspense>
        <p className="mt-4 text-xs text-muted-foreground">
          Acesso restrito: só contas autorizadas entram.
        </p>
      </div>

      <div className="relative hidden h-full w-full overflow-hidden bg-accent lg:block">
        <AppPreview />
      </div>
    </div>
  );
}
