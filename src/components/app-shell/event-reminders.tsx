"use client";

import { useEffect, useState } from "react";
import { localNowMinutes } from "@/lib/dates";
import {
  REMINDERS_CHANGED_EVENT,
  REMINDERS_STORAGE_KEY,
  remindersToSchedule,
} from "@/lib/reminders";
import { getUpcomingEvents } from "@/server/actions/events";

/** De quanto em quanto tempo relê a agenda (eventos novos ou movidos). */
const RELER_A_CADA_MS = 10 * 60_000;
const JA_AVISADOS_KEY = "event-reminders-sent";

function ligados(): boolean {
  try {
    return (
      localStorage.getItem(REMINDERS_STORAGE_KEY) === "on" &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    );
  } catch {
    return false;
  }
}

/**
 * Lembretes de eventos pelo navegador (10 min antes), enquanto o app está
 * aberto em alguma aba. Não há servidor de push: com o app fechado, não avisa.
 */
export function EventReminders() {
  const [ativo, setAtivo] = useState(false);

  useEffect(() => {
    const atualizar = () => setAtivo(ligados());
    atualizar();
    window.addEventListener(REMINDERS_CHANGED_EVENT, atualizar);
    return () => window.removeEventListener(REMINDERS_CHANGED_EVENT, atualizar);
  }, []);

  useEffect(() => {
    if (!ativo) return;
    let timers: ReturnType<typeof setTimeout>[] = [];

    const avisados = (): Set<string> => {
      try {
        return new Set(
          JSON.parse(sessionStorage.getItem(JA_AVISADOS_KEY) ?? "[]"),
        );
      } catch {
        return new Set();
      }
    };

    const agendar = async () => {
      const r = await getUpcomingEvents();
      if (!r.ok) return;
      for (const t of timers) clearTimeout(t);
      const agora = new Date();
      const minutos = localNowMinutes(agora) + agora.getSeconds() / 60;
      const ja = avisados();
      timers = remindersToSchedule(r.data.events, r.data.today, minutos)
        .filter((l) => !ja.has(l.key))
        .map((l) =>
          setTimeout(() => {
            new Notification(l.title, { body: l.body, tag: l.key });
            const marcados = avisados();
            marcados.add(l.key);
            try {
              sessionStorage.setItem(
                JA_AVISADOS_KEY,
                JSON.stringify([...marcados]),
              );
            } catch {
              // Sem sessionStorage: pode repetir um aviso, sem prejuízo.
            }
          }, l.inMs),
        );
    };

    void agendar();
    const releitura = setInterval(() => void agendar(), RELER_A_CADA_MS);
    return () => {
      clearInterval(releitura);
      for (const t of timers) clearTimeout(t);
    };
  }, [ativo]);

  return null;
}
