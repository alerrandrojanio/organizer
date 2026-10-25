-- CreateEnum
CREATE TYPE "Recurrence" AS ENUM ('DAILY', 'WEEKDAYS', 'WEEKLY', 'MONTHLY');

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "excludedDates" TIMESTAMP(3)[] DEFAULT ARRAY[]::TIMESTAMP(3)[],
ADD COLUMN     "recurrence" "Recurrence",
ADD COLUMN     "recurrenceUntil" TIMESTAMP(3),
ADD COLUMN     "taskId" TEXT;

-- AlterTable
ALTER TABLE "Idea" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "pinnedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "labels" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "timeZone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo';

-- CreateIndex
CREATE INDEX "Event_userId_recurrence_idx" ON "Event"("userId", "recurrence");

-- CreateIndex
CREATE INDEX "Event_taskId_idx" ON "Event"("taskId");

-- CreateIndex
CREATE INDEX "Task_userId_dueDate_idx" ON "Task"("userId", "dueDate");

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: tarefas que já estão na última coluna (a de "concluído") de cada
-- conta passam a ter data de conclusão = última alteração.
UPDATE "Task" AS t
SET "completedAt" = t."updatedAt"
FROM (
  SELECT DISTINCT ON ("userId") "id"
  FROM "Column"
  ORDER BY "userId", "position" DESC
) AS ultima
WHERE t."columnId" = ultima."id" AND t."completedAt" IS NULL;
