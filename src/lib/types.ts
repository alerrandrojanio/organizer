import type { EventColorName } from "./event-colors";
import type { RecurrenceName } from "./recurrence";

/**
 * Uma ocorrência de evento, já serializada para a tela (sem Date). Eventos
 * recorrentes viram uma ocorrência por dia; todas compartilham o `id` da série.
 */
export type CalendarEvent = {
  /** Id da série (ou do evento único). */
  id: string;
  /** Chave única da ocorrência: "<id>:<yyyy-MM-dd>". */
  key: string;
  title: string;
  description: string | null;
  /** Dia desta ocorrência, "yyyy-MM-dd". */
  date: string;
  startMinute: number;
  endMinute: number;
  color: EventColorName;
  ideaId: string | null;
  taskId: string | null;
  recurrence: RecurrenceName | null;
  /** Primeiro dia da série, "yyyy-MM-dd". */
  seriesStart: string;
  recurrenceUntil: string | null;
};

/** Prazo de tarefa exibido na agenda. */
export type CalendarDeadline = {
  id: string;
  title: string;
  dueDate: string;
  priority: boolean;
  /** Já está na última coluna do quadro. */
  done: boolean;
};

/** Tarefa em aberto que pode virar bloco de foco na agenda. */
export type OpenTask = {
  id: string;
  title: string;
  priority: boolean;
  dueDate: string | null;
  columnTitle: string;
};

export type IdeaItem = {
  id: string;
  title: string;
  summary: string | null;
  tags: string[];
  createdAt: string;
  pinned: boolean;
  archived: boolean;
  /** Tarefas criadas a partir desta ideia. */
  taskCount: number;
  /** Tarefa criada a partir da ideia (null = ainda não virou tarefa). */
  taskId: string | null;
  /** Próximo evento agendado a partir desta ideia, "yyyy-MM-dd". */
  nextEventDate: string | null;
  images: IdeaImageRef[];
};

/**
 * Imagem de uma ideia (sem os bytes). `src` é a URL assinada pelo servidor
 * ou, nas ainda não enviadas, a URL local do navegador.
 */
export type IdeaImageRef = {
  id: string;
  width: number;
  height: number;
  src: string;
};

export type ArchivedTask = {
  id: string;
  title: string;
  columnTitle: string;
  archivedAt: string;
};

export type SearchResults = {
  events: { id: string; title: string; date: string; startMinute: number }[];
  tasks: { id: string; title: string; columnTitle: string }[];
  ideas: { id: string; title: string; tags: string[] }[];
};

/** Linha da lista de snippets (nomes e descrição já decifrados). */
export type SnippetSummary = {
  id: string;
  description: string | null;
  createdAt: string;
  /** Dia da criação no fuso da conta, yyyy-MM-dd. */
  createdDay: string;
  /** ISO; null = indeterminado. */
  expiresAt: string | null;
  files: { filename: string }[];
};

export type SnippetFileData = { id: string; filename: string; content: string };

/** Snippet completo, com o texto já decifrado. */
export type SnippetDetail = {
  id: string;
  description: string | null;
  createdAt: string;
  /** Dia da criação no fuso da conta, yyyy-MM-dd. */
  createdDay: string;
  expiresAt: string | null;
  files: SnippetFileData[];
};

/** Link compartilhado de um snippet, como o dono o vê (com a chave para remontar a URL). */
export type SnippetShareItem = {
  id: string;
  token: string;
  /** Chave do fragmento "#k=" (base64url). Só o dono recebe. */
  key: string;
  createdAt: string;
  /** ISO; null = indeterminado. */
  expiresAt: string | null;
};
