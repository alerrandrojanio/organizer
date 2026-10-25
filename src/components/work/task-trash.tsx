"use client";

import { useDroppable } from "@dnd-kit/core";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export const TRASH_ID = "trash";

/**
 * Lixeira flutuante (mesmo formato do botão de microfone da Agenda): soltar
 * um card aqui exclui a tarefa, com alguns segundos para desfazer.
 */
export function TaskTrash({ dragging }: { dragging: boolean }) {
  const { setNodeRef, isOver } = useDroppable({
    id: TRASH_ID,
    data: { type: "trash" },
  });

  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-30 flex flex-col items-end gap-2 sm:right-6 md:bottom-6">
      {dragging ? (
        <span
          className={cn(
            "rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium shadow-lg",
            isOver ? "text-danger" : "text-muted-foreground",
          )}
        >
          {isOver ? "Solte para excluir" : "Arraste até aqui para excluir"}
        </span>
      ) : null}
      <button
        ref={setNodeRef}
        type="button"
        onClick={() =>
          toast.info("Arraste um card até a lixeira para excluir a tarefa.")
        }
        aria-label="Lixeira: arraste um card até aqui para excluir a tarefa"
        title="Arraste um card até aqui para excluir"
        className={cn(
          "pointer-events-auto grid size-14 place-items-center rounded-full bg-mic text-mic-foreground shadow-lg transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mic",
          dragging && "ring-4 ring-mic/30",
          isOver && "scale-115 bg-danger ring-danger/30",
        )}
      >
        <Trash2 className={cn("size-6", isOver && "animate-bounce")} />
      </button>
    </div>
  );
}
