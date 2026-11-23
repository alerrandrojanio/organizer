"use client";

import {
  CalendarDays,
  CalendarPlus,
  ClipboardCheck,
  Download,
  FileCode2,
  Kanban,
  Lightbulb,
  ListPlus,
  type LucideIcon,
  Search,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { calendarHref } from "@/lib/calendar-views";
import {
  formatLongDate,
  formatTimeRange,
  localNowMinutes,
  localTodayISO,
  minutesToTime,
} from "@/lib/dates";
import { ROUTES } from "@/lib/routes";
import type { SearchResults } from "@/lib/types";
import { cn } from "@/lib/utils";
import { parseVoiceEvent } from "@/lib/voice-event-parser";
import { createEvent } from "@/server/actions/events";
import { captureIdea } from "@/server/actions/ideas";
import { searchEverything } from "@/server/actions/search";
import { quickCreateTask } from "@/server/actions/tasks";

/** Evento global para abrir a busca a partir de qualquer botão. */
export const OPEN_COMMAND_PALETTE = "open-command-palette";

type Item = {
  id: string;
  grupo: string;
  rotulo: string;
  detalhe?: string;
  icone: LucideIcon;
  executar: () => void | Promise<void>;
};

/**
 * Busca global (Ctrl+K / ⌘K): procura em eventos, tarefas e ideias e cria
 * qualquer um dos três a partir do texto digitado.
 */
export function CommandPalette() {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState<SearchResults | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [selecionado, setSelecionado] = useState(0);

  // Atalho global.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAberto((v) => !v);
      }
    };
    const abrir = () => setAberto(true);
    window.addEventListener("keydown", aoTeclar);
    window.addEventListener(OPEN_COMMAND_PALETTE, abrir);
    return () => {
      window.removeEventListener("keydown", aoTeclar);
      window.removeEventListener(OPEN_COMMAND_PALETTE, abrir);
    };
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (aberto && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    }
    if (!aberto && dialog.open) dialog.close();
    if (!aberto) {
      setBusca("");
      setResultados(null);
      setSelecionado(0);
    }
  }, [aberto]);

  // Busca no servidor com uma pequena espera entre as teclas.
  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 2) {
      setResultados(null);
      return;
    }
    setCarregando(true);
    const id = setTimeout(async () => {
      const r = await searchEverything({ query: termo });
      setCarregando(false);
      if (r.ok) setResultados(r.data);
    }, 250);
    return () => clearTimeout(id);
  }, [busca]);

  const ir = (href: string) => {
    setAberto(false);
    router.push(href);
  };

  const termo = busca.trim();
  const itens: Item[] = [];

  if (termo) {
    itens.push(
      {
        id: "nova-ideia",
        grupo: "Criar",
        rotulo: `Nova ideia: “${termo}”`,
        icone: Sparkles,
        executar: async () => {
          const r = await captureIdea({ text: termo });
          if (!r.ok) return void toast.error(r.error);
          toast.success("Ideia salva.", {
            action: { label: "Ver", onClick: () => router.push(ROUTES.ideas) },
          });
          setAberto(false);
        },
      },
      {
        id: "nova-tarefa",
        grupo: "Criar",
        rotulo: `Nova tarefa: “${termo}”`,
        icone: ListPlus,
        executar: async () => {
          const r = await quickCreateTask({ title: termo.slice(0, 160) });
          if (!r.ok) return void toast.error(r.error);
          toast.success(`Tarefa criada em “${r.data.columnTitle}”.`, {
            action: {
              label: "Abrir",
              onClick: () => router.push(`${ROUTES.work}?task=${r.data.id}`),
            },
          });
          setAberto(false);
        },
      },
    );
    const sugestao = parseVoiceEvent(termo, {
      today: localTodayISO(),
      nowMinutes: localNowMinutes(),
    });
    itens.push({
      id: "novo-evento",
      grupo: "Criar",
      rotulo: `Novo evento: “${sugestao.title}”`,
      detalhe: `${formatLongDate(sugestao.date)}, ${formatTimeRange(sugestao.startMinute, sugestao.endMinute)}`,
      icone: CalendarPlus,
      executar: async () => {
        const r = await createEvent({
          title: sugestao.title.slice(0, 120),
          date: sugestao.date,
          startMinute: sugestao.startMinute,
          endMinute: sugestao.endMinute,
        });
        if (!r.ok) return void toast.error(r.error);
        toast.success(`Evento criado: ${formatLongDate(r.data.date)}.`, {
          action: {
            label: "Ver",
            onClick: () => router.push(calendarHref("day", r.data.date)),
          },
        });
        setAberto(false);
      },
    });
  }

  if (resultados) {
    for (const t of resultados.tasks) {
      itens.push({
        id: `t-${t.id}`,
        grupo: "Tarefas",
        rotulo: t.title,
        detalhe: t.columnTitle,
        icone: Kanban,
        executar: () => ir(`${ROUTES.work}?task=${t.id}`),
      });
    }
    for (const e of resultados.events) {
      itens.push({
        id: `e-${e.id}`,
        grupo: "Eventos",
        rotulo: e.title,
        detalhe: `${formatLongDate(e.date)}, ${minutesToTime(e.startMinute)}`,
        icone: CalendarDays,
        executar: () => ir(calendarHref("day", e.date)),
      });
    }
    for (const i of resultados.ideas) {
      itens.push({
        id: `i-${i.id}`,
        grupo: "Ideias",
        rotulo: i.title,
        detalhe: i.tags.map((t) => `#${t}`).join(" "),
        icone: Lightbulb,
        executar: () => ir(`${ROUTES.ideas}?q=${encodeURIComponent(i.title)}`),
      });
    }
  }

  if (!termo) {
    itens.push(
      {
        id: "ir-agenda",
        grupo: "Ir para",
        rotulo: "Agenda",
        icone: CalendarDays,
        executar: () => ir(ROUTES.calendar),
      },
      {
        id: "ir-trabalho",
        grupo: "Ir para",
        rotulo: "Trabalho",
        icone: Kanban,
        executar: () => ir(ROUTES.work),
      },
      {
        id: "ir-ideias",
        grupo: "Ir para",
        rotulo: "Ideias",
        icone: Lightbulb,
        executar: () => ir(ROUTES.ideas),
      },
      {
        id: "ir-snippets",
        grupo: "Ir para",
        rotulo: "Snippets",
        icone: FileCode2,
        executar: () => ir(ROUTES.snippets),
      },
      {
        id: "ir-revisao",
        grupo: "Ir para",
        rotulo: "Revisão da semana",
        icone: ClipboardCheck,
        executar: () => ir(ROUTES.review),
      },
      {
        id: "exportar",
        grupo: "Dados",
        rotulo: "Exportar meus dados (JSON)",
        icone: Download,
        executar: () => {
          setAberto(false);
          window.location.href = "/api/export";
        },
      },
    );
  }

  const atual = Math.min(selecionado, Math.max(itens.length - 1, 0));

  const aoTeclar = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelecionado((atual + 1) % Math.max(itens.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelecionado((atual - 1 + itens.length) % Math.max(itens.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      void itens[atual]?.executar();
    }
  };

  let grupoAnterior = "";

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: o clique é só no fundo escurecido; pelo teclado, Esc fecha.
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        setAberto(false);
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setAberto(false);
      }}
      aria-label="Busca e ações rápidas"
      className="mx-auto mt-[12vh] w-[min(calc(100vw-2rem),36rem)] overflow-hidden rounded-2xl border border-border bg-surface p-0 text-foreground shadow-2xl"
    >
      {aberto ? (
        <div className="flex max-h-[70dvh] flex-col">
          <div className="flex items-center gap-2 border-b border-border px-4">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setSelecionado(0);
              }}
              onKeyDown={aoTeclar}
              placeholder="Buscar ou criar… (ex.: reunião amanhã às 15h)"
              aria-label="Buscar eventos, tarefas e ideias"
              aria-controls="command-results"
              aria-activedescendant={itens[atual]?.id}
              className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
            <kbd className="shrink-0 rounded-md border border-border px-1.5 text-[10px] text-muted-foreground">
              Esc
            </kbd>
          </div>
          <div
            id="command-results"
            role="listbox"
            aria-label="Resultados"
            className="min-h-0 flex-1 overflow-y-auto p-2"
          >
            {itens.map((item, i) => {
              const cabecalho =
                item.grupo !== grupoAnterior ? item.grupo : null;
              grupoAnterior = item.grupo;
              const Icone = item.icone;
              return (
                <div key={item.id} role="presentation">
                  {cabecalho ? (
                    <p className="px-2 pt-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      {cabecalho}
                    </p>
                  ) : null}
                  {/* biome-ignore lint/a11y/useKeyWithClickEvents: a navegação por teclado fica no campo de busca (setas + Enter). */}
                  <div
                    id={item.id}
                    role="option"
                    aria-selected={i === atual}
                    tabIndex={-1}
                    onMouseEnter={() => setSelecionado(i)}
                    onClick={() => void item.executar()}
                    className={cn(
                      "flex min-w-0 cursor-pointer items-center gap-3 rounded-xl px-3 py-2",
                      i === atual && "bg-accent-soft",
                    )}
                  >
                    <Icone className="size-4 shrink-0 text-accent-text" />
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate text-sm"
                        title={item.rotulo}
                      >
                        {item.rotulo}
                      </span>
                      {item.detalhe ? (
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.detalhe}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </div>
              );
            })}
            {termo.length >= 2 &&
            !carregando &&
            resultados &&
            resultados.tasks.length +
              resultados.events.length +
              resultados.ideas.length ===
              0 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground">
                Nada encontrado com “{termo}”. Use uma das opções de criar
                acima.
              </p>
            ) : null}
            {carregando ? (
              <p className="px-3 py-3 text-xs text-muted-foreground">
                Buscando…
              </p>
            ) : null}
          </div>
          <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            ↑↓ para escolher · Enter para abrir · Ctrl+K abre de qualquer tela
          </p>
        </div>
      ) : null}
    </dialog>
  );
}
