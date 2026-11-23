"use client";

import { useAuth } from "@clerk/nextjs";
import { CloudOff, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  type QueuedSnippet,
  readSnippetQueue,
  removeSnippetFromQueue,
  SNIPPET_QUEUE_EVENT,
  SNIPPET_QUEUE_KEY,
} from "@/lib/snippet-queue";
import {
  flushSnippetQueue,
  notifySnippetQueueChange,
} from "@/lib/snippet-queue-flush";

function assinar(avisar: () => void) {
  window.addEventListener(SNIPPET_QUEUE_EVENT, avisar);
  window.addEventListener("storage", avisar);
  return () => {
    window.removeEventListener(SNIPPET_QUEUE_EVENT, avisar);
    window.removeEventListener("storage", avisar);
  };
}

// O snapshot precisa ser estável entre leituras iguais: compara o texto bruto.
let ultimoBruto: string | null | undefined;
let ultimaFila: QueuedSnippet[] = [];
function lerFila(): QueuedSnippet[] {
  try {
    const bruto = localStorage.getItem(SNIPPET_QUEUE_KEY);
    if (bruto !== ultimoBruto) {
      ultimoBruto = bruto;
      ultimaFila = readSnippetQueue(localStorage);
    }
    return ultimaFila;
  } catch {
    return FILA_VAZIA;
  }
}
const FILA_VAZIA: QueuedSnippet[] = [];

/** Snippets criados offline que ainda não chegaram ao servidor. */
export function PendingSnippets() {
  const { userId } = useAuth();
  const router = useRouter();
  const fila = useSyncExternalStore(assinar, lerFila, () => FILA_VAZIA);
  const [descartando, setDescartando] = useState<QueuedSnippet | null>(null);
  const [enviando, setEnviando] = useState(false);

  const enviarAgora = useCallback(async () => {
    if (!userId) return;
    setEnviando(true);
    const { sent } = await flushSnippetQueue(userId);
    setEnviando(false);
    if (sent > 0) {
      toast.success("Snippet enviado.");
      router.refresh();
    } else if (!navigator.onLine) {
      toast.info("Ainda sem conexão. Tentaremos de novo quando voltar.");
    }
  }, [userId, router]);

  const meus = fila.filter((i) => i.userId === userId);
  if (meus.length === 0) return null;

  return (
    <section
      aria-label="Snippets aguardando conexão"
      className="flex flex-col gap-3 rounded-2xl border border-dashed border-border-strong bg-surface p-4"
    >
      <p className="flex items-center gap-2 text-sm font-medium">
        <CloudOff className="size-4 shrink-0 text-muted-foreground" />
        Aguardando conexão ({meus.length})
      </p>
      <p className="text-xs text-muted-foreground">
        Ficam guardados só neste navegador (sem criptografia) até serem
        enviados. Depois de enviados, somem daqui.
      </p>
      <ul className="flex flex-col gap-2">
        {meus.map((item) => {
          const titulo =
            item.description || item.files[0]?.filename || "Sem título";
          return (
            <li
              key={item.id}
              className="flex min-w-0 items-center gap-3 rounded-xl bg-surface-muted px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm" title={titulo}>
                  {titulo}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.error
                    ? `Recusado: ${item.error}`
                    : `${item.files.length} ${item.files.length === 1 ? "arquivo" : "arquivos"} · esperando a internet`}
                </p>
              </div>
              <Button
                variant="danger-ghost"
                size="icon-sm"
                onClick={() => setDescartando(item)}
                aria-label={`Descartar ${titulo}`}
                title="Descartar"
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          );
        })}
      </ul>
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={enviarAgora}
          disabled={enviando}
        >
          <RefreshCw className="size-4" />
          {enviando ? "Enviando…" : "Tentar enviar agora"}
        </Button>
      </div>

      <ConfirmDialog
        open={descartando !== null}
        title="Descartar snippet?"
        description="Ele ainda não foi enviado ao servidor: se descartar, o texto é perdido."
        confirmLabel="Descartar"
        onConfirm={() => {
          if (descartando) {
            try {
              removeSnippetFromQueue(localStorage, descartando.id);
            } catch {
              // sem localStorage: nada a remover
            }
            notifySnippetQueueChange();
          }
          setDescartando(null);
        }}
        onClose={() => setDescartando(null)}
      />
    </section>
  );
}
