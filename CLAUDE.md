# innovation-ranking

Plataforma de gamificação: ranking de colaboradores por contribuições de inovação.
Requisitos completos em `docs/REQUIREMENTS.md`. Leia antes de qualquer tarefa.

## Stack
- **Banco:** PostgreSQL 16 + Prisma **7** (fixado; não atualizar para o 8).
  Client gerado em `backend/src/generated/prisma` com `moduleFormat = "cjs"` e
  driver adapter `@prisma/adapter-pg`. Não editar arquivos gerados.
- **Backend:** NestJS + TypeScript strict (`/backend`)
- **Frontend:** React + Vite + TypeScript + Tailwind + TanStack Query (`/frontend`)
- **Tailwind v4:** não existe tailwind.config. Os tokens semânticos (primary,
  primary-dark, surface, ink, ink-muted, gold, silver, bronze) ficam no bloco
  `@theme` de `frontend/src/index.css`. Nunca use cores soltas, só tokens.
- **Infra:** Docker Compose com serviços `db`, `backend`, `frontend` (nginx)
- **Testes:**
  - Backend: Jest (unitários) + Supertest (E2E)
  - Frontend: Vitest + Testing Library + MSW (mock da API)

## Arquitetura (regras obrigatórias)
- Cada módulo do backend segue Controller → Service (caso de uso) → Repository.
- `ScoringService` é domínio puro: sem dependência de HTTP ou Prisma.
- Pontuação é um **ledger imutável** (`score_events`). Nunca faça UPDATE ou DELETE
  de eventos. Ajuste = novo evento `MANUAL_ADJUSTMENT`; estorno = evento `REVERSAL`.
- `score_events.points` guarda o snapshot do peso no momento do evento.
- Todo evento atualiza `user_monthly_scores` **na mesma transação**.
- Eventos automáticos são idempotentes: único `(idea_id, event_type)`.
- Toda ação de admin exige `justification` (mínimo 10 caracteres) e gera auditoria.
- Provider de IA é injetável (`AiProvider`), com fallback heurístico. A app
  funciona sem `AI_API_KEY`. Nunca enviar e-mail ou dados pessoais ao LLM.

## Testes (regras obrigatórias)
- **Nenhuma feature é considerada concluída sem testes unitários.** Código e
  testes são entregues juntos, na mesma tarefa.
- **Pirâmide de testes:** maioria unitários, alguns de integração/E2E nos fluxos
  críticos.
- **O que é unitário aqui:**
  - Backend: services e casos de uso com repositories mockados; ScoringService,
    guards, pipes, validação de DTOs, providers de IA e utilitários, isolados.
  - Frontend: componentes com props controladas, hooks com MSW, utilitários de
    formatação e de período.
- **Testes unitários não acessam banco, rede nem API de IA real.**
- **Cobertura mínima, bloqueando o build se não atingida:**
  - Backend: 80% em `src/**/*.service.ts` e no módulo `scoring`; 70% global.
  - Frontend: 70% global; 80% em `components/ranking` e `hooks`.
- **Arquivos fora da cobertura:** `main.ts`, módulos Nest (`*.module.ts`), DTOs
  sem lógica, `prisma/seed.ts` e arquivos de configuração.
- **Nomes:**
  - arquivos `*.spec.ts` ao lado do código (backend) e `*.test.tsx` ao lado do
    componente (frontend);
  - E2E em `backend/test/`;
  - descrições em português no padrão "deve <comportamento> quando <condição>".
- **Estrutura:** Arrange / Act / Assert; um comportamento por teste; nada de
  snapshot como único assert.
- **Obrigatório cobrir:**
  - caminho feliz;
  - erros e validações;
  - casos de borda (período vazio, empate no ranking, estorno duplo, peso alterado
    após evento, justificativa curta, IA indisponível).
- **Scripts:** `npm test`, `npm run test:cov` e `npm run test:e2e` (backend).

## Convenções
- Código e nomes em inglês; textos da interface em português (pt-BR).
- Commits no padrão Conventional Commits. Testes vão no mesmo commit da feature.
- Não adicionar dependências sem justificar no resumo da tarefa.
- Antes de declarar uma tarefa concluída, rodar lint, testes e cobertura.
- Desenvolvimento local: banco via `docker compose up -d db`, backend com
  `npm run start:dev` (porta 3000), frontend com `npm run dev` (porta 5173,
  proxy /api). Ambiente completo: `docker compose up --build` (app em :8080).

## Design (frontend)
- Cores principais: azul (primária, `blue-600` / `blue-900`), branco (fundo),
  preto / `neutral-900` (texto).
- Ouro, prata e bronze apenas nas medalhas do Top 3.
- Usar tokens semânticos no tailwind.config: primary, surface, ink, gold, silver, bronze.
- Mobile first; testar em 375px.

## Agentes
- `db-architect`: schema, migrations, seed.
- `backend-dev`: código do backend + testes unitários do que escreve.
- `frontend-dev`: código do frontend + testes unitários do que escreve.
- `test-engineer`: amplia cobertura, casos de borda e E2E. Não altera código de
  produção; se achar bug, reporta.
- `reviewer`: somente leitura; audita contra este arquivo e os requisitos.

## Registro de uso de IA
Ao concluir cada fase, adicione uma entrada em `docs/AI_USAGE.md` com:
- o que foi pedido;
- o que foi gerado;
- o que precisou de correção humana;
- a cobertura de testes atingida.