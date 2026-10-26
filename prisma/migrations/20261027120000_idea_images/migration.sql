-- CreateTable
CREATE TABLE "IdeaImage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ideaId" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IdeaImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IdeaImage_userId_idx" ON "IdeaImage"("userId");

-- CreateIndex
CREATE INDEX "IdeaImage_ideaId_position_idx" ON "IdeaImage"("ideaId", "position");

-- AddForeignKey
ALTER TABLE "IdeaImage" ADD CONSTRAINT "IdeaImage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IdeaImage" ADD CONSTRAINT "IdeaImage_ideaId_fkey" FOREIGN KEY ("ideaId") REFERENCES "Idea"("id") ON DELETE CASCADE ON UPDATE CASCADE;
