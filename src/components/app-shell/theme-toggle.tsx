"use client";

import { Monitor, Moon, MoonStar, Sun } from "lucide-react";
import { useTheme } from "@/hooks/use-theme";
import type { ThemePreference } from "@/lib/theme";

const PROXIMO: Record<ThemePreference, ThemePreference> = {
  system: "light",
  light: "dark",
  dark: "black",
  black: "system",
};

const ROTULO: Record<ThemePreference, string> = {
  system: "Tema: automático (segue o sistema)",
  light: "Tema: claro",
  dark: "Tema: escuro",
  black: "Tema: preto",
};

/** Alterna entre automático → claro → escuro → preto. */
export function ThemeToggle() {
  const { preference, setPreference } = useTheme();
  const Icone = {
    light: Sun,
    dark: Moon,
    black: MoonStar,
    system: Monitor,
  }[preference];

  return (
    <button
      type="button"
      onClick={() => setPreference(PROXIMO[preference])}
      aria-label={`${ROTULO[preference]}. Clique para trocar.`}
      title={ROTULO[preference]}
      className="grid size-9 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
    >
      <Icone className="size-[18px]" strokeWidth={1.75} />
    </button>
  );
}
