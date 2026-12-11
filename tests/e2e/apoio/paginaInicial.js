import { expect } from '@playwright/test'

export const TITULO_PAGINA = 'Seu caixa de delivery, simples como pedir uma marmita.'

const EMOJI = /\p{Extended_Pictographic}/u
const TRAVESSAO = /[\u2013\u2014]/
const HIFEN_SOLTO = /(^|\s)-(\s|$)/m
const CODIGO_DE_HISTORIA = /\b(HU|US)[-\s]?\d+/i

/** Redação do Artigo IV no texto visível da página. */
export async function conferirRedacao(page) {
  const texto = await page.locator('body').innerText()
  expect(texto).not.toMatch(EMOJI)
  expect(texto).not.toMatch(TRAVESSAO)
  expect(texto).not.toMatch(HIFEN_SOLTO)
  expect(texto).not.toMatch(CODIGO_DE_HISTORIA)
}

const LEITURA_DA_MARCA = /^\/api\/v1\/marca(\/logo)?$/

/**
 * Registra os pedidos à API feitos pela página, na ordem. A leitura da
 * identidade da marca e a logo ficam de fora: são abertas sem sessão, não
 * trazem dado do caixa e são conferidas nos testes da marca.
 */
export function registrarPedidos(page) {
  const pedidos = []
  page.on('request', (pedido) => {
    const endereco = new URL(pedido.url())
    const leituraDaMarca = pedido.method() === 'GET' && LEITURA_DA_MARCA.test(endereco.pathname)
    if (endereco.pathname.startsWith('/api/') && !leituraDaMarca) {
      pedidos.push(`${pedido.method()} ${endereco.pathname}`)
    }
  })
  return pedidos
}

export async function esperarPaginaInicial(page) {
  await expect(page.getByRole('heading', { level: 1, name: TITULO_PAGINA })).toBeVisible()
}

export async function esperarVendasDoDia(page) {
  await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
}

export async function esperarLogin(page) {
  await expect(page.getByRole('heading', { level: 1, name: 'Acesso ao caixa' })).toBeVisible()
}

/** Sem rolagem horizontal da página. */
export async function semRolagemHorizontal(page) {
  const medidas = await page.evaluate(() => ({
    total: document.documentElement.scrollWidth,
    visivel: document.documentElement.clientWidth,
  }))
  expect(medidas.total).toBeLessThanOrEqual(medidas.visivel)
}

/** Todos os botões visíveis com pelo menos 44 pixels de altura. */
export async function botoesComAlturaMinima(page) {
  const alturas = await page
    .locator('button:visible')
    .evaluateAll((botoes) => botoes.map((b) => b.getBoundingClientRect().height))
  expect(alturas.length).toBeGreaterThan(0)
  for (const altura of alturas) expect(altura).toBeGreaterThanOrEqual(44)
}

/**
 * Marca no navegador se o título da página inicial chegou a aparecer, desde
 * antes do primeiro desenho da tela.
 */
export async function vigiarTituloDaPagina(page) {
  await page.addInitScript((titulo) => {
    window.__tituloApareceu = false
    const conferir = () => {
      if (document.body && document.body.textContent.includes(titulo)) {
        window.__tituloApareceu = true
      }
    }
    new MutationObserver(conferir).observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
    })
  }, 'Seu caixa de delivery')
}

export function tituloApareceu(page) {
  return page.evaluate(() => window.__tituloApareceu)
}
