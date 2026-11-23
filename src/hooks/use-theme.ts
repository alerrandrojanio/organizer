"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  isTheme,
  type ResolvedTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from "@/lib/theme";

const EVENTO = "theme-change";
const MEDIA = "(prefers-color-scheme: dark)";

function lerPreferencia(): ThemePreference {
  try {
    const p = localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(p) ? p : "system";
  } catch {
    return "system";
  }
}

function aplicar(preferencia: ThemePreference) {
  const tema = resolveTheme(preferencia, matchMedia(MEDIA).matches);
  document.documentElement.setAttribute("data-theme", tema);
}

function assinar(avisar: () => void) {
  const media = matchMedia(MEDIA);
  const aoMudarSistema = () => {
    if (lerPreferencia() === "system") aplicar("system");
    avisar();
  };
  window.addEventListener(EVENTO, avisar);
  window.addEventListener("storage", avisar);
  media.addEventListener("change", aoMudarSistema);
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener("storage", avisar);
    media.removeEventListener("change", aoMudarSistema);
  };
}

/** Preferência de tema (claro/escuro/sistema) salva no navegador. */
export function useTheme() {
  const preference = useSyncExternalStore(
    assinar,
    lerPreferencia,
    () => "system" as const,
  );
  const resolved = useSyncExternalStore<ResolvedTheme>(
    assinar,
    () => {
      const atual = document.documentElement.getAttribute("data-theme");
      return isTheme(atual) ? atual : "dark";
    },
    () => "dark",
  );

  // Outra aba mudou a preferência: aplica aqui também.
  useEffect(() => {
    aplicar(preference);
  }, [preference]);

  const setPreference = useCallback((p: ThemePreference) => {
    try {
      if (p === "system") localStorage.removeItem(THEME_STORAGE_KEY);
      else localStorage.setItem(THEME_STORAGE_KEY, p);
    } catch {
      // Sem localStorage (aba privada): vale só até recarregar.
    }
    aplicar(p);
    window.dispatchEvent(new Event(EVENTO));
  }, []);

  return { preference, resolved, setPreference };
}
