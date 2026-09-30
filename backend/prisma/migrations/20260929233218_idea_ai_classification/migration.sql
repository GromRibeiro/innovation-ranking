-- =============================================================================
-- Classificação de ideias por IA (categoria + resumo de uma linha).
-- A ideia é criada primeiro (ai_status = PENDING) e a classificação chega de
-- forma assíncrona; uma falha deixa a ideia em FAILED sem afetar a criação.
-- Linhas existentes ficam em PENDING com os quatro campos nulos (estado válido
-- pelo CHECK abaixo) e podem ser classificadas pelo reprocessamento.
-- =============================================================================

-- CreateEnum
CREATE TYPE "IdeaCategory" AS ENUM ('PROCESS', 'PRODUCT', 'COST', 'SUSTAINABILITY', 'OTHER');

-- CreateEnum
CREATE TYPE "IdeaAiStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "ideas" ADD COLUMN     "ai_processed_at" TIMESTAMPTZ(3),
ADD COLUMN     "ai_provider" TEXT,
ADD COLUMN     "ai_status" "IdeaAiStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "category" "IdeaCategory",
ADD COLUMN     "summary" TEXT;

-- CreateIndex
CREATE INDEX "ideas_ai_status_pending_created_at_idx" ON "ideas"("created_at") WHERE (ai_status = 'PENDING'::"IdeaAiStatus");

-- =============================================================================
-- CHECK constraints (o Prisma não as representa no schema; não geram drift)
-- =============================================================================

-- Coerência entre ai_status e os campos da classificação:
--   PENDING   -> category, summary, ai_provider, ai_processed_at todos NULL;
--   COMPLETED -> os quatro NOT NULL;
--   FAILED    -> category e summary NULL, ai_processed_at NOT NULL (momento da
--                última tentativa); ai_provider livre (último provider tentado).
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_ai_state_chk" CHECK (
  ("ai_status" = 'PENDING'
     AND "category" IS NULL AND "summary" IS NULL
     AND "ai_provider" IS NULL AND "ai_processed_at" IS NULL)
  OR ("ai_status" = 'COMPLETED'
     AND "category" IS NOT NULL AND "summary" IS NOT NULL
     AND "ai_provider" IS NOT NULL AND "ai_processed_at" IS NOT NULL)
  OR ("ai_status" = 'FAILED'
     AND "category" IS NULL AND "summary" IS NULL
     AND "ai_processed_at" IS NOT NULL)
);

-- Resumo de UMA linha: não vazio, até 280 caracteres, sem quebras de linha.
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_summary_chk" CHECK (
  "summary" IS NULL OR (
    char_length(btrim("summary")) >= 1
    AND char_length("summary") <= 280
    AND "summary" !~ '[\r\n]'
  )
);

-- Identificador do provider: minúsculas, dígitos, '_' ou '-', até 32 chars
-- (ex.: 'claude', 'heuristic').
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_ai_provider_chk" CHECK (
  "ai_provider" IS NULL OR "ai_provider" ~ '^[a-z][a-z0-9_-]{0,31}$'
);

