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
import { timeZoneSchema } from "@/lib/schemas";

/**
 * Guarda o fuso do navegador: define o que é "hoje" para a conta (agenda,
 * prazos, revisão). Chamado pelo app quando o fuso muda.
 */
export async function setTimeZone(input: {
  timeZone: string;
}): Promise<ActionResult> {
  const userId = await getUserIdOrThrow();
  const parsed = timeZoneSchema.safeParse(input);
  if (!parsed.success) return fail(firstIssue(parsed.error));

  try {
    await ensureUser(userId);
    await getPrisma().user.updateMany({
      where: { id: userId },
      data: { timeZone: parsed.data.timeZone },
    });
    revalidatePath("/", "layout");
    return ok();
  } catch (error) {
    console.error("[settings] time zone falhou:", error);
    return fail(GENERIC_ERROR);
  }
}
