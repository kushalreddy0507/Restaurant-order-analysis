CREATE TABLE "RecipeSuggestion" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "customerName" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "recipeName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipeSuggestion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RecipeSuggestion_createdAt_idx" ON "RecipeSuggestion"("createdAt");
CREATE INDEX "RecipeSuggestion_userId_createdAt_idx" ON "RecipeSuggestion"("userId", "createdAt");

ALTER TABLE "RecipeSuggestion"
ADD CONSTRAINT "RecipeSuggestion_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
