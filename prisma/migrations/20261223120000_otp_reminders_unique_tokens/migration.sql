-- Renumber any duplicate tokens first, or the unique index can't be created
WITH ranked AS (
  SELECT id, "userId", "date",
         row_number() OVER (PARTITION BY "userId", "date", "tokenNumber" ORDER BY "createdAt", id) AS copy,
         max(substring("tokenNumber" from 3)::int) OVER (PARTITION BY "userId", "date") AS highest
  FROM "tokens"
), extra AS (
  SELECT id, highest + row_number() OVER (PARTITION BY "userId", "date" ORDER BY id) AS n
  FROM ranked WHERE copy > 1
)
UPDATE "tokens" t SET "tokenNumber" = 'T-' || lpad(extra.n::text, greatest(3, length(extra.n::text)), '0')
FROM extra WHERE t.id = extra.id;

CREATE UNIQUE INDEX "tokens_userId_date_tokenNumber_key" ON "tokens"("userId", "date", "tokenNumber");

ALTER TABLE "appointments" ADD COLUMN "reminderSentAt" TIMESTAMP(3);

CREATE TABLE "phone_otps" (
    "phone" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "phone_otps_pkey" PRIMARY KEY ("phone")
);
