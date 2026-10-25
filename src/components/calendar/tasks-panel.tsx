"use client";

import { ChevronsRight, ListTodo } from "lucide-react";
import { useEffect, useState } from "react";
import type { OpenTask } from "@/lib/types";
import { DraggableTask } from "./time-grid";

const ABERTO_KEY = "calendar-tasks-panel";

/**
 * Painel de time-blocking: tarefas em aberto do quadro, para arrastar até um
 * horário e reservar um bloco de foco. Só em telas largas; no celular, o
 * bloco é criado pelo modal da tarefa ("Reservar horário").
 */
export function TasksPanel({ tasks }: { tasks: OpenTask[] }) {
  const [aberto, setAberto] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(ABERTO_KEY) === "0") setAberto(false);
    } catch {
      // Sem localStorage: fica aberto.
    }
  }, []);

  const alternar = () => {
    setAberto((v) => {
      try {
        localStorage.setItem(ABERTO_KEY, v ? "0" : "1");
      } catch {
        // Ignora: vale só nesta visita.
      }
      return !v;
    });
  };

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={alternar}
        aria-label="Mostrar tarefas para reservar horário"
        title="Tarefas para reservar horário"
        className="hidden size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-muted-foreground hover:text-foreground xl:grid"
      >
        <ListTodo className="size-4" />
      </button>
    );
  }

  return (
    <aside
      aria-label="Tarefas para reservar horário"
      className="hidden w-64 shrink-0 flex-col gap-3 rounded-3xl border border-border bg-surface p-3 xl:flex"
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-sm font-semibold">Tarefas</p>
        <button
          type="button"
          onClick={alternar}
          aria-label="Esconder painel de tarefas"
          className="grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        >
          <ChevronsRight className="size-4" />
        </button>
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        Arraste uma tarefa até um horário para reservar 1 hora de foco nela.
      </p>
      <div className="flex max-h-[calc(100dvh-20rem)] flex-col gap-2 overflow-y-auto pr-0.5">
        {tasks.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
            Nenhuma tarefa em aberto no quadro.
          </p>
        ) : (
          tasks.map((t) => <DraggableTask key={t.id} task={t} />)
        )}
      </div>
    </aside>
  );
}
