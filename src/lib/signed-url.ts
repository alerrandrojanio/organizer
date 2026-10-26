import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * URLs assinadas para as imagens das ideias. O `<img>` não pode depender da
 * sessão do Clerk: o token dela dura ~1 minuto e, se expirar na hora do
 * pedido, o middleware responde com a página de login e a imagem some. A
 * página (já autenticada) assina a URL; a rota confere só a assinatura.
 */

/** Validade mínima de uma URL assinada. */
export const SIGNED_URL_DAYS = 7;
const DIA = 86_400;

/**
 * Expiração em "degraus" de um dia: durante o mesmo dia a URL não muda, então
 * o navegador reaproveita a imagem do cache em vez de baixar de novo.
 */
export function signedExpiry(agoraSeg: number, dias = SIGNED_URL_DAYS): number {
  return (Math.floor(agoraSeg / DIA) + dias + 1) * DIA;
}

export function signImage(id: string, exp: number, segredo: string): string {
  return createHmac("sha256", segredo)
    .update(`idea-image:${id}:${exp}`)
    .digest("base64url");
}

/** Assinatura confere e ainda não expirou? (comparação em tempo constante) */
export function verifyImageSignature(
  id: string,
  exp: number,
  assinatura: string,
  segredo: string,
  agoraSeg: number,
): boolean {
  if (!Number.isInteger(exp) || exp < agoraSeg) return false;
  const esperada = Buffer.from(signImage(id, exp, segredo));
  const recebida = Buffer.from(assinatura);
  return (
    esperada.length === recebida.length && timingSafeEqual(esperada, recebida)
  );
}
