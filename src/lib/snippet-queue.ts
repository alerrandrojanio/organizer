import { z } from "zod";
import { SNIPPET_EXPIRIES } from "./snippets";

/**
 * Fila de snippets criados sem conexão, guardada no navegador. Quando a
 * internet volta, o app envia um por um (veja snippet-queue-sync.tsx).
 *
 * ATENÇÃO: enquanto está na fila, o texto fica em claro no armazenamento do
 * navegador (a criptografia só acontece no servidor). Por isso sai da fila
 * assim que é enviado e a tela mostra o que está pendente.
 */
export const SNIPPET_QUEUE_KEY = "snippets-offline-queue";
/** Avisa as telas abertas de que a fila mudou. */
export const SNIPPET_QUEUE_EVENT = "snippet-queue-change";

const queuedSnippetSchema = z.object({
  id: z.string().min(1),
  /** Conta que criou: outra conta no mesmo navegador não envia nem vê. */
  userId: z.string().min(1),
  at: z.string(),
  description: z.string(),
  expiry: z.enum(SNIPPET_EXPIRIES),
  files: z
    .array(z.object({ filename: z.string(), content: z.string() }))
    .min(1),
  /** Motivo da última recusa do servidor (ex.: texto grande demais). */
  error: z.string().optional(),
});

export type QueuedSnippet = z.infer<typeof queuedSnippetSchema>;
export type QueuedSnippetInput = Omit<QueuedSnippet, "id" | "at" | "error">;

type Armazenamento = Pick<Storage, "getItem" | "setItem">;

export function readSnippetQueue(storage: Armazenamento): QueuedSnippet[] {
  try {
    const bruto: unknown = JSON.parse(
      storage.getItem(SNIPPET_QUEUE_KEY) ?? "[]",
    );
    if (!Array.isArray(bruto)) return [];
    return bruto.flatMap((item) => {
      const r = queuedSnippetSchema.safeParse(item);
      return r.success ? [r.data] : [];
    });
  } catch {
    return [];
  }
}

function gravar(storage: Armazenamento, fila: QueuedSnippet[]): void {
  storage.setItem(SNIPPET_QUEUE_KEY, JSON.stringify(fila));
}

/** Lança se não couber no armazenamento (o chamador avisa o usuário). */
export function enqueueSnippet(
  storage: Armazenamento,
  snippet: QueuedSnippetInput,
  agora = new Date(),
): QueuedSnippet {
  const item: QueuedSnippet = {
    ...snippet,
    id: `${agora.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    at: agora.toISOString(),
  };
  gravar(storage, [...readSnippetQueue(storage), item]);
  return item;
}

export function removeSnippetFromQueue(
  storage: Armazenamento,
  id: string,
): void {
  gravar(
    storage,
    readSnippetQueue(storage).filter((i) => i.id !== id),
  );
}

export function setSnippetQueueError(
  storage: Armazenamento,
  id: string,
  error: string,
): void {
  gravar(
    storage,
    readSnippetQueue(storage).map((i) => (i.id === id ? { ...i, error } : i)),
  );
}
