import { z } from "zod";
import { CALENDAR_VIEWS } from "./calendar-views";
import { isValidISODate, MINUTES_PER_DAY } from "./dates";
import { EVENT_COLORS } from "./event-colors";
import { MAX_TAGS } from "./ideas";
import { MAX_IMAGES_PER_IDEA } from "./image-file";
import { MAX_LABELS } from "./labels";
import { RECURRENCES } from "./recurrence";
import {
  MAX_DESCRIPTION_CHARS,
  MAX_FILE_CHARS,
  MAX_FILENAME_CHARS,
  MAX_SNIPPET_CHARS,
  MAX_SNIPPET_FILES,
  SHARE_EXPIRIES,
  SNIPPET_EXPIRIES,
} from "./snippets";

/**
 * Schemas centralizados: o servidor valida com `safeParse` e os formulários
 * usam os mesmos via `zodResolver`.
 */

const id = z
  .string({ error: "Identificador inválido." })
  .trim()
  .min(1, "Identificador inválido.")
  .max(64, "Identificador inválido.");

const isoDate = z
  .string({ error: "Informe a data." })
  .refine(isValidISODate, "Data inválida. Use o seletor de data.");

/** Texto opcional: string vazia vira null. */
const optionalText = (max: number, mensagem: string) =>
  z
    .string()
    .trim()
    .max(max, mensagem)
    .nullish()
    .transform((v) => (v ? v : null));

// --- Agenda -----------------------------------------------------------------

export const eventSchema = z
  .object({
    title: z
      .string({ error: "Informe o título do evento." })
      .trim()
      .min(1, "Informe o título do evento.")
      .max(120, "O título pode ter no máximo 120 caracteres."),
    description: optionalText(
      2000,
      "A descrição pode ter no máximo 2000 caracteres.",
    ),
    date: isoDate,
    startMinute: z
      .number({ error: "Informe o horário de início." })
      .int("Horário de início inválido.")
      .min(0, "Horário de início inválido.")
      .max(MINUTES_PER_DAY - 15, "O evento precisa começar até 23:45."),
    endMinute: z
      .number({ error: "Informe o horário de término." })
      .int("Horário de término inválido.")
      .min(15, "Horário de término inválido.")
      .max(MINUTES_PER_DAY, "O evento precisa terminar até 24:00."),
    color: z
      .enum(EVENT_COLORS, { error: "Escolha uma cor." })
      .default("NEUTRAL"),
    ideaId: id.nullish(),
    /** Tarefa atendida por este bloco de foco (time-blocking). */
    taskId: id.nullish(),
    recurrence: z
      .enum(RECURRENCES, { error: "Repetição inválida." })
      .nullish()
      .transform((v) => v ?? null),
    recurrenceUntil: isoDate.nullish().transform((v) => v ?? null),
  })
  .refine((e) => e.endMinute > e.startMinute, {
    message: "O término deve ser depois do início.",
    path: ["endMinute"],
  })
  .refine((e) => !e.recurrenceUntil || e.recurrenceUntil >= e.date, {
    message: "A repetição precisa terminar depois do primeiro dia.",
    path: ["recurrenceUntil"],
  });

export const moveEventSchema = z.object({
  id,
  /** Em série: a ocorrência arrastada (só ela se move). */
  occurrenceDate: isoDate.optional(),
  date: isoDate,
  startMinute: z
    .number()
    .int("Horário inválido.")
    .min(0, "O evento não pode começar antes de 00:00.")
    .max(MINUTES_PER_DAY - 15, "O evento precisa começar até 23:45."),
});

export const resizeEventSchema = z.object({
  id,
  endMinute: z
    .number()
    .int("Horário inválido.")
    .min(15, "Horário de término inválido.")
    .max(MINUTES_PER_DAY, "O evento precisa terminar até 24:00."),
});

export const deleteEventSchema = z.object({
  id,
  /** "occurrence" tira só um dia da série; "series" exclui tudo. */
  scope: z.enum(["occurrence", "series"]).default("series"),
  occurrenceDate: isoDate.optional(),
});

/** ?view=week&date=2026-10-26 — valores inválidos caem no padrão. */
export const calendarParamsSchema = z.object({
  view: z.enum(CALENDAR_VIEWS).catch("week"),
  date: isoDate.optional().catch(undefined),
});

