-- CreateTable
CREATE TABLE "SnippetShare" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "snippetId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "blob" BYTEA NOT NULL,
    "keyEnc" BYTEA NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SnippetShare_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SnippetShare_token_key" ON "SnippetShare"("token");

-- CreateIndex
CREATE INDEX "SnippetShare_userId_idx" ON "SnippetShare"("userId");

-- CreateIndex
CREATE INDEX "SnippetShare_snippetId_idx" ON "SnippetShare"("snippetId");

-- CreateIndex
CREATE INDEX "SnippetShare_expiresAt_idx" ON "SnippetShare"("expiresAt");

-- AddForeignKey
ALTER TABLE "SnippetShare" ADD CONSTRAINT "SnippetShare_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SnippetShare" ADD CONSTRAINT "SnippetShare_snippetId_fkey" FOREIGN KEY ("snippetId") REFERENCES "Snippet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

