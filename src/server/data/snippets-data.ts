import "server-only";
import { getUserIdOrRedirect, getUserTimeZone } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { getPrisma } from "@/lib/prisma";
import type {
  SnippetDetail,
  SnippetShareItem,
  SnippetSummary,
} from "@/lib/types";
import { decryptText } from "@/server/snippet-crypto";

/** Apaga os snippets vencidos do usuário (arquivos saem em cascata). */
export async function purgeExpiredSnippets(
  userId: string,
  agora = new Date(),
): Promise<void> {
  const prisma = getPrisma();
  await prisma.snippet.deleteMany({
    where: { userId, expiresAt: { lte: agora } },
  });
  // Links com prazo próprio, vencidos antes do snippet.
  await prisma.snippetShare.deleteMany({
    where: { userId, expiresAt: { lte: agora } },
  });
}

/** Snippets do usuário logado, mais novos primeiro. Só nomes: o texto não é lido. */
export async function getSnippets(): Promise<SnippetSummary[]> {
  const userId = await getUserIdOrRedirect();
  // Depois de ler a sessão: com Cache Components, `new Date()` antes quebraria o prerender.
  const agora = new Date();
  await purgeExpiredSnippets(userId, agora);
  const timeZone = await getUserTimeZone(userId);

  const snippets = await getPrisma().snippet.findMany({
    where: { userId, OR: [{ expiresAt: null }, { expiresAt: { gt: agora } }] },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      description: true,
      expiresAt: true,
      createdAt: true,
      files: {
        where: { userId },
        orderBy: { position: "asc" },
        select: { filename: true },
      },
    },
  });

  return snippets.map((s) => ({
    id: s.id,
    description: s.description ? decryptText(s.description, userId) : null,
    createdAt: s.createdAt.toISOString(),
    createdDay: todayISO(timeZone, s.createdAt),
    expiresAt: s.expiresAt?.toISOString() ?? null,
    files: s.files.map((f) => ({ filename: decryptText(f.filename, userId) })),
  }));
}

/** Um snippet do usuário logado, já decifrado; null se não existe ou venceu. */
export async function getSnippet(id: string): Promise<SnippetDetail | null> {
  const userId = await getUserIdOrRedirect();
  const agora = new Date();
  await purgeExpiredSnippets(userId, agora);
  const timeZone = await getUserTimeZone(userId);

  const s = await getPrisma().snippet.findFirst({
    where: {
      id,
      userId,
      OR: [{ expiresAt: null }, { expiresAt: { gt: agora } }],
    },
    include: { files: { where: { userId }, orderBy: { position: "asc" } } },
  });
  if (!s) return null;

  return {
    id: s.id,
    description: s.description ? decryptText(s.description, userId) : null,
    createdAt: s.createdAt.toISOString(),
    createdDay: todayISO(timeZone, s.createdAt),
    expiresAt: s.expiresAt?.toISOString() ?? null,
    files: s.files.map((f) => ({
      id: f.id,
      filename: decryptText(f.filename, userId),
      content: decryptText(f.content, userId),
    })),
  };
}

/** Links ativos de um snippet do usuário logado (chave decifrada para remontar a URL). */
export async function getSnippetShares(
  snippetId: string,
): Promise<SnippetShareItem[]> {
  const userId = await getUserIdOrRedirect();
  const agora = new Date();
  const links = await getPrisma().snippetShare.findMany({
    where: {
      userId,
      snippetId,
      OR: [{ expiresAt: null }, { expiresAt: { gt: agora } }],
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      token: true,
      keyEnc: true,
      createdAt: true,
      expiresAt: true,
    },
  });
  return links.map((l) => ({
    id: l.id,
    token: l.token,
    key: decryptText(l.keyEnc, userId),
    createdAt: l.createdAt.toISOString(),
    expiresAt: l.expiresAt?.toISOString() ?? null,
  }));
}