// --- Trabalho (Kanban) ------------------------------------------------------

const columnTitle = z
  .string({ error: "Informe o nome da coluna." })
  .trim()
  .min(1, "Informe o nome da coluna.")
  .max(40, "O nome da coluna pode ter no máximo 40 caracteres.");

export const createColumnSchema = z.object({ title: columnTitle });
export const renameColumnSchema = z.object({ id, title: columnTitle });
export const reorderColumnsSchema = z.object({
  orderedIds: z
    .array(id, { error: "Ordem de colunas inválida." })
    .min(1, "Ordem de colunas inválida.")
    .max(50, "Ordem de colunas inválida."),
});

export const reorderSubtasksSchema = z.object({
  taskId: id,
  orderedIds: z
    .array(id, { error: "Ordem da checklist inválida." })
    .min(1, "Ordem da checklist inválida.")
    .max(200, "Ordem da checklist inválida."),
});

const taskTitle = z
  .string({ error: "Informe o título da tarefa." })
  .trim()
  .min(1, "Informe o título da tarefa.")
  .max(160, "O título pode ter no máximo 160 caracteres.");

export const createTaskSchema = z.object({
  columnId: id,
  title: taskTitle,
  description: optionalText(
    4000,
    "A descrição pode ter no máximo 4000 caracteres.",
  ),
});

export const updateTaskSchema = z.object({
  id,
  title: taskTitle,
  description: optionalText(
    4000,
    "A descrição pode ter no máximo 4000 caracteres.",
  ),
});

export const taskPrioritySchema = z.object({
  id,
  priority: z.boolean({ error: "Prioridade inválida." }),
});

export const taskDueDateSchema = z.object({
  id,
  /** null remove o prazo. */
  dueDate: isoDate.nullable(),
});

export const taskStartDateSchema = z.object({
  id,
  /** null remove o início. */
  startDate: isoDate.nullable(),
});

export const taskLabelsSchema = z.object({
  id,
  labels: z
    .array(
      z.string().trim().max(30, "Cada etiqueta pode ter até 30 caracteres."),
      { error: "Etiquetas inválidas." },
    )
    .max(MAX_LABELS, `Use no máximo ${MAX_LABELS} etiquetas.`),
});

export const quickTaskSchema = z.object({
  title: z
    .string({ error: "Informe o título da tarefa." })
    .trim()
    .min(1, "Informe o título da tarefa.")
    .max(160, "O título pode ter no máximo 160 caracteres."),
});

export const moveTaskSchema = z.object({
  taskId: id,
  toColumnId: id,
  toIndex: z
    .number({ error: "Posição inválida." })
    .int("Posição inválida.")
    .min(0, "Posição inválida."),
});

const subtaskTitle = z
  .string({ error: "Descreva a subtarefa." })
  .trim()
  .min(1, "Descreva a subtarefa.")
  .max(200, "A subtarefa pode ter no máximo 200 caracteres.");

export const createSubtaskSchema = z.object({
  taskId: id,
  title: subtaskTitle,
});
export const toggleSubtaskSchema = z.object({
  id,
  done: z.boolean({ error: "Estado da subtarefa inválido." }),
});

// --- Ideias -----------------------------------------------------------------

export const captureIdeaSchema = z.object({
  text: z
    .string({ error: "Escreva ou dite a ideia." })
    .trim()
    .min(1, "Escreva ou dite a ideia.")
    .max(5000, "A ideia pode ter no máximo 5000 caracteres."),
});

/** Imagens enviadas por FormData (o conteúdo é conferido pelos bytes depois). */
const imageFiles = z
  .array(z.instanceof(File, { error: "Arquivo de imagem inválido." }))
  .max(
    MAX_IMAGES_PER_IDEA,
    `Anexe no máximo ${MAX_IMAGES_PER_IDEA} imagens por ideia.`,
  );

/** Captura com imagens: o texto pode ficar vazio se houver imagem. */
export const captureIdeaWithImagesSchema = z
  .object({
    text: z
      .string()
      .trim()
      .max(5000, "A ideia pode ter no máximo 5000 caracteres."),
    images: imageFiles,
  })
  .refine((v) => v.text.length > 0 || v.images.length > 0, {
    message: "Escreva, dite ou cole uma imagem.",
    path: ["text"],
  });

