"use server";

import { revalidatePath } from "next/cache";
import {
  type ActionResult,
  fail,
  firstIssue,
  GENERIC_ERROR,
  ok,
} from "@/lib/action-result";
import { ensureUser, getUserIdOrThrow } from "@/lib/auth";
import { cleanTags, parseIdeaInput } from "@/lib/ideas";
import {
  type ImageMimeType,
  MAX_IMAGES_PER_IDEA,
  validateImage,
} from "@/lib/image-file";
import { getPrisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import {
  addIdeaImagesSchema,
  captureIdeaSchema,
  captureIdeaWithImagesSchema,
  convertIdeaSchema,
  ideaFlagSchema,
  idSchema,
  updateIdeaSchema,
} from "@/lib/schemas";
import { ensureBoard } from "@/server/data/work-data";

/** Captura rápida: o texto livre é separado em título, resumo e tags aqui. */
export async function captureIdea(input: {
  text: string;
}): Promise<ActionResult<{ id: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = captureIdeaSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    await ensureUser(userId);
    const ideia = await getPrisma().idea.create({
      data: { userId, ...parseIdeaInput(parsed.data.text) },
      select: { id: true },
    });

    revalidatePath(ROUTES.ideas);
    return ok(ideia);
  } catch (error) {
    console.error("[ideas] capture falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function updateIdea(input: {
  id: string;
  title: string;
  summary?: string | null;
  tags: string[];
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = updateIdeaSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, title, summary, tags } = parsed.data;

  try {
    const { count } = await getPrisma().idea.updateMany({
      where: { id, userId },
      data: { title, summary, tags: cleanTags(tags) },
    });
    if (count === 0) return fail("Ideia não encontrada.");

    revalidatePath(ROUTES.ideas);
    return ok();
  } catch (error) {
    console.error("[ideas] update falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Exclui a ideia. Tarefas e eventos criados a partir dela continuam existindo. */
export async function deleteIdea(input: { id: string }): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().idea.deleteMany({
      where: { id: parsed.data.id, userId },
    });
    if (count === 0) return fail("Ideia não encontrada.");

    revalidatePath(ROUTES.ideas);
    return ok();
  } catch (error) {
    console.error("[ideas] delete falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/**
 * "Converter em tarefa": cria um card no fim da primeira coluna do Kanban.
 * Uma ideia vira tarefa uma vez só (a tela esconde o botão; aqui é a garantia).
 */
export async function convertIdeaToTask(input: {
  ideaId: string;
}): Promise<ActionResult<{ taskId: string; columnTitle: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = convertIdeaSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const prisma = getPrisma();

  try {
    const ideia = await prisma.idea.findFirst({
      where: { id: parsed.data.ideaId, userId },
      select: {
        id: true,
        title: true,
        summary: true,
        tasks: { where: { userId }, select: { id: true }, take: 1 },
      },
    });
    if (!ideia) return fail("Ideia não encontrada.");
    if (ideia.tasks.length > 0) {
      return fail(
        "Esta ideia já virou tarefa. Abra a tarefa pelo card da ideia.",
      );
    }

    await ensureBoard(userId);
    const coluna = await prisma.column.findFirst({
      where: { userId },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, title: true },
    });
    if (!coluna) {
      return fail(
        "Crie uma coluna no quadro de Trabalho antes de converter a ideia.",
      );
    }

    const ultima = await prisma.task.aggregate({
      where: { columnId: coluna.id, userId },
      _max: { position: true },
    });
    const tarefa = await prisma.task.create({
      data: {
        userId,
        columnId: coluna.id,
        title: ideia.title,
        description: ideia.summary,
        ideaId: ideia.id,
        position: (ultima._max.position ?? -1) + 1,
      },
      select: { id: true },
    });

    revalidatePath(ROUTES.ideas);
    revalidatePath(ROUTES.work);
    return ok({ taskId: tarefa.id, columnTitle: coluna.title });
  } catch (error) {
    console.error("[ideas] convert falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Fixa (ou solta) a ideia no topo da lista. */
export async function setIdeaPinned(input: {
  id: string;
  value: boolean;
}): Promise<ActionResult> {
  return marcarIdeia(input, (value) => ({
    pinnedAt: value ? new Date() : null,
  }));
}

/** Arquiva (sai da lista principal, sem excluir) ou restaura a ideia. */
export async function setIdeaArchived(input: {
  id: string;
  value: boolean;
}): Promise<ActionResult> {
  return marcarIdeia(input, (value) => ({
    archivedAt: value ? new Date() : null,
    // Arquivada não fica fixada.
    ...(value ? { pinnedAt: null } : {}),
  }));
}

async function marcarIdeia(
  input: { id: string; value: boolean },
  dados: (value: boolean) => {
    pinnedAt?: Date | null;
    archivedAt?: Date | null;
  },
): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = ideaFlagSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, value } = parsed.data;

  try {
    const { count } = await getPrisma().idea.updateMany({
      where: { id, userId },
      data: dados(value),
    });
    if (count === 0) return fail("Ideia não encontrada.");

    revalidatePath(ROUTES.ideas);
    return ok();
  } catch (error) {
    console.error("[ideas] flag falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

type ImagemValidada = {
  mimeType: ImageMimeType;
  data: Uint8Array<ArrayBuffer>;
  size: number;
  width: number;
  height: number;
};

/** Lê e confere cada arquivo pelos bytes; para no primeiro inválido. */
async function lerImagens(
  arquivos: File[],
): Promise<
  { ok: true; imagens: ImagemValidada[] } | { ok: false; error: string }
> {
  const imagens: ImagemValidada[] = [];
  for (const arquivo of arquivos) {
    const data = new Uint8Array(await arquivo.arrayBuffer());
    const r = validateImage(data);
    if (!r.ok) return r;
    imagens.push({ data, size: data.length, ...r.info });
  }
  return { ok: true, imagens };
}

const arquivosDo = (formData: FormData) =>
  formData.getAll("images").filter((v): v is File => v instanceof File);

/**
 * Captura com imagens (print colado, arrastado ou escolhido). O texto pode
 * ficar vazio quando há imagem.
 */
export async function captureIdeaWithImages(
  formData: FormData,
): Promise<ActionResult<{ id: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = captureIdeaWithImagesSchema.safeParse({
    text: String(formData.get("text") ?? ""),
    images: arquivosDo(formData),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { text, images } = parsed.data;

  try {
    const lidas = await lerImagens(images);
    if (!lidas.ok) return fail(lidas.error);

    await ensureUser(userId);
    const dados = text
      ? parseIdeaInput(text)
      : { title: "Imagem sem descrição", summary: null, tags: [] };
    const ideia = await getPrisma().idea.create({
      data: {
        userId,
        ...dados,
        images: {
          create: lidas.imagens.map((img, position) => ({
            ...img,
            userId,
            position,
          })),
        },
      },
      select: { id: true },
    });

    revalidatePath(ROUTES.ideas);
    return ok(ideia);
  } catch (error) {
    console.error("[ideas] capture com imagens falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Anexa imagens a uma ideia existente (respeitando o máximo por ideia). */
export async function addIdeaImages(
  formData: FormData,
): Promise<ActionResult<{ ids: string[] }>> {
  const userId = await getUserIdOrThrow();
  const parsed = addIdeaImagesSchema.safeParse({
    ideaId: String(formData.get("ideaId") ?? ""),
    images: arquivosDo(formData),
  });
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { ideaId, images } = parsed.data;
  const prisma = getPrisma();

  try {
    const ideia = await prisma.idea.findFirst({
      where: { id: ideaId, userId },
      select: { id: true, _count: { select: { images: true } } },
    });
    if (!ideia) return fail("Ideia não encontrada.");
    if (ideia._count.images + images.length > MAX_IMAGES_PER_IDEA) {
      return fail(
        `Cada ideia pode ter no máximo ${MAX_IMAGES_PER_IDEA} imagens.`,
      );
    }

    const lidas = await lerImagens(images);
    if (!lidas.ok) return fail(lidas.error);

    const ultima = await prisma.ideaImage.aggregate({
      where: { ideaId, userId },
      _max: { position: true },
    });
    const inicio = (ultima._max.position ?? -1) + 1;
    const criadas = await prisma.$transaction(
      lidas.imagens.map((img, i) =>
        prisma.ideaImage.create({
          data: { ...img, userId, ideaId, position: inicio + i },
          select: { id: true },
        }),
      ),
    );

    revalidatePath(ROUTES.ideas);
    return ok({ ids: criadas.map((c) => c.id) });
  } catch (error) {
    console.error("[ideas] add images falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function deleteIdeaImage(input: {
  id: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().ideaImage.deleteMany({
      where: { id: parsed.data.id, userId },
    });
    if (count === 0) return fail("Imagem não encontrada.");

    revalidatePath(ROUTES.ideas);
    return ok();
  } catch (error) {
    console.error("[ideas] delete image falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
