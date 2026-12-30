import { defineConfig } from 'prisma/config';

// Prisma doesn't read .env by itself any more. In CI and in the container, there's no file.
try { process.loadEnvFile(); } catch { /* then the variables come from outside */ }

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
