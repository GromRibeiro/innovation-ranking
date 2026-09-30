# Autenticação (MOCK)

> **Atenção: autenticação simulada.** `POST /api/auth/login` recebe apenas o
> `userId` de um usuário existente (ex.: do seed) e **não pede senha**. Serve
> para demonstrar o controle de acesso USER x ADMIN com um JWT real. Qualquer
> pessoa que conheça um id consegue um token: não usar fora de desenvolvimento.

Como funciona:
- resposta: `{ accessToken, tokenType: "Bearer", expiresIn, user: { id, name, role } }`
  (sem e-mail);
- JWT **HS256** assinado com `JWT_SECRET`; claims `sub` (id do usuário, string
  conforme RFC 7519), `role`, `iat`, `exp`. Nenhum dado pessoal no token. A
  verificação fixa o algoritmo (`alg: none` e outros algoritmos são rejeitados);
- validade: `JWT_EXPIRES_IN_SECONDS` (padrão 3600; aceito de 60 a 604800);
- uso: header `Authorization: Bearer <accessToken>`;
- usuário inexistente → **401** `INVALID_CREDENTIALS`.

`JWT_SECRET` (somente via variável de ambiente, nada hardcoded):
- **produção** (`NODE_ENV=production`, como no Dockerfile) sem `JWT_SECRET`:
  a API **não sobe** (erro no boot);
- **desenvolvimento/teste** sem `JWT_SECRET`: um segredo aleatório de 256 bits é
  gerado em memória, com um aviso no log; os tokens deixam de valer a cada
  reinício;
- valor de exemplo — `change-me`, `troque-este-segredo`,
  `troque-este-segredo-por-32-bytes-aleatorios` (o do `.env.example` da raiz)
  ou qualquer valor começando com `troque-`/`change-me`/`changeme`, sem
  diferenciar maiúsculas — ou com menos de 32 caracteres: **aceito, inclusive
  em produção** (a demo sobe de primeira com `docker compose up`), com aviso
  estruturado no boot. O valor do segredo nunca entra no log. Log real
  (`JWT_SECRET=troque-este-segredo`, 30/09/2026):

```json
{"level":"warn","message":{"event":"auth.jwt_config","message":"JWT_SECRET fraca: é o valor de exemplo do .env.example (placeholder). Aceita apenas para demonstração; troque por um segredo aleatório antes de qualquer uso real."},"context":"AuthModule"}
```

Papel e acesso:
- `JwtAuthGuard`: sem token ou token inválido/expirado → **401**
  (`AUTHENTICATION_REQUIRED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`);
- `@Roles('ADMIN')` + `RolesGuard`: papel insuficiente → **403** `FORBIDDEN_ROLE`;
- o papel vem do token: se o papel de um usuário mudar no banco, o token antigo
  continua valendo até expirar (aceitável para o mock; ver abaixo).

O que mudaria em produção:
- login via SSO/OIDC corporativo (ou senha com hash forte + rate limit +
  bloqueio por tentativas); nunca login só por id;
- tokens de acesso curtos + refresh token rotativo, revogação (lista de negação
  ou versão de sessão) e checagem do papel atual no banco para rotas de admin;
- segredo em cofre (Vault/KMS) com rotação, ou chaves assimétricas (RS256/EdDSA);
- HTTPS obrigatório e auditoria de login.

Nos exemplos, `$ADMIN_TOKEN` e `$USER_TOKEN` são os `accessToken` devolvidos
pelos logins abaixo (usuário 31 = administrador do seed; 5 = colaborador).
Requisições reais contra o seed determinístico (API local na porta 3100 por
conflito com o container; os comandos usam a porta padrão 3000). No Windows,
envie bodies com acentos a partir de arquivo UTF-8 (`--data-binary @body.json`),
pois o terminal pode alterar a codificação dos argumentos do curl.

## Usuários do seletor de login (`GET /api/auth/users`) — 200

> **Existe só por causa do login mock.** Rota **pública** que alimenta o
> `<select>` da tela de login: devolve **todos** os usuários com `id`, `name`,
> `department` e `role`, **sem e-mail**, ordenados por nome em pt-BR (collation
> ICU `pt-BR-x-icu`: "Débora" vem antes de "Diego"). Em produção (SSO/OIDC) ela
> seria removida, pois revela quem são os usuários e os administradores.

```bash
curl -s 'http://localhost:3000/api/auth/users'
```

Resposta real (seed determinístico; 31 itens, trecho inicial):

```json
[
  {
    "id": 31,
    "name": "Administrador do Programa",
    "department": "Operações",
    "role": "ADMIN"
  },
  {
    "id": 14,
    "name": "Ana Teixeira",
    "department": "Comercial",
    "role": "USER"
  },
  {
    "id": 12,
    "name": "Beatriz Melo",
    "department": "Produto",
    "role": "USER"
  },
  {
    "id": 6,
    "name": "Bruno Ribeiro",
    "department": "Engenharia",
    "role": "USER"
  },
  {
    "id": 8,
    "name": "Camila Vieira",
    "department": "Operações",
    "role": "USER"
  },
  {
    "id": 30,
    "name": "Carlos Gomes",
    "department": "Recursos Humanos",
    "role": "USER"
  },
  {
    "id": 20,
    "name": "Débora Martins",
    "department": "Recursos Humanos",
    "role": "USER"
  },
  {
    "id": 18,
    "name": "Diego Fernandes",
    "department": "Operações",
    "role": "USER"
  }
]
```

## Login do administrador — 200

```bash
curl -s -X POST 'http://localhost:3000/api/auth/login' \
  -H 'Content-Type: application/json' \
  -d '{"userId":31}'
```

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...(JWT HS256)",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": 31,
    "name": "Administrador do Programa",
    "role": "ADMIN"
  }
}
```

## Login de um colaborador — 200

```bash
curl -s -X POST 'http://localhost:3000/api/auth/login' \
  -H 'Content-Type: application/json' \
  -d '{"userId":5}'
```

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...(JWT HS256)",
  "tokenType": "Bearer",
  "expiresIn": 3600,
  "user": {
    "id": 5,
    "name": "Rafael Castro",
    "role": "USER"
  }
}
```

## Usuário inexistente — 401

```bash
curl -s -X POST 'http://localhost:3000/api/auth/login' \
  -H 'Content-Type: application/json' \
  -d '{"userId":999}'
```

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "code": "INVALID_CREDENTIALS",
  "message": "Usuário não encontrado para login.",
  "path": "/api/auth/login",
  "timestamp": "2026-09-29T21:18:53.023Z"
}
```

## Body inválido (userId como texto, campo extra) — 400

```bash
curl -s -X POST 'http://localhost:3000/api/auth/login' \
  -H 'Content-Type: application/json' \
  -d '{"userId":"5","password":"x"}'
```

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "code": "VALIDATION_ERROR",
  "message": "Dados de entrada inválidos.",
  "details": [
    {
      "field": "password",
      "messages": [
        "O campo password não é permitido."
      ]
    },
    {
      "field": "userId",
      "messages": [
        "userId fora do intervalo permitido.",
        "userId deve ser maior que zero.",
        "userId deve ser um número inteiro."
      ]
    }
  ],
  "path": "/api/auth/login",
  "timestamp": "2026-09-29T21:18:53.026Z"
}
```
