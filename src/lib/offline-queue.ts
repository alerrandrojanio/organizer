/**
 * Fila de ideias capturadas sem conexão, guardada no navegador. Quando a
 * internet volta, o app envia uma por uma e tira da fila as que deram certo.
 */
export const OFFLINE_QUEUE_KEY = "ideas-offline-queue";

export type QueuedIdea = { id: string; text: string; at: string };

type Armazenamento = Pick<Storage, "getItem" | "setItem">;

export function readQueue(storage: Armazenamento): QueuedIdea[] {
  try {
    const bruto = JSON.parse(storage.getItem(OFFLINE_QUEUE_KEY) ?? "[]");
    return Array.isArray(bruto)
      ? bruto.filter(
          (i): i is QueuedIdea =>
            typeof i?.id === "string" && typeof i?.text === "string",
        )
      : [];
  } catch {
    return [];
  }
}

export function enqueue(
  storage: Armazenamento,
  texto: string,
  agora = new Date(),
): QueuedIdea {
  const item = {
    id: `${agora.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    text: texto,
    at: agora.toISOString(),
  };
  storage.setItem(
    OFFLINE_QUEUE_KEY,
    JSON.stringify([...readQueue(storage), item]),
  );
  return item;
}

export function removeFromQueue(storage: Armazenamento, id: string): void {
  storage.setItem(
    OFFLINE_QUEUE_KEY,
    JSON.stringify(readQueue(storage).filter((i) => i.id !== id)),
  );
}
