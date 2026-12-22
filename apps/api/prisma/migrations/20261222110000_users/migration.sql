-- Người dùng: log in, two roles. Only adds. See plans/2026-12-22-users-login.md.
-- CreateEnum
CREATE TYPE "core"."UserRole" AS ENUM ('owner', 'manager');

-- AlterTable
ALTER TABLE "raw"."upload_file" ADD COLUMN     "branch_id" INTEGER,
ADD COLUMN     "uploaded_by" INTEGER;

-- CreateTable
CREATE TABLE "core"."app_user" (
    "id" SERIAL NOT NULL,
    "login" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "core"."UserRole" NOT NULL,
    "branch_id" INTEGER,
    "password_hash" TEXT NOT NULL,
    "locked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."session" (
    "token_hash" TEXT NOT NULL,
    "user_id" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "session_pkey" PRIMARY KEY ("token_hash")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_user_login_key" ON "core"."app_user"("login");

-- CreateIndex
CREATE INDEX "session_user_id_idx" ON "core"."session"("user_id");

-- CreateIndex
CREATE INDEX "upload_file_branch_id_idx" ON "raw"."upload_file"("branch_id");

-- AddForeignKey
ALTER TABLE "raw"."upload_file" ADD CONSTRAINT "upload_file_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "core"."app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "raw"."upload_file" ADD CONSTRAINT "upload_file_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."app_user" ADD CONSTRAINT "app_user_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "core"."app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

