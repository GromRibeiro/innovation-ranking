# Segurança e dados sensíveis

Como a solução trata dados pessoais e sensíveis hoje e o que mudaria para operar
com dados reais. Cada seção separa o **estado atual** (implementado e testado) da
**recomendação para produção**.

## Inventário de dados

| Dado | Onde fica | Classificação |
|---|---|---|
| Nome, e-mail, departamento | `users` | Dado pessoal (LGPD). É o **único** lugar com identificação direta |
| Título e descrição das ideias | `ideas` | Texto livre: pode conter dados pessoais digitados pelo colaborador |
| Eventos de pontos | `score_events` | Referenciam `user_id` (pseudônimo interno); sem nome nem e-mail |
| Totais mensais | `user_monthly_scores` | Idem, só `user_id` |
| Auditoria | `audit_logs` | `actor_id`, alvo, justificativa (texto livre) e payload |
| Logs da aplicação | stdout (JSON) | Só ids e tipos de evento; nunca nome, e-mail ou conteúdo de ideia |

## Pseudonimização e minimização no uso de IA

**Estado atual:**
- **Classificação de ideias:** o LLM recebe **somente título e descrição**. Autor,
  id, nome, e-mail e departamento nunca entram no payload, e há teste unitário
  que garante isso no `ClaudeProvider`.
- **Mascaramento antes do envio:** e-mail, CPF, CNPJ e telefone (com e sem DDD)
  no texto são substituídos por marcadores. Caracteres de controle são
  removidos, `<` e `>` são neutralizados e o tamanho é limitado.
- **Contra prompt injection:** o texto do usuário vai delimitado em `<idea>`, com
  a instrução explícita de tratá-lo como dado, não como instrução.
- **Insights do período:** o provider recebe **apenas números agregados**:
  - totais, pontos por tipo de evento, ideias por categoria e status;
  - comparação com o período anterior;
  - os três primeiros como "Participante A/B/C", sem nome nem id.
- **k-anonimato por departamento (k = 3):** departamentos com menos de 3
  participantes no período são somados em "Outros departamentos", que só aparece
  se também somar 3 ou mais.
  - **Por quê:** a revisão da primeira versão mostrou que um departamento com um
    único participante, com o mesmo total do "Participante A", permitia descobrir
    quem ele era.
- **Auditoria do que foi enviado:** a resposta de `/api/ranking/insights` inclui
  `stats`, que é exatamente o input enviado ao provider.
- **Sem chave, sem envio:** sem `AI_API_KEY`, nada sai da infraestrutura. O
  provider heurístico roda localmente e de forma determinística.

**Risco residual:** nomes próprios ou outros identificadores escritos em texto
livre ("ideia sugerida pela Maria do financeiro") **não são detectados** e podem
chegar ao LLM.

**Recomendação para produção:**
- detecção de entidades (NER) antes do envio, ou revisão do texto antes da classificação;
- aviso no formulário de ideias de que o texto será processado por IA;
- registro, por ideia, de qual provider processou o texto (já existe em `ai_provider`).

## Provedor de IA: sem treinamento ou self-hosted

A interface `AiProvider` isola o provedor, então trocar de provedor é trocar uma
implementação, sem mudar os casos de uso.

| Opção | Quando usar | Observações |
|---|---|---|
| **API comercial da Anthropic** (atual, opcional) | Dados sem PII, como os que o sistema já envia | Pelos termos comerciais, dados enviados pela API não são usados para treinar modelos por padrão; confirmar em contrato. Para dados mais sensíveis, negociar **Zero Data Retention** (ZDR) |
| **Claude via nuvem do cliente** (Amazon Bedrock, Google Vertex AI) | Exigência de residência de dados ou de ficar dentro do perímetro de nuvem da empresa | Mesmo modelo; tráfego e faturamento pela conta de nuvem, com região escolhida |
| **Modelo self-hosted** (open-weights em GPU própria) | Dados que não podem sair da infraestrutura | Implementar um `LocalLlmProvider` com o mesmo contrato; qualidade e custo operacional precisam ser avaliados |
| **Só heurístico** (atual, sem chave) | Ambientes sem aprovação para IA externa | Zero envio; qualidade menor na classificação e nos resumos |

Em todos os casos o fallback heurístico continua ativo. A indisponibilidade do
provedor nunca impede criar ideias nem ver o ranking.

