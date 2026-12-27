-- Tính lương: the rule, what was typed per person and month, closed months. Only adds. See plans/2026-12-26-payroll.md.
-- CreateTable
CREATE TABLE "core"."pay_rule" (
    "month" DATE NOT NULL,
    "std_days" INTEGER NOT NULL,
    "free_off" DOUBLE PRECISION NOT NULL,
    "factor" DOUBLE PRECISION NOT NULL,
    "late_fine" INTEGER,

    CONSTRAINT "pay_rule_pkey" PRIMARY KEY ("month")
);

-- CreateTable
CREATE TABLE "core"."pay_line" (
    "staff_id" INTEGER NOT NULL,
    "month" DATE NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "std_days" INTEGER,
    "no_extra" BOOLEAN NOT NULL DEFAULT false,
    "base" INTEGER NOT NULL,
    "duty" INTEGER NOT NULL DEFAULT 0,
    "diligence" INTEGER NOT NULL DEFAULT 0,
    "allowance" INTEGER NOT NULL DEFAULT 0,
    "dinner" INTEGER NOT NULL DEFAULT 0,
    "lunch" INTEGER NOT NULL DEFAULT 0,
    "stay" INTEGER NOT NULL DEFAULT 0,
    "manager" INTEGER NOT NULL DEFAULT 0,
    "paid_leave" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "overtime" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bonus" INTEGER NOT NULL DEFAULT 0,
    "insurance" INTEGER NOT NULL DEFAULT 0,
    "advance" INTEGER NOT NULL DEFAULT 0,
    "transfer" INTEGER NOT NULL DEFAULT 0,
    "off" DOUBLE PRECISION,
    "late" INTEGER,
    "work" DOUBLE PRECISION,
    "note" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "pay_line_pkey" PRIMARY KEY ("staff_id","month")
);

-- CreateTable
CREATE TABLE "core"."pay_month" (
    "month" DATE NOT NULL,
    "closed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_by" TEXT NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "pay_month_pkey" PRIMARY KEY ("month")
);

-- CreateIndex
CREATE INDEX "pay_line_month_idx" ON "core"."pay_line"("month");

-- AddForeignKey
ALTER TABLE "core"."pay_line" ADD CONSTRAINT "pay_line_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "core"."staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

