export const THEME_STORAGE_KEY = "theme";

export const THEMES = ["light", "dark", "black"] as const;
export type ResolvedTheme = (typeof THEMES)[number];
/** "system" segue o sistema (claro ou escuro); os demais são escolha fixa. */
export type ThemePreference = ResolvedTheme | "system";

export function isTheme(valor: unknown): valor is ResolvedTheme {
  return (
    typeof valor === "string" && (THEMES as readonly string[]).includes(valor)
  );
}

/**
 * Script inline do <head>: aplica o tema salvo antes da primeira pintura, sem
 * "piscar" o tema errado. Mesma regra de `resolveTheme`.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var t=p==="light"||p==="dark"||p==="black"?p:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export function resolveTheme(
  preferencia: ThemePreference,
  sistemaEscuro: boolean,
): ResolvedTheme {
  if (preferencia === "system") return sistemaEscuro ? "dark" : "light";
  return preferencia;
}

/** Temas escuros (o preto também usa as variantes `dark:` do Tailwind). */
export function isDarkTheme(tema: ResolvedTheme): boolean {
  return tema !== "light";
}
