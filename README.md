# Organizer

Aplicativo de produtividade:

- **Agenda** (`/calendar`) — visões de dia, semana e mês; eventos arrastáveis e redimensionáveis, recorrentes (todo dia, dias úteis, semanal, mensal), criados pelo modal ou por voz (salvos direto, com "Desfazer"); prazos das tarefas no topo de cada dia; painel de tarefas para arrastar até um horário e reservar um bloco de foco (time-blocking); lembretes no navegador 10 min antes.
- **Trabalho** (`/work`) — Kanban com colunas dinâmicas, cards arrastáveis, checklist que avança o card ao chegar a 100%, prioridade (sobe para o topo), prazo, etiquetas coloridas, filtros, lixeira com desfazer, arquivamento automático das concluídas há mais de 14 dias.
- **Ideias** (`/ideas`) — captura por texto ou ditado contínuo (salva ao pausar a fala), fila offline, fixar e arquivar, nuvem de palavras-chave, busca instantânea, converter em tarefa ou agendar.
- **Revisão** (`/review`) — semana em números, concluídas, atrasadas, ideias e a agenda da próxima semana.
- **Busca global** (Ctrl+K) — eventos, tarefas e ideias; cria qualquer um dos três a partir do texto.
- **Exportação** (`/api/export`) — backup dos dados da conta em JSON. Instalável como app (PWA).

Stack: Next.js 16 (App Router, Cache Components), React 19, TypeScript, Prisma 7 + PostgreSQL, Clerk, Zod, Tailwind 4, dnd-kit, Vitest.

## Configuração

1. Instale as dependências (o `postinstall` gera o Prisma Client):

   ```bash
   npm install
   ```

2. Copie `.env.example` para `.env` e preencha:
   - `DATABASE_URL` — Postgres (ex.: Neon).
   - `CLERK_PUBLISHABLE_KEY` e `CLERK_SECRET_KEY` — em [dashboard.clerk.com](https://dashboard.clerk.com). Sem as chaves, em desenvolvimento o Clerk roda em modo *keyless* com chaves temporárias.

3. Aplique as migrações e rode:

   ```bash
   npm run db:deploy
   npm run dev
   ```

O app abre em `/calendar`; quem não estiver logado vai para `/sign-in` (tela de login própria; não há cadastro pelo app — as contas são criadas no painel do Clerk).

## Isolamento entre contas

O `id` da tabela `User` é o próprio `userId` do Clerk, e todas as tabelas principais (`Event`, `Column`, `Task`, `Subtask`, `Idea`) têm `userId` com exclusão em cascata. Toda consulta e toda server action filtram por esse `userId` (inclusive `updateMany`/`deleteMany` com `{ id, userId }`).

## Estrutura

```
prisma/schema.prisma           models e migrações
src/proxy.ts                   Clerk: protege tudo exceto /sign-in
src/app/(app)/                 calendar, work, ideas, review (layout com a barra lateral)
src/app/(auth)/                sign-in
src/components/                calendar/, work/, ideas/, auth/, app-shell/, ui/
src/hooks/                     ditado (Web Speech API), tema, estado otimista
src/lib/                       regras puras e testadas (datas, NLP de voz, Kanban, ideias), schemas Zod
src/server/actions/            server actions (CRUD e drag and drop)
src/server/data/               leituras do banco (server-only)
src/app/api/export/            exportação dos dados em JSON
```

## Testes

```bash
npm test
```

O teste de integração `isolation.integration.test.ts` só roda com um Postgres descartável, com as migrações aplicadas:

```bash
npx prisma dev --name organizer-teste --detach   # Postgres local do Prisma
DATABASE_URL="postgres://postgres:postgres@localhost:51214/template1?sslmode=disable" npx prisma migrate deploy
TEST_DATABASE_URL="postgres://postgres:postgres@localhost:51214/template1?sslmode=disable" npm test
```

## Voz

O ditado usa a Web Speech API do navegador (Chrome, Edge e Safari; o Firefox não suporta) e precisa de internet e permissão de microfone.
