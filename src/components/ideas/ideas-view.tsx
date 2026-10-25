"use client";

import {
  Archive,
  CloudOff,
  LayoutGrid,
  List,
  Mic,
  Search,
  SendHorizontal,
  Square,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  EventDialog,
  type EventDialogState,
} from "@/components/calendar/event-dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { inputClasses } from "@/components/ui/field";
import { useServerState } from "@/hooks/use-server-state";
import {
  SPEECH_UNSUPPORTED_MESSAGE,
  useSpeechRecognition,
} from "@/hooks/use-speech-recognition";
import { defaultEndMinute } from "@/lib/calendar-layout";
import { calendarHref } from "@/lib/calendar-views";
import {
  formatLongDate,
  localNowMinutes,
  localTodayISO,
  MINUTES_PER_DAY,
} from "@/lib/dates";
import { filterIdeas, normalizeTag, parseIdeaInput } from "@/lib/ideas";
import { enqueue, readQueue, removeFromQueue } from "@/lib/offline-queue";
import { ROUTES } from "@/lib/routes";
import type { CalendarEvent, IdeaItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  captureIdea,
  convertIdeaToTask,
  deleteIdea,
  setIdeaArchived,
  setIdeaPinned,
} from "@/server/actions/ideas";
import { IdeaCard } from "./idea-card";
import { IdeaDialog } from "./idea-dialog";

type Layout = "grid" | "list";
const LAYOUT_KEY = "ideas-layout";
const PAUSA_KEY = "ideas-save-on-pause";
/** Silêncio (ms) depois do último trecho ditado para salvar sozinho. */
const PAUSA_PARA_SALVAR_MS = 2500;
const MAX_TAGS_NA_NUVEM = 15;

