import { defineConfig, devices } from '@playwright/test'

// A tela conversa com a API por caminho relativo. Os testes de tela substituem a API por
// respostas controladas, então não precisam de um banco nem do back-end ligado.
//
// Sessão do administrador: a API simulada (tests/e2e/apoio/sessao.js) responde as rotas
// de /api/v1/sessao e começa com a sessão aberta, então os testes das telas do caixa
// entram direto no sistema depois da tela de espera, sem passo de preparação nem
// credencial guardada. Os testes de login, de entrada e de proteção da sessão começam
// sem sessão ou trocam as respostas da sessão no próprio teste.
//
// Bloqueio do login (login-bloqueio-*.spec.js): o controle de tentativas também é
// simulado e vale só para a página do teste que o provocou, então esses arquivos rodam
// nos projetos de computador e de celular, em paralelo com os demais, sem o projeto em
// série que a tarefa previa para o bloqueio global da API real.
const PORTA = Number(process.env.PLAYWRIGHT_PORTA ?? 5199)

// Cada fluxo tem um arquivo para computador e outro para celular. O arquivo terminado
// em -celular ou -mobile roda só na largura de celular, e os demais só no computador.
const ARQUIVOS_DE_CELULAR = /-(celular|mobile)\.spec\.js$/
const ENDERECO = `http://localhost:${PORTA}`

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: ENDERECO,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'computador',
      testIgnore: ARQUIVOS_DE_CELULAR,
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: 'celular',
      testMatch: ARQUIVOS_DE_CELULAR,
      use: {
        ...devices['Pixel 5'],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORTA} --strictPort`,
    url: ENDERECO,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
