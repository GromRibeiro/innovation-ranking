/**
 * Roda em cada arquivo E2E antes do AppModule: aponta a aplicação para o banco
 * isolado (o ConfigModule não sobrescreve variáveis já definidas).
 */
import { e2eDatabaseUrl } from './e2e-database';

process.env['DATABASE_URL'] = e2eDatabaseUrl();
process.env['JWT_SECRET'] ??= 'e2e-secret-com-mais-de-32-caracteres-0001';
// A suíte E2E nunca chama o LLM: a chave é forçada para vazia (o ConfigModule
// não sobrescreve variáveis já definidas, nem com o valor do backend/.env),
// então o provider ativo é sempre o heurístico.
process.env['AI_API_KEY'] = '';
delete process.env['ANTHROPIC_API_KEY'];
// Os fluxos E2E da página "Minhas ideias" testam a SIMULAÇÃO da avaliação
// (autor avança a própria ideia): a flag é forçada para true, independente do
// backend/.env. A suíte com a flag desligada sobrescreve o provider
// IDEAS_CONFIG (ver ideas-self-review-disabled.e2e-spec.ts).
process.env['IDEA_SELF_REVIEW'] = 'true';
