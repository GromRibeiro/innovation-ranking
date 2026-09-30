# innovation-ranking

Plataforma de gamificação: ranking de colaboradores por contribuições de inovação.
Requisitos completos em `docs/REQUIREMENTS.md`. Leia antes de qualquer tarefa.

## Stack
- **Banco:** PostgreSQL 16 + Prisma **7** (fixado; não atualizar para o 8).
  Client gerado em `backend/src/generated/prisma` com `moduleFormat = "cjs"` e
  driver adapter `@prisma/adapter-pg`. Não editar arquivos gerados.
- **Backend:** NestJS + TypeScript strict (`/backend`)
  - Validação: `class-validator` + `class-transformer` (ValidationPipe global).
  - Auth mock: `@nestjs/jwt` (HS256) + `JwtAuthGuard`/`RolesGuard`; sem passport.
  - IA: `@anthropic-ai/sdk` no `ClaudeProvider` (modelo via `AI_MODEL`, padrão
    `claude-opus-5-5`), com fallback para o `HeuristicProvider`.
  - Logs: `ConsoleLogger` do Nest em JSON, só com ids (sem lib de log).
- **Frontend:** React 19 + Vite + TypeScript + Tailwind v4 + TanStack Query +
  React Router (`/frontend`)
  - **Headless UI** (`@headlessui/react`): Tabs, Dialog, Menu e Transition.
    `<select>` nativo é mantido onde o mobile se sai melhor (mês/ano, filtros).
  - **Ícones:** `@mui/icons-material`, estilo **Rounded**, importados um a um
    (`@mui/icons-material/XxxRounded`) e sempre via o wrapper `components/ui/Icon`.
    Os peers `@mui/material` e `@emotion/*` existem só por causa dos ícones: não
    usar componentes MUI, `ThemeProvider` nem `sx`.
  - **Gráficos:** shadcn/ui `chart` (Recharts) em `src/components/ui/chart.tsx`,
    com `cn` (clsx + tailwind-merge) em `src/lib/utils.ts` e alias `@/`. Não rode
    `shadcn init`: ele sobrescreve o `index.css`. Ao adicionar componentes, revise
    o diff e troque classes do tema shadcn pelos nossos tokens. Componentes pesados
    (ex.: `InsightsChart`) são carregados com `React.lazy`.
- **Tailwind v4:** não existe tailwind.config. Os tokens semânticos ficam no bloco
  `@theme` de `frontend/src/index.css`: primary, primary-dark, primary-soft,
  surface, surface-muted, ink, ink-muted, line, danger(-soft), success(-soft),
  warning(-soft), chart-1..5, gold, silver, bronze. Nunca use cores soltas, só tokens.
- **Infra:** Docker Compose (`docker-compose.yaml`) com serviços `db`
  (postgres:16-alpine), `backend` (multi-stage; entrypoint roda
  `prisma migrate deploy` e o seed quando `SEED=true`) e `frontend` (build do Vite
  servido por nginx, com proxy de `/api`). Variáveis em `.env` (modelo em `.env.example`).
- **Testes:**
  - Backend: Jest (unitários) + Supertest (E2E)
  - Frontend: Vitest + Testing Library + MSW (mock da API); `ResizeObserver`
    mockado no setup para o Recharts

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
- Ouro, prata e bronze apenas nas medalhas do Top 3 (nunca em gráficos).
- Usar os tokens semânticos do `@theme` (ver Stack); gráficos usam `chart-1..5`.
- Ícones decorativos com `aria-hidden`; botão só com ícone exige `aria-label`.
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
- a revisão e validação feitas pelo desenvolvedor;
- a cobertura de testes atingida.