import "server-only";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { APP_TIME_ZONE, todayISO } from "./dates";
import { getPrisma } from "./prisma";
import { ROUTES } from "./routes";

/**
 * Camada de acesso à sessão. O userId do Clerk é a chave de isolamento: ele é
 * o `id` da tabela User e o `userId` de todas as outras tabelas.
 */

/** Para páginas: sem sessão, manda para o login. */
export async function getUserIdOrRedirect(): Promise<string> {
  // Os dados de cada usuário só existem na requisição. Sem isso, o Next trata
  // o `auth()` do Clerk como pré-renderizável e acusa o `new Date()` que vem
  // depois (ex.: "hoje" nas Ideias, `boardSeededAt` no Trabalho).
  await connection();
  const { userId } = await auth();
  if (!userId) redirect(ROUTES.signIn);
  return userId;
}

/** Para server actions: sem sessão é erro (a action nunca roda anônima). */
export async function getUserIdOrThrow(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new Error("Sessão expirada. Entre novamente.");
  return userId;
}

/**
 * Garante a linha do usuário antes de criar registros que apontam para ela.
 * O Clerk é a fonte da verdade da conta; aqui só existe o id.
 *
 * `skipDuplicates` vira `INSERT ... ON CONFLICT DO NOTHING`: atômico mesmo
 * com várias renderizações/ações simultâneas (um `upsert` do Prisma pode
 * tentar inserir duas vezes e falhar na chave primária).
 */
export async function ensureUser(userId: string): Promise<void> {
  await getPrisma().user.createMany({
    data: [{ id: userId }],
    skipDuplicates: true,
  });
}

/** Fuso da conta (salvo pelo navegador); antes do primeiro acesso, o padrão. */
export async function getUserTimeZone(userId: string): Promise<string> {
  const usuario = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { timeZone: true },
  });
  return usuario?.timeZone ?? APP_TIME_ZONE;
}

/** "Hoje" no fuso da conta, "yyyy-MM-dd". */
export async function getUserToday(userId: string): Promise<string> {
  return todayISO(await getUserTimeZone(userId));
}
