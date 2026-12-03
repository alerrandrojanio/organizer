"use client";

import {
  type CollisionDetection,
  closestCenter,
  closestCorners,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/field";
import { useServerState } from "@/hooks/use-server-state";
import {
  applySubtaskToggle,
  arrayMove,
  type BoardColumn,
  type BoardFilter,
  type BoardTask,
  moveTask as moverNoQuadro,
  reorderSubtasks as reordenarChecklist,
  reorderColumns as reordenarNoQuadro,
} from "@/lib/board";
import type { ArchivedTask } from "@/lib/types";
import {
  createColumn,
  deleteColumn,
  renameColumn,
  reorderColumns,
} from "@/server/actions/columns";
import {
  createSubtask,
  deleteSubtask,
  reorderSubtasks as reorderSubtasksNoServidor,
  toggleSubtask,
} from "@/server/actions/subtasks";
import {
  createTask,
  deleteTask,
  moveTask,
  setTaskArchived,
  setTaskDueDate,
  setTaskLabels,
  setTaskPriority,
  setTaskStartDate,
} from "@/server/actions/tasks";
import { ArchivedTasksButton } from "./archived-tasks";
import { type BoardActions, BoardContext, tempId } from "./board-context";
import { BoardFilters } from "./board-filters";
import { ColumnPreview, KanbanColumn } from "./kanban-column";
import { TaskCardView } from "./task-card";
import { TaskDialog } from "./task-dialog";
import { TaskTrash, TRASH_ID } from "./task-trash";

type Ativo = { type: "task" | "column"; id: string };

/** Tempo para desfazer uma tarefa jogada na lixeira antes de excluir no banco. */
const PRAZO_DESFAZER_MS = 5000;

/** Onde está cada tarefa: coluna e índice. */
function localizar(colunas: BoardColumn[], taskId: string) {
  for (const coluna of colunas) {
    const index = coluna.tasks.findIndex((t) => t.id === taskId);
    if (index !== -1) return { columnId: coluna.id, index };
  }
  return null;
}

/**
 * Colisão: ao arrastar coluna, só colunas contam. Ao arrastar card, o card sob
 * o ponteiro tem prioridade sobre a coluna (que também contém o ponteiro).
 */
const detectarColisao: CollisionDetection = (args) => {
  const tipo = (id: string | number) =>
    args.droppableContainers.find((c) => c.id === id)?.data.current?.type;

  if (args.active.data.current?.type === "column") {
    return closestCenter({
      ...args,
      droppableContainers: args.droppableContainers.filter(
        (c) => c.data.current?.type === "column",
      ),
    });
  }
  const sobPonteiro = pointerWithin(args);
  // A lixeira flutua sobre o quadro: se o ponteiro está nela, ela vence.
  const lixeira = sobPonteiro.filter((c) => c.id === TRASH_ID);
  if (lixeira.length > 0) return lixeira;
  const cards = sobPonteiro.filter((c) => tipo(c.id) === "task");
  if (cards.length > 0) return cards;
  if (sobPonteiro.length > 0) return sobPonteiro;
  return closestCorners(args);
};

export function KanbanBoard({
  columns: doServidor,
  today,
  completedThisWeek,
  archived,
}: {
  columns: BoardColumn[];
  today: string;
  /** Tarefas que chegaram à última coluna nesta semana. */
  completedThisWeek: number;
  archived: ArchivedTask[];
}) {
  const params = useSearchParams();
  const [filtro, setFiltro] = useState<BoardFilter>({ kind: "all" });
  const [quadroBruto, setColunas] = useServerState(doServidor);
  // Tarefas jogadas na lixeira, ainda dentro do prazo de "Desfazer": somem da
  // tela já, mesmo que o servidor reenvie o quadro antes da exclusão de fato.
  const [naLixeira, setNaLixeira] = useState<string[]>([]);
  const timersLixeira = useRef(
    new Map<string, ReturnType<typeof setTimeout>>(),
  );
  const colunas =
    naLixeira.length === 0
      ? quadroBruto
      : quadroBruto.map((c) => ({
          ...c,
          tasks: c.tasks.filter((t) => !naLixeira.includes(t.id)),
        }));
  const [ativo, setAtivo] = useState<Ativo | null>(null);
  const [tarefaAberta, setTarefaAberta] = useState<string | null>(null);
  const [colunaParaExcluir, setColunaParaExcluir] = useState<string | null>(
    null,
  );
  const [excluindo, startExclusao] = useTransition();

  // ?task=<id> (busca, agenda, revisão): abre o card direto.
  const tarefaDaUrl = params.get("task");
  useEffect(() => {
    if (tarefaDaUrl) setTarefaAberta(tarefaDaUrl);
  }, [tarefaDaUrl]);

  // Quadro como estava ao começar o arraste (para comparar e desfazer).
  const antesDoArraste = useRef<BoardColumn[] | null>(null);

  // Id estável: o dnd-kit numera as descrições de acessibilidade com um
  // contador global, que diverge entre servidor e navegador (hidratação).
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Enter abre o card; só o espaço pega para arrastar.
      keyboardCodes: {
        start: ["Space"],
        cancel: ["Escape"],
        end: ["Space", "Enter"],
      },
    }),
  );

  /** Falhou no servidor: avisa e volta ao que o banco tem. */
  const desfazer = (erro: string) => {
    toast.error(erro);
    setColunas(doServidor);
  };

  /** Exclui de fato no banco (fim do prazo de desfazer, ou saída da página). */
  const excluirNoBanco = async (taskId: string) => {
    timersLixeira.current.delete(taskId);
    const r = await deleteTask({ id: taskId });
    setNaLixeira((ids) => ids.filter((id) => id !== taskId));
    if (!r.ok) desfazer(r.error);
  };

  const jogarNaLixeira = (taskId: string) => {
    const tarefa = colunas.flatMap((c) => c.tasks).find((t) => t.id === taskId);
    if (!tarefa) return;
    setNaLixeira((ids) => [...ids, taskId]);
    timersLixeira.current.set(
      taskId,
      setTimeout(() => void excluirNoBanco(taskId), PRAZO_DESFAZER_MS),
    );
    toast(`Tarefa “${tarefa.title}” excluída.`, {
      duration: PRAZO_DESFAZER_MS,
      action: {
        label: "Desfazer",
        onClick: () => {
          clearTimeout(timersLixeira.current.get(taskId));
          timersLixeira.current.delete(taskId);
          setNaLixeira((ids) => ids.filter((id) => id !== taskId));
        },
      },
    });
  };

  // Saiu da página dentro do prazo: a exclusão não pode se perder.
  useEffect(() => {
    const timers = timersLixeira.current;
    return () => {
      for (const [taskId, timer] of timers) {
        clearTimeout(timer);
        void deleteTask({ id: taskId });
      }
      timers.clear();
    };
  }, []);

  // --- Drag and drop -------------------------------------------------------

  const aoComecar = (e: DragStartEvent) => {
    antesDoArraste.current = colunas;
    setAtivo({
      type: e.active.data.current?.type === "column" ? "column" : "task",
      id: String(e.active.id),
    });
  };

  /** Card passando para outra coluna: move já, para a coluna abrir espaço. */
  const aoPassar = (e: DragOverEvent) => {
    const { active, over } = e;
    if (!over || active.data.current?.type !== "task") return;
    if (over.id === TRASH_ID) return;
    const taskId = String(active.id);
    const origem = localizar(colunas, taskId);
    if (!origem) return;

    const sobreColuna = over.data.current?.type === "column";
    const destinoId = sobreColuna
      ? String(over.id)
      : localizar(colunas, String(over.id))?.columnId;
    if (!destinoId || destinoId === origem.columnId) return;

    const destino = colunas.find((c) => c.id === destinoId);
    if (!destino) return;
    let indice = destino.tasks.length;
    if (!sobreColuna) {
      const sobre = destino.tasks.findIndex((t) => t.id === over.id);
      const abaixo =
        (active.rect.current.translated?.top ?? 0) >
        over.rect.top + over.rect.height / 2;
      indice = sobre + (abaixo ? 1 : 0);
    }
    setColunas(moverNoQuadro(colunas, taskId, destinoId, indice));
  };

  const aoSoltar = (e: DragEndEvent) => {
    const { active, over } = e;
    const antes = antesDoArraste.current ?? colunas;
    antesDoArraste.current = null;
    setAtivo(null);

    if (active.data.current?.type === "column") {
      if (!over || active.id === over.id) return;
      const ids = colunas.map((c) => c.id);
      const de = ids.indexOf(String(active.id));
      const para = ids.indexOf(String(over.id));
      if (de === -1 || para === -1) return;
      const ordem = arrayMove(ids, de, para);
      setColunas(reordenarNoQuadro(colunas, ordem));
      void reorderColumns({ orderedIds: ordem }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
      return;
    }

    const taskId = String(active.id);

    if (over?.id === TRASH_ID) {
      // Volta o quadro ao que era antes do arraste (o card pode ter passado
      // por outras colunas no caminho) e então o tira de cena.
      setColunas(antes);
      jogarNaLixeira(taskId);
      return;
    }

    let quadro = colunas;
    const atual = localizar(quadro, taskId);
    if (!atual) return;

    // Reordenação dentro da coluna em que o card está agora.
    if (over && over.id !== active.id && over.data.current?.type === "task") {
      const alvo = localizar(quadro, String(over.id));
      if (alvo && alvo.columnId === atual.columnId) {
        quadro = moverNoQuadro(quadro, taskId, atual.columnId, alvo.index);
        setColunas(quadro);
      }
    }

    const final = localizar(quadro, taskId);
    const inicial = localizar(antes, taskId);
    if (
      !final ||
      (inicial &&
        inicial.columnId === final.columnId &&
        inicial.index === final.index)
    ) {
      return;
    }
    void moveTask({
      taskId,
      toColumnId: final.columnId,
      toIndex: final.index,
    }).then((r) => {
      if (!r.ok) desfazer(r.error);
    });
  };

  const aoCancelar = () => {
    if (antesDoArraste.current) setColunas(antesDoArraste.current);
    antesDoArraste.current = null;
    setAtivo(null);
  };

  // --- Operações usadas pelos cards, colunas e modal -------------------------

  /** Atualiza um card na tela (otimista) enquanto o banco é gravado. */
  const alterarTarefa = (taskId: string, mudanca: Partial<BoardTask>) =>
    setColunas((atual) =>
      atual.map((c) => ({
        ...c,
        tasks: c.tasks.map((t) => (t.id === taskId ? { ...t, ...mudanca } : t)),
      })),
    );

  const acoes: BoardActions = {
    columns: colunas,
    today,
    filter: filtro,
    openTask: setTarefaAberta,

    setPriority: (taskId, priority) => {
      if (priority) {
        // Prioritária sobe para o topo da coluna (o servidor faz o mesmo).
        const coluna = colunas.find((c) =>
          c.tasks.some((t) => t.id === taskId),
        );
        const movido = coluna
          ? moverNoQuadro(colunas, taskId, coluna.id, 0)
          : colunas;
        setColunas(
          movido.map((c) => ({
            ...c,
            tasks: c.tasks.map((t) =>
              t.id === taskId ? { ...t, priority } : t,
            ),
          })),
        );
      } else {
        alterarTarefa(taskId, { priority });
      }
      void setTaskPriority({ id: taskId, priority }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
    },

    setLabels: (taskId, labels) => {
      alterarTarefa(taskId, { labels });
      void setTaskLabels({ id: taskId, labels }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
    },

    archiveTask: (taskId) => {
      const tarefa = colunas
        .flatMap((c) => c.tasks)
        .find((t) => t.id === taskId);
      setColunas((atual) =>
        atual.map((c) => ({
          ...c,
          tasks: c.tasks.filter((t) => t.id !== taskId),
        })),
      );
      setTarefaAberta(null);
      void setTaskArchived({ id: taskId, value: true }).then((r) => {
        if (!r.ok) return desfazer(r.error);
        toast.success(`“${tarefa?.title ?? "Tarefa"}” arquivada.`, {
          action: {
            label: "Desfazer",
            onClick: () =>
              void setTaskArchived({ id: taskId, value: false }).then((v) => {
                if (!v.ok) toast.error(v.error);
              }),
          },
        });
      });
    },

    setDueDate: (taskId, dueDate) => {
      alterarTarefa(taskId, { dueDate });
      void setTaskDueDate({ id: taskId, dueDate }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
    },

    setStartDate: (taskId, startDate) => {
      alterarTarefa(taskId, { startDate });
      void setTaskStartDate({ id: taskId, startDate }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
    },

    toggleSubtask: (taskId, subtaskId, done) => {
      const { columns } = applySubtaskToggle(colunas, taskId, subtaskId, done);
      setColunas(columns);
      void toggleSubtask({ id: subtaskId, done }).then((r) => {
        if (!r.ok) return desfazer(r.error);
        if (r.data.advancedTo) {
          toast.success(
            `Checklist completa! A tarefa avançou para “${r.data.advancedTo.title}”.`,
          );
        }
      });
    },

    addSubtask: async (taskId, title) => {
      const provisoria = {
        id: tempId(),
        title,
        done: false,
        position: Number.MAX_SAFE_INTEGER,
      };
      setColunas((atual) =>
        atual.map((c) => ({
          ...c,
          tasks: c.tasks.map((t) =>
            t.id === taskId
              ? { ...t, subtasks: [...t.subtasks, provisoria] }
              : t,
          ),
        })),
      );
      const r = await createSubtask({ taskId, title });
      if (!r.ok) desfazer(r.error);
      return r.ok;
    },

    reorderSubtasks: (taskId, orderedIds) => {
      setColunas((atual) => reordenarChecklist(atual, taskId, orderedIds));
      void reorderSubtasksNoServidor({ taskId, orderedIds }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
    },

    removeSubtask: (taskId, subtaskId) => {
      setColunas((atual) =>
        atual.map((c) => ({
          ...c,
          tasks: c.tasks.map((t) =>
            t.id === taskId
              ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
              : t,
          ),
        })),
      );
      void deleteSubtask({ id: subtaskId }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
    },

    addTask: async (columnId, title) => {
      setColunas((atual) =>
        atual.map((c) =>
          c.id === columnId
            ? {
                ...c,
                tasks: [
                  ...c.tasks,
                  {
                    id: tempId(),
                    columnId,
                    title,
                    description: null,
                    position: c.tasks.length,
                    priority: false,
                    labels: [],
                    startDate: null,
                    dueDate: null,
                    ideaId: null,
                    subtasks: [],
                  },
                ],
              }
            : c,
        ),
      );
      const r = await createTask({ columnId, title });
      if (!r.ok) desfazer(r.error);
      return r.ok;
    },

    moveTaskTo: (taskId, columnId) => {
      const destino = colunas.find((c) => c.id === columnId);
      if (!destino) return;
      const indice = destino.tasks.length;
      setColunas(moverNoQuadro(colunas, taskId, columnId, indice));
      void moveTask({ taskId, toColumnId: columnId, toIndex: indice }).then(
        (r) => {
          if (!r.ok) desfazer(r.error);
        },
      );
    },

    renameColumn: (columnId, title) => {
      setColunas((atual) =>
        atual.map((c) => (c.id === columnId ? { ...c, title } : c)),
      );
      void renameColumn({ id: columnId, title }).then((r) => {
        if (!r.ok) desfazer(r.error);
      });
    },

    requestDeleteColumn: setColunaParaExcluir,
  };

  const colunaExcluida = colunas.find((c) => c.id === colunaParaExcluir);
  const tarefaAtiva =
    ativo?.type === "task"
      ? colunas.flatMap((c) => c.tasks).find((t) => t.id === ativo.id)
      : undefined;
  const colunaAtiva =
    ativo?.type === "column"
      ? colunas.find((c) => c.id === ativo.id)
      : undefined;

  return (
    <BoardContext value={acoes}>
      <DndContext
        id={dndId}
        sensors={sensors}
        collisionDetection={detectarColisao}
        onDragStart={aoComecar}
        onDragOver={aoPassar}
        onDragEnd={aoSoltar}
        onDragCancel={aoCancelar}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Pressione espaço para pegar, use as setas para mover e espaço de novo para soltar. Esc cancela.",
          },
          announcements: {
            onDragStart: () => "Item pego.",
            onDragOver: ({ over }) =>
              over?.id === TRASH_ID
                ? "Sobre a lixeira. Solte para excluir a tarefa."
                : over
                  ? "Sobre uma nova posição."
                  : "Fora do quadro.",
            onDragEnd: ({ over }) =>
              over?.id === TRASH_ID
                ? "Tarefa excluída. Use Desfazer no aviso para voltar."
                : over
                  ? "Item solto."
                  : "Movimento cancelado.",
            onDragCancel: () => "Movimento cancelado.",
          },
        }}
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <BoardFilters
            columns={colunas}
            filter={filtro}
            onChange={setFiltro}
          />
          <div className="ml-auto flex items-center gap-3">
            <span className="text-xs whitespace-nowrap text-muted-foreground">
              {completedThisWeek === 0
                ? "Nenhuma concluída nesta semana"
                : completedThisWeek === 1
                  ? "1 concluída nesta semana"
                  : `${completedThisWeek} concluídas nesta semana`}
            </span>
            <ArchivedTasksButton tasks={archived} />
          </div>
        </div>

        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10">
          <div className="flex h-[max(28rem,calc(100dvh-14rem))] items-start gap-4">
            <SortableContext
              items={colunas.map((c) => c.id)}
              strategy={horizontalListSortingStrategy}
            >
              {colunas.map((coluna) => (
                <KanbanColumn key={coluna.id} column={coluna} />
              ))}
            </SortableContext>
            <AddColumn />
          </div>
        </div>

        <TaskTrash dragging={ativo?.type === "task"} />

        <DragOverlay>
          {tarefaAtiva ? <TaskCardView task={tarefaAtiva} overlay /> : null}
          {colunaAtiva ? <ColumnPreview column={colunaAtiva} /> : null}
        </DragOverlay>
      </DndContext>

      <TaskDialog taskId={tarefaAberta} onClose={() => setTarefaAberta(null)} />

      <ConfirmDialog
        open={!!colunaExcluida}
        title="Excluir coluna?"
        description={
          colunaExcluida
            ? colunaExcluida.tasks.length > 0
              ? `A coluna “${colunaExcluida.title}” e as ${colunaExcluida.tasks.length} tarefas dentro dela serão excluídas. Não dá para desfazer.`
              : `A coluna “${colunaExcluida.title}” será excluída.`
            : ""
        }
        pending={excluindo}
        onClose={() => setColunaParaExcluir(null)}
        onConfirm={() =>
          startExclusao(async () => {
            if (!colunaExcluida) return;
            const r = await deleteColumn({ id: colunaExcluida.id });
            if (!r.ok) {
              toast.error(r.error);
              return;
            }
            setColunaParaExcluir(null);
            toast.success("Coluna excluída.");
          })
        }
      />
    </BoardContext>
  );
}

function AddColumn() {
  const [aberto, setAberto] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [pendente, startTransition] = useTransition();

  const criar = () => {
    const t = titulo.trim();
    if (!t) return;
    startTransition(async () => {
      const r = await createColumn({ title: t });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setTitulo("");
      setAberto(false);
    });
  };

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex h-14 w-72 shrink-0 xl:w-84 2xl:w-96 items-center justify-center gap-2 rounded-3xl border border-dashed border-border-strong text-sm text-muted-foreground transition-colors hover:border-accent hover:text-foreground"
      >
        <Plus className="size-4" />
        Nova coluna
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        criar();
      }}
      className="w-72 shrink-0 xl:w-84 2xl:w-96 rounded-3xl border border-border bg-surface-muted/50 p-3"
    >
      <Input
        autoFocus
        value={titulo}
        maxLength={40}
        disabled={pendente}
        placeholder="Nome da coluna — Enter para criar"
        aria-label="Nome da nova coluna"
        onChange={(e) => setTitulo(e.target.value)}
        onBlur={() => !titulo.trim() && setAberto(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setTitulo("");
            setAberto(false);
          }
        }}
      />
    </form>
  );
}
