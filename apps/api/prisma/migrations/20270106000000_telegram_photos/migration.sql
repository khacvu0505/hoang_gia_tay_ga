-- Photos sent to the Telegram groups of the branches. Only adds. See plans/2026-12-29-photos-by-telegram.md.
-- CreateTable
CREATE TABLE "raw"."telegram_photo" (
    "id" SERIAL NOT NULL,
    "group_id" INTEGER NOT NULL,
    "chat_id" TEXT NOT NULL,
    "message_id" INTEGER NOT NULL,
    "file_id" TEXT NOT NULL,
    "sent_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "retry_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error" TEXT,
    "done_at" TIMESTAMPTZ,
    "answered_at" TIMESTAMPTZ,
    "photo_id" INTEGER,

    CONSTRAINT "telegram_photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."telegram_group" (
    "id" SERIAL NOT NULL,
    "chat_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "branch_id" INTEGER,
    "found_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "telegram_group_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "telegram_photo_done_at_retry_at_idx" ON "raw"."telegram_photo"("done_at", "retry_at");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_photo_chat_id_message_id_key" ON "raw"."telegram_photo"("chat_id", "message_id");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_group_chat_id_key" ON "core"."telegram_group"("chat_id");

-- CreateIndex
CREATE UNIQUE INDEX "telegram_group_branch_id_key" ON "core"."telegram_group"("branch_id");

-- AddForeignKey
ALTER TABLE "raw"."telegram_photo" ADD CONSTRAINT "telegram_photo_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "core"."telegram_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw"."telegram_photo" ADD CONSTRAINT "telegram_photo_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "raw"."photo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."telegram_group" ADD CONSTRAINT "telegram_group_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

