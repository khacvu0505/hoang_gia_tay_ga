-- Two roles only: chủ công ty and kế toán. See plans/2026-12-24-two-roles-accountant.md.
-- Old store managers saw one store. They must not wake up with the revenue of all 22: logged out and locked.
DELETE FROM "core"."session" WHERE "user_id" IN (SELECT "id" FROM "core"."app_user" WHERE "role" = 'manager');
UPDATE "core"."app_user" SET "locked_at" = COALESCE("locked_at", now()) WHERE "role" = 'manager';

-- AlterEnum
ALTER TYPE "core"."UserRole" RENAME VALUE 'manager' TO 'accountant';