## LGPD versus ledger imutável

O ledger (`score_events`) e a auditoria (`audit_logs`) são **append-only** por
design: triggers no banco rejeitam UPDATE e DELETE. Isso parece colidir com o
direito de eliminação (art. 18 da LGPD). A solução adotada separa **identidade**
de **fatos**:

1. **Os fatos não carregam identificação direta.** Eventos e totais referenciam
   apenas `user_id`; nome e e-mail ficam só em `users`.
2. **Eliminação é feita por anonimização do titular**, não por apagar o ledger.
   Um pedido de eliminação sobrescreve `users.name` e `users.email` com valores
   irreversíveis (ex.: "Colaborador removido #hash") e limpa textos livres
   identificáveis (título e descrição das ideias, justificativas que citem o
   titular). Os eventos continuam válidos para a integridade dos rankings
   históricos, mas deixam de se ligar a uma pessoa.
3. **Base legal para manter o ledger:** a trilha de pontos e de ações
   administrativas sustenta a integridade do programa e a prestação de contas
   (legítimo interesse e exercício regular de direitos). Deve estar documentada no
   registro de tratamento, com prazo de retenção definido.
4. **Retenção:** após o prazo, arquivar ou agregar os períodos antigos (manter só
   totais por período, sem granularidade de evento).

**Pendente:** o fluxo de anonimização do titular (endpoint administrativo com
justificativa e auditoria) e a política de retenção **ainda não estão
implementados**. `users` tem `ON DELETE RESTRICT`, de propósito, para impedir
apagamento em cascata do ledger.

Uma alternativa para escala maior é **crypto-shredding**: cifrar os dados
pessoais com uma chave por titular e descartar a chave no pedido de eliminação.

## Segredos

**Estado atual:**
- **Tudo por variável de ambiente:**
  - `POSTGRES_*`, `JWT_SECRET` e `AI_API_KEY` vêm do `.env`, que está no
    `.gitignore` e no `.dockerignore`, então não entra no repositório nem nas imagens;
  - o `.env.example` traz só valores de demonstração (ver abaixo).
- **Variáveis obrigatórias no compose:** `POSTGRES_*` e `JWT_SECRET` usam
  `${VAR:?}`, e o compose não sobe sem elas.
- **`JWT_SECRET`:** com `NODE_ENV=production` e sem o segredo, a API **não sobe**.
  Em desenvolvimento, sem o segredo, gera um aleatório em memória e emite um aviso.
- **`AI_API_KEY`:**
  - nunca é logada; o log de boot registra só qual provider foi escolhido;
  - erros do SDK são logados sem o conteúdo da requisição;
  - os testes forçam `AI_API_KEY` vazia e removem `ANTHROPIC_API_KEY` do ambiente.
- **Código limpo:** o módulo `@nestjs/observe` do scaffold, que tinha
  `appKey`/`appSecret` fixos no código e enviava telemetria, foi removido do app.

**Por que o `.env.example` vai para o repositório com valores de demonstração:**
o repositório é privado e compartilhado apenas com o avaliador do desafio. Os
valores (`POSTGRES_PASSWORD`, `JWT_SECRET`) existem só para que
`docker compose up --build` funcione de primeira. Não são credenciais de nenhum
ambiente real e só dão acesso ao Postgres local criado pelo próprio compose. O
backend reconhece o placeholder do `JWT_SECRET` (e qualquer valor começando com `troque-` ou
`change-me`) e emite um aviso estruturado no boot, sem logar o valor. Não recusa
a subida, para não quebrar a avaliação. O `.env` com valores reais nunca é
versionado.

**Recomendação para produção:**
- **Gerenciador de segredos:** AWS Secrets Manager, GCP Secret Manager ou Vault,
  injetado em runtime.
- **Rotação:** do `JWT_SECRET` (com suporte a duas chaves durante a troca) e da chave de IA.
- **Chaves separadas por ambiente.**
- **Varredura de segredos no CI:** gitleaks ou equivalente.

## Controle de acesso (RBAC)

**Estado atual:**

