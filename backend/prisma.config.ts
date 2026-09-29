import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // prisma/tsconfig.json liga o experimentalResolver do ts-node, necessário
    // para resolver os imports `./x.js` do client gerado (moduleFormat cjs).
    seed: 'ts-node --project prisma/tsconfig.json prisma/seed.ts',
  },
  datasource: {
    // process.env (e não env()) para que `prisma generate` funcione no build
    // do Docker, onde DATABASE_URL ainda não existe.
    url: process.env['DATABASE_URL'],
  },
});
