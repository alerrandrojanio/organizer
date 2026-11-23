import "server-only";
import { connection } from "next/server";
import { getPrisma } from "@/lib/prisma";
import { SHARE_TOKEN_PATTERN } from "@/lib/snippets";

export type PublicShare = {
  /** Texto cifrado (iv + cifra + tag) em base64url: ilegível sem a chave do link. */
  blob: string;
  createdAt: string;
  expiresAt: string | null;
};

/**
 * Link compartilhado, sem login: a única consulta do app que não filtra por
 * usuário, porque o acesso é pelo token secreto (128 bits aleatórios). O que
 * volta é só o blob cifrado; a chave está no fragmento da URL e nunca chega
 * ao servidor.
 */
export async function getPublicShare(
  token: string,
): Promise<PublicShare | null> {
  if (!SHARE_TOKEN_PATTERN.test(token)) return null;
  // A validade depende do relógio: só existe na requisição.
  await connection();
  const agora = new Date();

  const link = await getPrisma().snippetShare.findFirst({
    where: { token, OR: [{ expiresAt: null }, { expiresAt: { gt: agora } }] },
    select: { blob: true, createdAt: true, expiresAt: true },
  });
  if (!link) return null;

  return {
    blob: Buffer.from(link.blob).toString("base64url"),
    createdAt: link.createdAt.toISOString(),
    expiresAt: link.expiresAt?.toISOString() ?? null,
  };
}
