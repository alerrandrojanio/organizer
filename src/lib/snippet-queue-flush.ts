import { createSnippet } from "@/server/actions/snippets";
import {
  readSnippetQueue,
  removeSnippetFromQueue,
  SNIPPET_QUEUE_EVENT,
  setSnippetQueueError,
} from "./snippet-queue";

export function notifySnippetQueueChange(): void {
  window.dispatchEvent(new Event(SNIPPET_QUEUE_EVENT));
}

let enviando = false;

/**
 * Envia os snippets guardados offline da conta `userId`. Os que o servidor
 * recusar (ex.: texto grande demais) ficam na fila com o motivo, para o
 * usuário decidir; sem conexão, para e tenta na próxima.
 */
export async function flushSnippetQueue(
  userId: string,
): Promise<{ sent: number; refused: number }> {
  const resultado = { sent: 0, refused: 0 };
  // Uma só execução por aba; entre abas, o Web Locks (quando existe).
  if (enviando || !navigator.onLine) return resultado;
  enviando = true;
  try {
    const rodar = async () => {
      for (const item of readSnippetQueue(localStorage)) {
        if (item.userId !== userId || item.error) continue;
        try {
          const r = await createSnippet({
            description: item.description,
            expiry: item.expiry,
            files: item.files,
          });
          if (r.ok) {
            removeSnippetFromQueue(localStorage, item.id);
            resultado.sent += 1;
          } else {
            setSnippetQueueError(localStorage, item.id, r.error);
            resultado.refused += 1;
          }
        } catch {
          break; // Ainda sem conexão.
        }
      }
    };
    if ("locks" in navigator) {
      await navigator.locks.request("snippet-queue", rodar);
    } else {
      await rodar();
    }
  } catch {
    // localStorage indisponível: nada a enviar.
  } finally {
    enviando = false;
    notifySnippetQueueChange();
  }
  return resultado;
}
