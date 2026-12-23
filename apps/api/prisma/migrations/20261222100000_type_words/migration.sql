-- Cần xử lý, one question per problem. See plans/2026-12-22-simple-flow.md, part B.
-- CreateTable
CREATE TABLE "core"."type_word" (
    "word" TEXT NOT NULL,
    "type" "core"."PunchType" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "type_word_pkey" PRIMARY KEY ("word")
);

-- A punch we already have needs no one's time: new uploads set it aside by themselves, so do the same for the old rows.
UPDATE "core"."ingest_error" SET "status" = 'ignored' WHERE "reason" = 'duplicate' AND "status" = 'open';