| Recurso | Anônimo | USER | ADMIN |
|---|---|---|---|
| Ranking, períodos, insights | ✔ | ✔ | ✔ |
| Ver "minhas ideias" | — | ✔ (autor = usuário do token) | ✔ (lista vazia) |
| Avançar status de ideia | — | só as próprias, e só com `IDEA_SELF_REVIEW=true` (simulação da demo, ligada no `.env.example`; omitida vale `false`, inclusive no compose) | qualquer, com justificativa ≥ 10 e auditoria `IDEA_STATUS_CHANGE` |
| Criar ideia | — | ✔ (autor = usuário do token) | 422 (admin não participa do ranking) |
| `POST /api/events` (endpoint simulado de integração) | ✔ | ✔ | ✔ |
| Histórico/extrato | — | só o próprio | qualquer usuário |
| `/api/admin/**` (pesos, ajustes, estornos, usuários, auditoria) | 401 | 403 | ✔ |

- **Como é aplicado:** `JwtAuthGuard` com HS256 fixo, mais `RolesGuard` com `@Roles('ADMIN')`.
- **Quem executa vem do token:** nas ações de admin o executor sai do token, e um
  `actorId` enviado no body é rejeitado.
- **Toda mutação administrativa exige justificativa** de pelo menos 10 caracteres,
  validada no DTO **e** num CHECK do banco. Ela gera `audit_logs` na mesma
  transação, e a auditoria é imutável.
- **Admin fora do ranking:** o admin não aparece no ranking e não pode receber ajuste manual (422).
- **O frontend esconde rotas por papel,** mas a autorização real é sempre do backend.

**Limitações conhecidas:**
- o login é mock, sem senha;
- o papel fica no token e só é revisto quando ele expira (1 h);
- o token fica em `sessionStorage`, legível por qualquer script da página;
- `POST /api/events` é público por ser o endpoint simulado pedido no desafio.
  Ele só registra etapas que a ideia já atingiu, com data entre a etapa e o
  momento atual, e a idempotência impede pontuar duas vezes. Em produção, seria
  autenticado por credencial de serviço.

**Recomendação para produção:**
- **Autenticação:** SSO/OIDC corporativo, com token em cookie HttpOnly,
  SameSite e Secure, e refresh token.
- **Papel:** consultado no servidor a cada requisição, ou token de vida curta.
- **Papéis mais finos:** separar "avaliador" (aprova e implementa ideias) de "admin de pontuação".
- **Aprovação dupla** para ajustes acima de um limite.
- **Menor privilégio no banco:** papel da aplicação sem DDL e **sem `TRUNCATE`**
  (os triggers do ledger não disparam em TRUNCATE; hoje o TRUNCATE é usado só
  pelo seed e pelos testes), e papel separado para as migrations.

## Criptografia

**Estado atual** (ambiente de demonstração):
- Tráfego local em HTTP. O nginx faz só o proxy, sem TLS.
- Conexão backend → Postgres pela rede interna do Docker, sem TLS.
- Volume do Postgres sem criptografia própria; depende do disco do host.
- JWT assinado com HMAC-SHA256.

**Recomendação para produção:**

| Camada | Medida |
|---|---|
| Em trânsito, cliente → app | TLS 1.2+ terminado no load balancer ou no nginx, HSTS e redirecionamento de HTTP |
| Em trânsito, app → banco | `sslmode=verify-full` na `DATABASE_URL` |
| Em trânsito, app → LLM | HTTPS (padrão do SDK) |
| Em repouso, banco | Banco gerenciado com criptografia de disco (KMS) e backups cifrados |
| Em repouso, colunas pessoais | Opcional: `pgcrypto` ou criptografia na aplicação para `users.email`, com chave no KMS; combina com crypto-shredding |
| Segredos | Gerenciador de segredos com KMS e acesso auditado |
| Logs | Mantidos sem PII (já é assim), com retenção definida |

## Checklist para operar com dados reais

- [ ] SSO/OIDC no lugar do login mock; cookie HttpOnly
- [ ] TLS ponta a ponta (cliente → nginx → backend → banco)
- [ ] Segredos em gerenciador, com rotação
- [ ] Papel de banco sem DDL e sem TRUNCATE para a aplicação
- [ ] Contrato com o provedor de IA: sem treinamento e ZDR, ou provider self-hosted
- [ ] NER ou revisão de texto livre antes do envio ao LLM; aviso no formulário
- [ ] Fluxo de anonimização do titular (LGPD) e política de retenção
- [ ] Registro das operações de tratamento e base legal documentada
