-- Trợ lý AI: what each question used, for the monthly limit. One new table, nothing else changes. See plans/2026-12-23-ai-assistant.md.
-- CreateTable
CREATE TABLE "raw"."assistant_use" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "tokens_in" INTEGER NOT NULL,
    "tokens_out" INTEGER NOT NULL,
    "asked_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assistant_use_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "assistant_use_asked_at_idx" ON "raw"."assistant_use"("asked_at");
