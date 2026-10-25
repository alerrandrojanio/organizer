"use client";

import { useEffect } from "react";
import { setTimeZone } from "@/server/actions/settings";

const SINCRONIZADO_KEY = "time-zone-synced";

/**
 * Manda o fuso do navegador para a conta quando ele muda (viagem, outro
 * computador). Assim "hoje", prazos e revisão seguem o relógio do usuário.
 */
export function TimeZoneSync() {
  useEffect(() => {
    let fuso: string;
    try {
      fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!fuso || localStorage.getItem(SINCRONIZADO_KEY) === fuso) return;
    } catch {
      return;
    }
    void setTimeZone({ timeZone: fuso }).then((r) => {
      if (!r.ok) return;
      try {
        localStorage.setItem(SINCRONIZADO_KEY, fuso);
      } catch {
        // Sem localStorage: tenta de novo na próxima visita.
      }
    });
  }, []);

  return null;
}
