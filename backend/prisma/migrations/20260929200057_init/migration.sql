-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "IdeaStatus" AS ENUM ('SUBMITTED', 'APPROVED_FOR_EVALUATION', 'IMPLEMENTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ScoreEventType" AS ENUM ('IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED', 'MANUAL_ADJUSTMENT', 'REVERSAL');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('SCORE_ADJUSTMENT', 'SCORE_REVERSAL', 'SCORING_RULE_UPDATE', 'IDEA_STATUS_CHANGE');

-- CreateEnum
CREATE TYPE "AuditTargetType" AS ENUM ('USER', 'IDEA', 'SCORE_EVENT', 'SCORING_RULE');

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ideas" (
    "id" SERIAL NOT NULL,
    "author_id" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "IdeaStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submitted_at" TIMESTAMPTZ(3) NOT NULL,
    "approved_at" TIMESTAMPTZ(3),
    "implemented_at" TIMESTAMPTZ(3),
    "rejected_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ideas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scoring_rules" (
    "id" SERIAL NOT NULL,
    "event_type" "ScoreEventType" NOT NULL,
    "points" INTEGER NOT NULL,
    "description" TEXT,
    "updated_by_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "scoring_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "score_events" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "idea_id" INTEGER,
    "event_type" "ScoreEventType" NOT NULL,
    "points" INTEGER NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "justification" TEXT,
    "created_by_id" INTEGER,
    "reversed_event_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "score_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_monthly_scores" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "total_points" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_monthly_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "actor_id" INTEGER NOT NULL,
    "action" "AuditAction" NOT NULL,
    "target_type" "AuditTargetType" NOT NULL,
    "target_id" INTEGER NOT NULL,
    "justification" TEXT NOT NULL,
    "payload" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "ideas_author_id_submitted_at_idx" ON "ideas"("author_id", "submitted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "scoring_rules_event_type_key" ON "scoring_rules"("event_type");

-- CreateIndex
CREATE UNIQUE INDEX "score_events_reversed_event_id_key" ON "score_events"("reversed_event_id");

-- CreateIndex
CREATE INDEX "score_events_user_id_occurred_at_idx" ON "score_events"("user_id", "occurred_at");

-- CreateIndex
CREATE INDEX "score_events_occurred_at_idx" ON "score_events"("occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "score_events_idea_id_event_type_auto_key" ON "score_events"("idea_id", "event_type") WHERE (event_type IN ('IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED'));

-- CreateIndex
CREATE INDEX "user_monthly_scores_year_month_total_points_idx" ON "user_monthly_scores"("year", "month", "total_points" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "user_monthly_scores_user_id_year_month_key" ON "user_monthly_scores"("user_id", "year", "month");

-- CreateIndex
CREATE INDEX "audit_logs_target_type_target_id_created_at_idx" ON "audit_logs"("target_type", "target_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);

-- AddForeignKey
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scoring_rules" ADD CONSTRAINT "scoring_rules_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_idea_id_fkey" FOREIGN KEY ("idea_id") REFERENCES "ideas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_reversed_event_id_fkey" FOREIGN KEY ("reversed_event_id") REFERENCES "score_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_monthly_scores" ADD CONSTRAINT "user_monthly_scores_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =============================================================================
-- SQL manual (não expressável no schema.prisma). O Prisma não introspecta
-- CHECKs nem triggers, portanto isto não gera drift em migrations futuras.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- CHECK constraints
-- ---------------------------------------------------------------------------

-- Ideias: datas coerentes com o status.
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_status_dates_chk" CHECK (
  CASE "status"
    WHEN 'SUBMITTED' THEN "approved_at" IS NULL AND "implemented_at" IS NULL AND "rejected_at" IS NULL
    WHEN 'APPROVED_FOR_EVALUATION' THEN "approved_at" IS NOT NULL AND "implemented_at" IS NULL AND "rejected_at" IS NULL
    WHEN 'IMPLEMENTED' THEN "approved_at" IS NOT NULL AND "implemented_at" IS NOT NULL AND "rejected_at" IS NULL
    WHEN 'REJECTED' THEN "implemented_at" IS NULL AND "rejected_at" IS NOT NULL
  END
);
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_dates_order_chk" CHECK (
  ("approved_at" IS NULL OR "approved_at" >= "submitted_at")
  AND ("implemented_at" IS NULL OR "implemented_at" >= "approved_at")
  AND ("rejected_at" IS NULL OR "rejected_at" >= "submitted_at")
);

-- Regras de pontuação: somente tipos automáticos, peso não negativo.
ALTER TABLE "scoring_rules" ADD CONSTRAINT "scoring_rules_event_type_chk"
  CHECK ("event_type" IN ('IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED'));
ALTER TABLE "scoring_rules" ADD CONSTRAINT "scoring_rules_points_chk" CHECK ("points" >= 0);

-- Ledger: forma de cada tipo de evento.
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_automatic_chk" CHECK (
  "event_type" NOT IN ('IDEA_SUBMITTED', 'IDEA_APPROVED', 'IDEA_IMPLEMENTED')
  OR ("idea_id" IS NOT NULL AND "points" >= 0)
);
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_manual_chk" CHECK (
  "event_type" NOT IN ('MANUAL_ADJUSTMENT', 'REVERSAL')
  OR ("created_by_id" IS NOT NULL AND "justification" IS NOT NULL AND char_length(btrim("justification")) >= 10)
);
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_adjustment_nonzero_chk" CHECK (
  "event_type" <> 'MANUAL_ADJUSTMENT' OR "points" <> 0
);
ALTER TABLE "score_events" ADD CONSTRAINT "score_events_reversal_ref_chk" CHECK (
  ("event_type" = 'REVERSAL') = ("reversed_event_id" IS NOT NULL)
);

-- Agregado mensal: mês válido.
ALTER TABLE "user_monthly_scores" ADD CONSTRAINT "user_monthly_scores_month_chk" CHECK ("month" BETWEEN 1 AND 12);

-- Auditoria: justificativa obrigatória com no mínimo 10 caracteres.
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_justification_chk" CHECK (char_length(btrim("justification")) >= 10);

-- ---------------------------------------------------------------------------
-- Imutabilidade: score_events (ledger) e audit_logs.
-- Triggers FOR EACH ROW não disparam em TRUNCATE; TRUNCATE continua
-- permitido de propósito para limpar o banco no seed e nos testes de
-- integração. Em produção, revogar TRUNCATE do papel da aplicação.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "reject_mutation"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only: % is not allowed (use MANUAL_ADJUSTMENT or REVERSAL events)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER "score_events_immutable"
  BEFORE UPDATE OR DELETE ON "score_events"
  FOR EACH ROW EXECUTE FUNCTION "reject_mutation"();

CREATE TRIGGER "audit_logs_immutable"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "reject_mutation"();

-- ---------------------------------------------------------------------------
-- Validação de estorno (REVERSAL):
-- - o evento estornado existe, pertence ao mesmo usuário e não é um REVERSAL
--   (estorno de estorno não é permitido; para "desfazer" use MANUAL_ADJUSTMENT);
-- - points = -points do evento original (estorno total).
-- Estorno duplo é impedido pelo UNIQUE em reversed_event_id
-- (score_events_reversed_event_id_key), que também resolve corrida entre
-- duas transações concorrentes.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "validate_score_event_reversal"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  original "score_events"%ROWTYPE;
BEGIN
  IF NEW."event_type" <> 'REVERSAL' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO original FROM "score_events" WHERE "id" = NEW."reversed_event_id";

  IF NOT FOUND THEN
    RAISE EXCEPTION 'reversed event % does not exist', NEW."reversed_event_id"
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF original."event_type" = 'REVERSAL' THEN
    RAISE EXCEPTION 'cannot reverse a REVERSAL event (%)', original."id"
      USING ERRCODE = 'check_violation';
  END IF;
  IF original."user_id" <> NEW."user_id" THEN
    RAISE EXCEPTION 'reversal user (%) differs from reversed event user (%)', NEW."user_id", original."user_id"
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."points" <> -original."points" THEN
    RAISE EXCEPTION 'reversal points (%) must be the negation of reversed event points (%)', NEW."points", original."points"
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."occurred_at" < original."occurred_at" THEN
    RAISE EXCEPTION 'reversal cannot occur before the reversed event'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "score_events_validate_reversal"
  BEFORE INSERT ON "score_events"
  FOR EACH ROW EXECUTE FUNCTION "validate_score_event_reversal"();
