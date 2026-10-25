export const THEME_STORAGE_KEY = "theme";

export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

/**
 * Script inline do <head>: aplica o tema salvo antes da primeira pintura, sem
 * "piscar" o tema errado. Mesma regra de `resolveTheme`.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem("${THEME_STORAGE_KEY}");var d=p==="dark"||(p!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light")}catch(e){}})()`;

export function resolveTheme(
  preferencia: ThemePreference,
  sistemaEscuro: boolean,
): ResolvedTheme {
  if (preferencia === "system") return sistemaEscuro ? "dark" : "light";
  return preferencia;
}