export const addIdeaImagesSchema = z.object({
  ideaId: id,
  images: imageFiles.min(1, "Escolha uma imagem."),
});

export const updateIdeaSchema = z.object({
  id,
  title: z
    .string({ error: "Informe o título da ideia." })
    .trim()
    .min(1, "Informe o título da ideia.")
    .max(120, "O título pode ter no máximo 120 caracteres."),
  summary: optionalText(5000, "O resumo pode ter no máximo 5000 caracteres."),
  tags: z
    .array(
      z
        .string()
        .trim()
        .max(30, "Cada palavra-chave pode ter até 30 caracteres."),
      { error: "Palavras-chave inválidas." },
    )
    .max(MAX_TAGS, `Use no máximo ${MAX_TAGS} palavras-chave.`),
});

export const convertIdeaSchema = z.object({ ideaId: id });

export const ideaFlagSchema = z.object({
  id,
  value: z.boolean({ error: "Valor inválido." }),
});

// --- Busca e preferências -------------------------------------------------

export const searchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, "Digite pelo menos 2 letras.")
    .max(80, "Busca longa demais."),
});

export const timeZoneSchema = z.object({
  timeZone: z
    .string()
    .max(64, "Fuso horário inválido.")
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("pt-BR", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "Fuso horário inválido."),
});

export const idSchema = z.object({ id });

export type EventInput = z.input<typeof eventSchema>;
export type EventData = z.infer<typeof eventSchema>;

// --- Snippets ---------------------------------------------------------------

const snippetFileSchema = z.object({
  /** Vazio vira "arquivo-N.txt" no servidor. */
  filename: z
    .string({ error: "Nome de arquivo inválido." })
    .trim()
    .max(
      MAX_FILENAME_CHARS,
      `O nome do arquivo pode ter no máximo ${MAX_FILENAME_CHARS} caracteres.`,
    )
    .refine(
      (v) => !/[\\/]/.test(v),
      "O nome do arquivo não pode ter barras (/ ou \\).",
    ),
  // Sem trim: o texto (e a indentação) é guardado exatamente como foi escrito.
  content: z
    .string({ error: "Escreva o conteúdo do arquivo." })
    .refine((v) => v.trim().length > 0, "Escreva o conteúdo de cada arquivo.")
    .refine(
      (v) => v.length <= MAX_FILE_CHARS,
      `Cada arquivo pode ter no máximo ${MAX_FILE_CHARS.toLocaleString("pt-BR")} caracteres.`,
    ),
});

const snippetBase = z.object({
  description: optionalText(
    MAX_DESCRIPTION_CHARS,
    `A descrição pode ter no máximo ${MAX_DESCRIPTION_CHARS} caracteres.`,
  ),
  files: z
    .array(snippetFileSchema, { error: "Adicione ao menos um arquivo." })
    .min(1, "Adicione ao menos um arquivo.")
    .max(
      MAX_SNIPPET_FILES,
      `Um snippet pode ter no máximo ${MAX_SNIPPET_FILES} arquivos.`,
    ),
});

const totalDeCaracteres = (files: { content: string }[]) =>
  files.reduce((soma, f) => soma + f.content.length, 0) <= MAX_SNIPPET_CHARS;
const MENSAGEM_TOTAL = `O snippet pode ter no máximo ${MAX_SNIPPET_CHARS.toLocaleString("pt-BR")} caracteres no total.`;

export const createSnippetSchema = snippetBase
  .extend({
    expiry: z.enum(SNIPPET_EXPIRIES, { error: "Escolha quando apagar." }),
  })
  .refine((v) => totalDeCaracteres(v.files), MENSAGEM_TOTAL);

export const updateSnippetSchema = snippetBase
  .extend({
    id,
    /** "keep" mantém a validade que o snippet já tem. */
    expiry: z.enum([...SNIPPET_EXPIRIES, "keep"], {
      error: "Escolha quando apagar.",
    }),
  })
  .refine((v) => totalDeCaracteres(v.files), MENSAGEM_TOTAL);

export type SnippetFormInput = z.input<typeof createSnippetSchema>;

export const createShareSchema = z.object({
  snippetId: id,
  expiry: z.enum(SHARE_EXPIRIES, { error: "Escolha até quando o link vale." }),
});

export const shareIdSchema = z.object({ id });
