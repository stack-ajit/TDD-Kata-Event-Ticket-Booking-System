-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('user', 'admin');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" VARCHAR(100) NOT NULL,
    "role" "user_role" NOT NULL DEFAULT 'user',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- Hand-written: Prisma cannot model CHECK constraints.
-- Emails are normalised before saving, so "Asha@Example.com" and "asha@example.com"
-- can never both exist; the CHECK proves no code path skips the normalisation.
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_normalised_check" CHECK ("email" = lower(btrim("email")));