export function IdeasView({ ideas: doServidor }: { ideas: IdeaItem[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [ideias, setIdeias] = useServerState(doServidor);
  const [texto, setTexto] = useState("");
  const textoRef = useRef("");
  const [busca, setBusca] = useState(() => params.get("q") ?? "");
  const [layout, setLayout] = useState<Layout>("grid");
  const [verArquivadas, setVerArquivadas] = useState(false);
  const [salvarNaPausa, setSalvarNaPausa] = useState(true);
  const [naFila, setNaFila] = useState(0);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [editando, setEditando] = useState<IdeaItem | null>(null);
  const [excluindo, setExcluindo] = useState<IdeaItem | null>(null);
  const [agendando, setAgendando] = useState<EventDialogState | null>(null);
  const [pendente, startTransition] = useTransition();
  const capturaRef = useRef<HTMLTextAreaElement>(null);
  const buscaRef = useRef<HTMLInputElement>(null);
  const pausaTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mudarTexto = (valor: string) => {
    textoRef.current = valor;
    setTexto(valor);
  };

  // Ditado contínuo: cada trecho entra no campo; com "salvar na pausa", um
  // silêncio de alguns segundos salva a ideia e o microfone segue ouvindo.
  const voz = useSpeechRecognition({
    continuous: true,
    onFinal: (trecho) => {
      mudarTexto(textoRef.current ? `${textoRef.current} ${trecho}` : trecho);
      if (pausaTimer.current) clearTimeout(pausaTimer.current);
      if (salvarNaPausa) {
        pausaTimer.current = setTimeout(() => salvar(), PAUSA_PARA_SALVAR_MS);
      }
    },
  });

  // Preferências deste navegador.
  useEffect(() => {
    try {
      const salvo = localStorage.getItem(LAYOUT_KEY);
      if (salvo === "grid" || salvo === "list") setLayout(salvo);
      if (localStorage.getItem(PAUSA_KEY) === "0") setSalvarNaPausa(false);
      setNaFila(readQueue(localStorage).length);
    } catch {
      // Sem localStorage: ficam os padrões.
    }
  }, []);

  // Ideias guardadas sem internet: envia quando a conexão volta.
  useEffect(() => {
    const enviarFila = async () => {
      let fila: ReturnType<typeof readQueue>;
      try {
        fila = readQueue(localStorage);
      } catch {
        return;
      }
      if (fila.length === 0 || !navigator.onLine) return;
      let enviadas = 0;
      for (const item of fila) {
        try {
          const r = await captureIdea({ text: item.text });
          if (r.ok) {
            removeFromQueue(localStorage, item.id);
            enviadas += 1;
          }
        } catch {
          break; // Ainda sem conexão: tenta na próxima.
        }
      }
      setNaFila(readQueue(localStorage).length);
      if (enviadas > 0) {
        toast.success(
          enviadas === 1
            ? "1 ideia guardada offline foi enviada."
            : `${enviadas} ideias guardadas offline foram enviadas.`,
        );
      }
    };
    void enviarFila();
    window.addEventListener("online", enviarFila);
    return () => window.removeEventListener("online", enviarFila);
  }, []);

  useEffect(
    () => () => {
      if (pausaTimer.current) clearTimeout(pausaTimer.current);
    },
    [],
  );

  // Atalhos: "/" busca, "n" volta para a captura.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable], dialog"))
        return;
      if (e.key === "/") {
        e.preventDefault();
        buscaRef.current?.focus();
      } else if (e.key === "n") {
        e.preventDefault();
        capturaRef.current?.focus();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  const guardarPreferencia = (chave: string, valor: string) => {
    try {
      localStorage.setItem(chave, valor);
    } catch {
      // Ignora: vale só nesta visita.
    }
  };

  function salvar() {
    if (pausaTimer.current) clearTimeout(pausaTimer.current);
    const conteudo = textoRef.current.trim();
    if (!conteudo) return;
    const previa = parseIdeaInput(conteudo);
    const provisoria = `tmp-${crypto.randomUUID()}`;
    // Otimista: a ideia aparece na hora; o banco confirma em seguida.
    setIdeias((atual) => [
      {
        id: provisoria,
        ...previa,
        createdAt: new Date().toISOString(),
        pinned: false,
        archived: false,
        taskCount: 0,
        nextEventDate: null,
      },
      ...atual,
    ]);
    mudarTexto("");
    capturaRef.current?.focus();
    startTransition(async () => {
      try {
        const r = await captureIdea({ text: conteudo });
        if (!r.ok) {
          toast.error(r.error);
          setIdeias(doServidor);
          mudarTexto(conteudo);
        }
      } catch {
        // Sem conexão: guarda no navegador para enviar depois.
        enqueue(localStorage, conteudo);
        setNaFila(readQueue(localStorage).length);
        toast.info(
          "Sem conexão: a ideia ficou guardada neste navegador e será enviada quando a internet voltar.",
        );
      }
    });
  }

  const alternarVoz = () => {
    if (voz.listening) {
      voz.stop();
      return;
    }
    if (!voz.supported) {
      toast.error(SPEECH_UNSUPPORTED_MESSAGE);
      return;
    }
    voz.start();
    capturaRef.current?.focus();
  };

  const converter = (ideia: IdeaItem) => {
    setOcupada(ideia.id);
    startTransition(async () => {
      const r = await convertIdeaToTask({ ideaId: ideia.id });
      setOcupada(null);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(`Tarefa criada em “${r.data.columnTitle}”.`, {
        action: {
          label: "Abrir",
          onClick: () => router.push(`${ROUTES.work}?task=${r.data.taskId}`),
        },
      });
    });
  };

  const agendar = (ideia: IdeaItem) => {
    const inicio = Math.min(
      (Math.floor(localNowMinutes() / 60) + 1) * 60,
      MINUTES_PER_DAY - 60,
    );
    setAgendando({
      mode: "create",
      fromIdea: ideia.title,
      defaults: {
        title: ideia.title.slice(0, 120),
        description: ideia.summary?.slice(0, 2000) ?? "",
        date: localTodayISO(),
        startMinute: inicio,
        endMinute: defaultEndMinute(inicio),
        ideaId: ideia.id,
      },
    });
  };

  const aoAgendar = (evento: CalendarEvent) => {
    toast.success(`Ideia agendada para ${formatLongDate(evento.date)}.`, {
      action: {
        label: "Ver na agenda",
        onClick: () => router.push(calendarHref("week", evento.date)),
      },
    });
  };

  const marcar = (
    ideia: IdeaItem,
    mudanca: Partial<IdeaItem>,
    acao: () => Promise<{ ok: boolean; error?: string }>,
    mensagem?: string,
  ) => {
    setIdeias((atual) =>
      atual.map((i) => (i.id === ideia.id ? { ...i, ...mudanca } : i)),
    );
    startTransition(async () => {
      const r = await acao();
      if (!r.ok) {
        toast.error(r.error ?? "Não foi possível salvar agora.");
        setIdeias(doServidor);
      } else if (mensagem) {
        toast.success(mensagem);
      }
    });
  };

  const fixar = (ideia: IdeaItem) =>
    marcar(ideia, { pinned: !ideia.pinned }, () =>
      setIdeaPinned({ id: ideia.id, value: !ideia.pinned }),
    );

  const arquivar = (ideia: IdeaItem) =>
    marcar(
      ideia,
      { archived: !ideia.archived, pinned: false },
      () => setIdeaArchived({ id: ideia.id, value: !ideia.archived }),
      ideia.archived ? "Ideia restaurada." : "Ideia arquivada.",
    );

  const confirmarExclusao = () => {
    if (!excluindo) return;
    const alvo = excluindo;
    startTransition(async () => {
      const r = await deleteIdea({ id: alvo.id });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setExcluindo(null);
      toast.success("Ideia excluída.");
    });
  };

  const ativas = ideias.filter((i) => !i.archived);
  const arquivadas = ideias.filter((i) => i.archived);
  const base = verArquivadas ? arquivadas : ativas;
  const visiveis = filterIdeas(base, busca);
  const previa = texto.trim() ? parseIdeaInput(texto) : null;

  // Nuvem de tags: as mais usadas nas ideias ativas.
  const contagem = new Map<string, number>();
  for (const i of ativas) {
    for (const t of i.tags) contagem.set(t, (contagem.get(t) ?? 0) + 1);
  }
  const nuvem = [...contagem.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
    .slice(0, MAX_TAGS_NA_NUVEM);
  const termos = busca.trim().split(/\s+/).filter(Boolean);
  const tagAtiva = (tag: string) => termos.includes(`#${tag}`);
  const alternarTag = (tag: string) => {
    const termo = `#${normalizeTag(tag)}`;
    setBusca(
      tagAtiva(tag)
        ? termos.filter((t) => t !== termo).join(" ")
        : [...termos, termo].join(" "),
    );
  };

  const acoes = {
    onConvert: converter,
    onSchedule: agendar,
    onEdit: setEditando,
    onDelete: setExcluindo,
    onPin: fixar,
    onArchive: arquivar,
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Captura rápida */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
        className="rounded-3xl border border-border bg-surface p-3 shadow-sm focus-within:border-accent/60"
      >
        <label htmlFor="idea-capture" className="sr-only">
          Nova ideia
        </label>
        <textarea
          ref={capturaRef}
          id="idea-capture"
          // biome-ignore lint/a11y/noAutofocus: a tela existe para capturar rápido; o campo é o primeiro e único foco esperado.
          autoFocus
          rows={2}
          value={texto}
          maxLength={5000}
          onChange={(e) => mudarTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              salvar();
            }
          }}
          placeholder="Despeje a ideia aqui… Enter salva, Shift+Enter quebra linha, #tags viram palavras-chave."
          className="w-full resize-none bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-muted-foreground"
        />
        {voz.listening && voz.interim ? (
          <p className="px-2 pb-1 text-sm text-muted-foreground italic">
            {voz.interim}…
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2">
          <button
            type="button"
            onClick={alternarVoz}
            aria-pressed={voz.listening}
            aria-label={
              voz.listening ? "Parar ditado" : "Ditar ideias (voz contínua)"
            }
            title={
              voz.listening ? "Parar ditado" : "Ditar ideias (voz contínua)"
            }
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-full transition",
              voz.listening
                ? "bg-mic text-mic-foreground ring-4 ring-mic/25"
                : "text-mic hover:bg-surface-muted",
            )}
          >
            {voz.listening ? (
              <Square className="size-3.5" fill="currentColor" />
            ) : (
              <Mic className="size-[18px]" />
            )}
          </button>
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={salvarNaPausa}
              onChange={(e) => {
                setSalvarNaPausa(e.target.checked);
                guardarPreferencia(PAUSA_KEY, e.target.checked ? "1" : "0");
              }}
              className="accent-accent"
            />
            Salvar ao pausar a fala
          </label>
          <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            {voz.error ? (
              <span className="text-danger">{voz.error}</span>
            ) : voz.listening ? (
              salvarNaPausa ? (
                "Ouvindo sem parar — faça uma pausa para salvar cada ideia."
              ) : (
                "Ouvindo sem parar — pressione Enter para salvar cada ideia."
              )
            ) : previa ? (
              <>
                <span className="font-medium text-foreground">
                  {previa.title}
                </span>
                {previa.tags.length > 0
                  ? ` · ${previa.tags.map((t) => `#${t}`).join(" ")}`
                  : ""}
              </>
            ) : (
              "Título, resumo e palavras-chave são separados automaticamente."
            )}
          </p>
          <button
            type="submit"
            disabled={!texto.trim()}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-40"
          >
            <SendHorizontal className="size-4" />
            Salvar
          </button>
        </div>
        {naFila > 0 ? (
          <p className="mt-2 flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
            <CloudOff className="size-3.5" />
            {naFila === 1
              ? "1 ideia guardada offline, esperando a conexão."
              : `${naFila} ideias guardadas offline, esperando a conexão.`}
          </p>
        ) : null}
      </form>

      {/* Busca + visualização */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-60">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={buscaRef}
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por título ou palavra-chave (atalho: /)"
            aria-label="Buscar ideias por título ou palavra-chave"
            className={cn(inputClasses, "pl-9")}
          />
        </div>
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {busca.trim()
            ? `${visiveis.length} de ${base.length}`
            : `${base.length} ${base.length === 1 ? "ideia" : "ideias"}`}
        </span>
        <button
          type="button"
          onClick={() => setVerArquivadas((v) => !v)}
          aria-pressed={verArquivadas}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors",
            verArquivadas
              ? "border-accent bg-accent-soft text-foreground"
              : "border-border bg-surface text-muted-foreground hover:text-foreground",
          )}
        >
          <Archive className="size-3.5" />
          Arquivadas
          {arquivadas.length > 0 ? (
            <span className="tabular-nums">{arquivadas.length}</span>
          ) : null}
        </button>
        <div
          role="radiogroup"
          aria-label="Visualização"
          className="flex shrink-0 rounded-xl border border-border bg-surface p-0.5"
        >
          {(
            [
              { valor: "grid", rotulo: "Grade", Icone: LayoutGrid },
              { valor: "list", rotulo: "Lista", Icone: List },
            ] as const
          ).map(({ valor, rotulo, Icone }) => (
            // biome-ignore lint/a11y/useSemanticElements: alternador visual de dois estados.
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={layout === valor}
              aria-label={rotulo}
              title={rotulo}
              onClick={() => {
                setLayout(valor);
                guardarPreferencia(LAYOUT_KEY, valor);
              }}
              className={cn(
                "grid size-8 place-items-center rounded-lg text-muted-foreground",
                layout === valor && "bg-surface-muted text-foreground",
              )}
            >
              <Icone className="size-4" />
            </button>
          ))}
        </div>
      </div>

      {/* Nuvem de palavras-chave */}
      {!verArquivadas && nuvem.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Filtrar por palavra-chave"
          className="flex flex-wrap gap-1.5"
        >
          {nuvem.map(([tag, n]) => (
            <button
              key={tag}
              type="button"
              aria-pressed={tagAtiva(tag)}
              onClick={() => alternarTag(tag)}
              className={cn(
                "inline-flex max-w-48 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors",
                tagAtiva(tag)
                  ? "bg-accent text-accent-foreground"
                  : "bg-accent-soft text-accent-text hover:brightness-95",
              )}
            >
              <span className="truncate">#{tag}</span>
              <span className="tabular-nums opacity-70">{n}</span>
            </button>
          ))}
        </div>
      ) : null}

      {/* Ideias */}
      {base.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border px-6 py-14 text-center text-sm text-muted-foreground">
          {verArquivadas
            ? "Nenhuma ideia arquivada."
            : "Nenhuma ideia ainda. Escreva ou dite a primeira acima — sem formulário, sem campos obrigatórios."}
        </p>
      ) : visiveis.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-border px-6 py-14 text-center text-sm text-muted-foreground">
          Nenhuma ideia com “{busca.trim()}” no título ou nas palavras-chave.
        </p>
      ) : layout === "grid" ? (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3">
          {visiveis.map((ideia) => (
            <IdeaCard
              key={ideia.id}
              idea={ideia}
              layout="grid"
              busy={pendente && ocupada === ideia.id}
              {...acoes}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visiveis.map((ideia) => (
            <IdeaCard
              key={ideia.id}
              idea={ideia}
              layout="list"
              busy={pendente && ocupada === ideia.id}
              {...acoes}
            />
          ))}
        </div>
      )}

      <IdeaDialog idea={editando} onClose={() => setEditando(null)} />
      <EventDialog
        state={agendando}
        onClose={() => setAgendando(null)}
        onCreated={aoAgendar}
      />
      <ConfirmDialog
        open={!!excluindo}
        title="Excluir ideia?"
        description={
          excluindo
            ? `“${excluindo.title}” será excluída. Tarefas e eventos criados a partir dela continuam onde estão. Para só tirar da lista, use Arquivar.`
            : ""
        }
        pending={pendente}
        onConfirm={confirmarExclusao}
        onClose={() => setExcluindo(null)}
      />
    </div>
  );
}
