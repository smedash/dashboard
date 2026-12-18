ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "area" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "businessContactEmail" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewDecision" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewRecommendation" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewRationale" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewRedirect" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewTodo" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewComment" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewSource" TEXT;
ALTER TABLE "UrlInventory" ADD COLUMN IF NOT EXISTS "reviewUpdatedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "UrlInventory_reviewDecision_idx" ON "UrlInventory"("reviewDecision");
CREATE INDEX IF NOT EXISTS "UrlInventory_area_idx" ON "UrlInventory"("area");
