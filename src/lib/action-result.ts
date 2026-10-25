import type { z } from "zod";

/** Retorno padrão das server actions: erro esperado não é exceção. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function ok(): ActionResult<undefined>;
export function ok<T>(data: T): ActionResult<T>;
export function ok<T>(data?: T): ActionResult<T | undefined> {
  return { ok: true, data };
}

export function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Primeira mensagem de validação do Zod (já em pt-BR nos schemas). */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Dados inválidos.";
}

export const GENERIC_ERROR = "Não foi possível salvar agora. Tente novamente.";
