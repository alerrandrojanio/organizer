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
import { getPrisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import {
  createSnippetSchema,
  idSchema,
  type SnippetFormInput,
  updateSnippetSchema,
} from "@/lib/schemas";
import { defaultFilename, expiresAtFor } from "@/lib/snippets";
import { encryptText } from "@/server/snippet-crypto";

/** Criptografa arquivos e descrição antes de qualquer gravação. */
function cifrar(
  userId: string,
  description: string | null,
  files: { filename: string; content: string }[],
) {
  return {
    description: description ? encryptText(description, userId) : null,
    files: files.map((f, position) => ({
      userId,
      position,
      filename: encryptText(f.filename || defaultFilename(position), userId),
      content: encryptText(f.content, userId),
    })),
  };
}

export async function createSnippet(
  input: SnippetFormInput,
): Promise<ActionResult<{ id: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = createSnippetSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { expiry, files } = parsed.data;

  try {
    await ensureUser(userId);
    const dados = cifrar(userId, parsed.data.description, files);
    const snippet = await getPrisma().snippet.create({
      data: {
        userId,
        description: dados.description,
        expiresAt: expiresAtFor(expiry),
        files: { create: dados.files },
      },
      select: { id: true },
    });

    revalidatePath(ROUTES.snippets);
    return ok(snippet);
  } catch (error) {
    console.error("[snippets] create falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Substitui descrição e arquivos. `expiry: "keep"` não mexe na validade. */
export async function updateSnippet(
  input: Omit<SnippetFormInput, "expiry"> & {
    id: string;
    expiry: SnippetFormInput["expiry"] | "keep";
  },
): Promise<ActionResult<{ id: string }>> {
  const userId = await getUserIdOrThrow();
  const parsed = updateSnippetSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { id, expiry, files } = parsed.data;
  const prisma = getPrisma();

  try {
    const dados = cifrar(userId, parsed.data.description, files);
    const alterado = await prisma.$transaction(async (tx) => {
      const { count } = await tx.snippet.updateMany({
        where: { id, userId },
        data: {
          description: dados.description,
          ...(expiry === "keep" ? {} : { expiresAt: expiresAtFor(expiry) }),
        },
      });
      if (count === 0) return false;
      await tx.snippetFile.deleteMany({ where: { snippetId: id, userId } });
      await tx.snippetFile.createMany({
        data: dados.files.map((f) => ({ ...f, snippetId: id })),
      });
      return true;
    });
    if (!alterado) return fail("Snippet não encontrado.");

    revalidatePath(ROUTES.snippets);
    return ok({ id });
  } catch (error) {
    console.error("[snippets] update falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

export async function deleteSnippet(input: {
  id: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().snippet.deleteMany({
      where: { id: parsed.data.id, userId },
    });
    if (count === 0) return fail("Snippet não encontrado.");

    revalidatePath(ROUTES.snippets);
    return ok();
  } catch (error) {
    console.error("[snippets] delete falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
