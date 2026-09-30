import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
      restoreMocks: true,
      // Testes de página digitam com user-event tecla a tecla; sob carga de CPU
      // (suítes em paralelo, CI) 5 s não bastavam e o teste que estourava o
      // tempo continuava digitando no teste seguinte (valores embaralhados).
      testTimeout: 20_000,
      // Todo teste precisa de ao menos um expect (evita testes que só
      // verificam "não lança").
      expect: { requireAssertions: true },
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html', 'json-summary'],
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          'src/main.tsx',
          'src/vite-env.d.ts',
          'src/test/**',
          'src/**/*.test.{ts,tsx}',
          'src/**/*.types.ts',
        ],
        // Mínimos do CLAUDE.md: `npm run test:cov` falha abaixo deles. As
        // chaves com glob valem para o conjunto de arquivos da pasta.
        thresholds: {
          statements: 70,
          branches: 70,
          functions: 70,
          lines: 70,
          'src/components/ranking/**': { statements: 80, branches: 80, functions: 80, lines: 80 },
          'src/hooks/**': { statements: 80, branches: 80, functions: 80, lines: 80 },
        },
      },
    },
  }),
)
