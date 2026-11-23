"use server";

import { revalidatePath } from "next/cache";
import {
  type ActionResult,
  fail,
  firstIssue,
  GENERIC_ERROR,
  ok,
} from "@/lib/action-result";
import { getUserIdOrThrow } from "@/lib/auth";
import { getPrisma } from "@/lib/prisma";
import { ROUTES } from "@/lib/routes";
import { createShareSchema, shareIdSchema } from "@/lib/schemas";
import { shareExpiresAt } from "@/lib/snippets";
import { encryptShare, newShareToken } from "@/server/share-crypto";
import { decryptText, encryptText } from "@/server/snippet-crypto";

/** Acima disso o blob (em base64) passaria do limite de resposta da página pública. */
const MAX_BLOB_BYTES = 5_000_000;

/**
 * Cria um link secreto: guarda uma cópia do snippet cifrada com uma chave
 * nova. A chave volta só para o dono, que a coloca no fragmento (#) da URL;
 * o servidor guarda uma versão cifrada dela apenas para o dono copiar o link
 * de novo. O link mostra a cópia de agora: editar o snippet depois não muda
 * o que o link mostra.
 */
export async function createSnippetShare(input: {
  snippetId: string;
  expiry: string;
}): Promise<
  ActionResult<{
    id: string;
    token: string;
    key: string;
    createdAt: string;
    expiresAt: string | null;
  }>
> {
  const userId = await getUserIdOrThrow();
  const parsed = createShareSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));
  const { snippetId, expiry } = parsed.data;
  const prisma = getPrisma();

  try {
    const snippet = await prisma.snippet.findFirst({
      where: {
        id: snippetId,
        userId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: { files: { where: { userId }, orderBy: { position: "asc" } } },
    });
    if (!snippet) return fail("Snippet não encontrado.");

    const { key, blob } = encryptShare({
      description: snippet.description
        ? decryptText(snippet.description, userId)
        : null,
      files: snippet.files.map((f) => ({
        filename: decryptText(f.filename, userId),
        content: decryptText(f.content, userId),
      })),
    });
    if (blob.length > MAX_BLOB_BYTES) {
      return fail("O snippet é grande demais para virar um link.");
    }

    const token = newShareToken();
    const expiresAt = shareExpiresAt(expiry, snippet.expiresAt);
    const criado = await prisma.snippetShare.create({
      data: {
        userId,
        snippetId,
        token,
        blob,
        keyEnc: encryptText(key, userId),
        expiresAt,
      },
      select: { id: true, createdAt: true },
    });

    revalidatePath(`${ROUTES.snippets}/${snippetId}`);
    return ok({
      id: criado.id,
      token,
      key,
      createdAt: criado.createdAt.toISOString(),
      expiresAt: expiresAt?.toISOString() ?? null,
    });
  } catch (error) {
    console.error("[snippets] share falhou:", error);
    return fail(GENERIC_ERROR);
  }
}

/** Revoga o link: a URL deixa de abrir na hora. */
export async function revokeSnippetShare(input: {
  id: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = shareIdSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    const { count } = await getPrisma().snippetShare.deleteMany({
      where: { id: parsed.data.id, userId },
    });
    if (count === 0) return fail("Link não encontrado.");

    revalidatePath(ROUTES.snippets);
    return ok();
  } catch (error) {
    console.error("[snippets] revogar link falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
