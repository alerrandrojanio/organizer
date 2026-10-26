import { auth } from "@clerk/nextjs/server";
import { getPrisma } from "@/lib/prisma";

/**
 * Backup: baixa todos os dados da conta logada em JSON (eventos, quadro com
 * tarefas e checklists, ideias com as imagens em base64). Só lê; nada sai da conta de outro usuário.
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return Response.json({ error: "Entre para exportar." }, { status: 401 });
  }

  const prisma = getPrisma();
  const [usuario, eventos, colunas, ideias] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { createdAt: true, timeZone: true },
    }),
    prisma.event.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.column.findMany({
      where: { userId },
      orderBy: { position: "asc" },
      include: {
        tasks: {
          where: { userId },
          orderBy: { position: "asc" },
          include: {
            subtasks: { where: { userId }, orderBy: { position: "asc" } },
          },
        },
      },
    }),
    prisma.idea.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      include: {
        images: { where: { userId }, orderBy: { position: "asc" } },
      },
    }),
  ]);

  const exportadoEm = new Date();
  const corpo = {
    app: "organizer",
    version: 1,
    exportedAt: exportadoEm.toISOString(),
    account: usuario,
    events: eventos,
    board: colunas,
    // Imagens em base64 para o backup ficar completo num arquivo só.
    ideas: ideias.map(({ images, ...ideia }) => ({
      ...ideia,
      images: images.map(({ data, ...img }) => ({
        ...img,
        base64: Buffer.from(data).toString("base64"),
      })),
    })),
  };
  const dia = exportadoEm.toISOString().slice(0, 10);

  return new Response(JSON.stringify(corpo, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="organizer-backup-${dia}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
