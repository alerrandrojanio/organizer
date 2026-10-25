"use client";

import { Archive, ArchiveRestore } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ARCHIVE_AFTER_DAYS } from "@/lib/board";
import type { ArchivedTask } from "@/lib/types";
import { setTaskArchived } from "@/server/actions/tasks";

const dataCurta = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
});

/** Botão "Arquivadas" com a lista e o "Restaurar" de cada uma. */
export function ArchivedTasksButton({ tasks }: { tasks: ArchivedTask[] }) {
  const [aberto, setAberto] = useState(false);
  const [restaurando, setRestaurando] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const restaurar = (tarefa: ArchivedTask) => {
    setRestaurando(tarefa.id);
    startTransition(async () => {
      const r = await setTaskArchived({ id: tarefa.id, value: false });
      setRestaurando(null);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`“${tarefa.title}” voltou para “${tarefa.columnTitle}”.`);
    });
  };

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setAberto(true)}>
        <Archive className="size-4" />
        Arquivadas
        {tasks.length > 0 ? (
          <span className="tabular-nums text-muted-foreground">
            {tasks.length}
          </span>
        ) : null}
      </Button>

      <Modal
        open={aberto}
        onClose={() => setAberto(false)}
        title="Tarefas arquivadas"
        description={`Concluídas há mais de ${ARCHIVE_AFTER_DAYS} dias são arquivadas sozinhas, para a última coluna não crescer sem fim.`}
        size="md"
      >
        {tasks.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma tarefa arquivada.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {tasks.map((t) => (
              <li key={t.id} className="flex min-w-0 items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={t.title}>
                    {t.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t.columnTitle} · arquivada em{" "}
                    <span suppressHydrationWarning>
                      {dataCurta.format(new Date(t.archivedAt))}
                    </span>
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={restaurando === t.id}
                  onClick={() => restaurar(t)}
                >
                  <ArchiveRestore className="size-4" />
                  {restaurando === t.id ? "Restaurando…" : "Restaurar"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
