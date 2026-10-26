import "server-only";
import { createHmac } from "node:crypto";
import {
  signedExpiry,
  signImage,
  verifyImageSignature,
} from "@/lib/signed-url";

/**
 * Segredo das URLs de imagem: IMAGE_URL_SECRET, se existir; senão, derivado
 * da CLERK_SECRET_KEY (não exige variável nova e nunca expõe a chave).
 */
function segredo(): string {
  const base = process.env.IMAGE_URL_SECRET ?? process.env.CLERK_SECRET_KEY;
  if (!base) {
    throw new Error(
      "Defina IMAGE_URL_SECRET ou CLERK_SECRET_KEY para servir as imagens.",
    );
  }
  return createHmac("sha256", base)
    .update("organizer:idea-images")
    .digest("hex");
}

/** URL assinada da imagem (só gerar depois de conferir o dono). */
export function signedIdeaImageUrl(id: string, agora = Date.now()): string {
  const exp = signedExpiry(Math.floor(agora / 1000));
  return `/api/ideas/images/${id}?exp=${exp}&sig=${signImage(id, exp, segredo())}`;
}

export function isValidIdeaImageRequest(
  id: string,
  exp: string | null,
  sig: string | null,
  agora = Date.now(),
): boolean {
  if (!exp || !sig) return false;
  return verifyImageSignature(
    id,
    Number(exp),
    sig,
    segredo(),
    Math.floor(agora / 1000),
  );
}
