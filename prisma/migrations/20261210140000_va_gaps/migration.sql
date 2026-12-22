CREATE TABLE IF NOT EXISTS "VaGapSet" (
    "id" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "checkMode" TEXT NOT NULL,
    "coverage" INTEGER NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'de',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VaGapSet_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "VaGapSet_createdAt_idx" ON "VaGapSet"("createdAt");

CREATE TABLE IF NOT EXISTS "VaGapItem" (
    "id" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "question" TEXT NOT NULL,
    "searchIntent" TEXT,
    "status" TEXT NOT NULL,
    "evidence" TEXT,
    "url" TEXT,
    "answer" TEXT,
    "answerError" TEXT,
    CONSTRAINT "VaGapItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "VaGapItem_setId_position_idx" ON "VaGapItem"("setId", "position");

DO $$ BEGIN
    ALTER TABLE "VaGapItem" ADD CONSTRAINT "VaGapItem_setId_fkey"
        FOREIGN KEY ("setId") REFERENCES "VaGapSet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
