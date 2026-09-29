# Requisitos — Desafio Técnico Plataforma de Gamificação (TechBiz)

## Missão
Feature fullstack (API + Interface) que apresenta o Ranking de Usuários com base em
suas contribuições para a inovação corporativa.

## Requisitos funcionais
1. **Controle administrativo:** área para controle total da pontuação por usuário.
   Qualquer ação deve ser justificada.
2. **Motor de pontuação**, com pesos facilmente configuráveis:
   - Envio de Ideia: 10 pontos
   - Ideia Aprovada para Avaliação: 50 pontos
   - Projeto Executado (ideia implementada): 200 pontos
3. **Ranking e filtros:** tabela ordenada do maior para o menor pontuador.
   - Destaque visual do Top 3 (Ouro, Prata, Bronze).
   - Filtro temporal: Mês atual, Meses anteriores e Anual.
4. **Registro de eventos:** endpoint simulado (ou script de seed) para receber e
   registrar as ações dos usuários que geram pontos.

## Requisitos não funcionais
- **Backend:** Node.js com separação de responsabilidades (Rotas, Controladores,
  Serviços/Casos de Uso).
- **Frontend:** React. Componente de ranking responsivo e componentizado.
- **Banco:** clareza em como as tabelas relacionam Usuários, Ações (Ideias) e Pontuações.
- **Docker:** serviços separados.
- **README.md:** como rodar e justificativa das decisões arquiteturais,
  especialmente a performance do filtro por período.

## Requisitos de IA
- Desenvolvimento feito com ferramenta de IA multiagente (Claude Code).
- Recomendado: a própria solução usa IA para consolidar, classificar, resumir ou
  organizar informações.
- A entrega deve explicar:
  - qual ferramenta foi usada;
  - como foi usada;
  - quais partes tiveram apoio de IA;
  - limitações, riscos e cuidados;
  - como a solução operaria com dados sensíveis.

## Entrega (repositório privado)
- Código-fonte e instruções de execução.
- Exemplos de entrada e saída.
- Documentação breve da arquitetura.
- Descrição do uso de IA.
- README com decisões, limitações e próximos passos.

## Requisitos adicionais (decisão do candidato, não exigidos pelo desafio)
Adotados para garantir qualidade e segurança nas mudanças, principalmente por se
tratar de código gerado com apoio de IA.

- **Testes unitários em todo o projeto** (backend e frontend), com cobertura mínima
  de 70% global e 80% nas regras de negócio (motor de pontuação, ranking, admin).
- **Testes E2E** dos fluxos críticos:
  - ciclo completo da ideia (10 → 50 → 200 pontos);
  - ajuste administrativo com e sem justificativa;
  - estorno;
  - controle de acesso ao admin;
  - diferença entre ranking mensal e anual.
- **Casos de borda obrigatórios:**
  - período sem dados;
  - empate no ranking;
  - estorno duplo;
  - alteração de peso após eventos já registrados;
  - evento duplicado (idempotência);
  - indisponibilidade da IA.
- **Relatório de cobertura** gerado por comando e citado no README.

## Contexto de avaliação
Nível Pleno. Não é solução de produção: aplicação funcional, bem estruturada, com
escopo coerente para 7 dias e clareza sobre limitações.