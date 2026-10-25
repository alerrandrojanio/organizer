"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { buttonClasses } from "@/components/ui/button";
import {
  REMINDER_LEAD_MINUTES,
  REMINDERS_CHANGED_EVENT,
  REMINDERS_STORAGE_KEY,
} from "@/lib/reminders";
import { cn } from "@/lib/utils";

/** Liga/desliga os lembretes do navegador (pede permissão na primeira vez). */
export function ReminderToggle() {
  const [ligado, setLigado] = useState(false);

  useEffect(() => {
    try {
      setLigado(
        localStorage.getItem(REMINDERS_STORAGE_KEY) === "on" &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted",
      );
    } catch {
      setLigado(false);
    }
  }, []);

  const salvar = (valor: boolean) => {
    setLigado(valor);
    try {
      localStorage.setItem(REMINDERS_STORAGE_KEY, valor ? "on" : "off");
    } catch {
      // Sem localStorage: vale só nesta visita.
    }
    window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
  };

  const alternar = async () => {
    if (ligado) {
      salvar(false);
      toast.info("Lembretes desligados.");
      return;
    }
    if (typeof Notification === "undefined") {
      toast.error("Este navegador não mostra notificações.");
      return;
    }
    const permissao =
      Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
    if (permissao !== "granted") {
      toast.error(
        "As notificações estão bloqueadas. Libere nas configurações do site, no cadeado da barra de endereço.",
      );
      return;
    }
    salvar(true);
    toast.success(
      `Lembretes ligados: aviso ${REMINDER_LEAD_MINUTES} min antes de cada evento, enquanto o app estiver aberto.`,
    );
  };

  const rotulo = ligado ? "Desligar lembretes" : "Ligar lembretes de eventos";
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={rotulo}
      aria-pressed={ligado}
      title={rotulo}
      className={buttonClasses({
        variant: "outline",
        size: "icon",
        className: cn("size-10", ligado && "text-accent-text"),
      })}
    >
      {ligado ? <Bell className="size-4" /> : <BellOff className="size-4" />}
    </button>
  );
}
