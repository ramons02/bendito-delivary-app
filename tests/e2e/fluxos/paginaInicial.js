import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import {
  TITULO_PAGINA,
  botoesComAlturaMinima,
  conferirRedacao,
  esperarPaginaInicial,
  registrarPedidos,
  semRolagemHorizontal,
} from '../apoio/paginaInicial.js'

async function abrirSemSessao(page) {
  const pedidos = registrarPedidos(page)
  const estado = await prepararApi(page, { sessaoAtiva: false })
  await page.goto('/')
  await esperarPaginaInicial(page)
  return { pedidos, estado }
}

/** Cenário 1: ordem e textos do contrato de tela. */
function cenarioOrdemETextos() {
  test('mostra a página inicial na ordem do contrato, sem sessão', async ({ page }) => {
    await abrirSemSessao(page)

    await expect(page.getByRole('banner')).toBeVisible()
    await expect(page.getByRole('contentinfo')).toBeAttached()
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByText('Feito no dia, feito com amor!').first()).toBeVisible()
    await expect(
      page.getByText(
        'Vendas, saídas, troco e fechamento do dia em um só lugar, pensado para o balcão e para o celular.'
      )
    ).toBeVisible()
    await expect(page.getByText('Acesse o caixa do Bendito Fogão')).toBeVisible()

    const titulos = await page.getByRole('main').getByRole('heading').allInnerTexts()
    expect(titulos.map((t) => t.trim())).toEqual([
      TITULO_PAGINA,
      'O que você controla',
      'Venda registrada em segundos',
      'A gaveta sempre conta a verdade',
      'Fechamento sem susto',
      'Todos os seus canais, um só caixa',
      'Pronto para o movimento?',
    ])
    await expect(page.locator('#recursos li')).toHaveText([
      'Vendas',
      'Saídas',
      'Troco',
      'Fechamento',
      'Histórico',
      'Relatórios',
    ])
    await expect(page.locator('#canais li')).toHaveText([
      'WhatsApp/Balcão',
      'Telefone',
      'iFood',
      'App Próprio',
      'Rappi/Outros',
    ])
    const rodape = page.getByRole('contentinfo')
    await expect(rodape.getByText('WhatsApp 62 99400-7655')).toBeAttached()
    await expect(rodape.getByText('WhatsApp 62 99323-9352')).toBeAttached()
    await expect(rodape.getByText('@benditofogaocaseiro2026')).toBeAttached()
  })
}

/** Cenário 4: só a conferência da sessão vai ao servidor, e nada de valor em reais. */
function cenarioSemDadoDoCaixa() {
  test('só confere a sessão e não mostra dado financeiro', async ({ page }) => {
    const { pedidos } = await abrirSemSessao(page)
    await page.mouse.wheel(0, 4000)
    await page.getByRole('button', { name: 'Entrar no sistema' }).scrollIntoViewIfNeeded()

    expect(pedidos).toEqual(['GET /api/v1/sessao'])
    expect(await page.locator('body').innerText()).not.toContain('R$')
  })
}

/** Cenário 8: redação, cores, fontes, papéis, e a página com fonte e logo bloqueadas. */
function cenarioIdentidade() {
  test('segue a redação, as cores e as fontes da identidade', async ({ page }) => {
    await abrirSemSessao(page)
    await conferirRedacao(page)

    const estilo = (seletor, propriedade) =>
      page
        .locator(seletor)
        .first()
        .evaluate((el, p) => getComputedStyle(el)[p], propriedade)
    expect(await estilo('.ini', 'backgroundColor')).toBe('rgb(255, 250, 243)')
    expect(await estilo('.ini-busca .ini-botao', 'backgroundColor')).toBe('rgb(245, 138, 31)')
    expect(await estilo('.ini-busca .ini-botao', 'borderRadius')).toBe('999px')
    expect(await estilo('.ini-chamada', 'backgroundImage')).toContain('rgb(216, 48, 45)')
    expect(await estilo('.ini-rodape', 'backgroundColor')).toBe('rgb(42, 25, 15)')
    expect(await estilo('.ini-hero h1', 'color')).toBe('rgb(42, 25, 15)')
    expect(await estilo('.ini-marca', 'fontFamily')).toContain('Pacifico')
    expect(await estilo('.ini-lema', 'fontFamily')).toContain('Pacifico')
    expect(await estilo('.ini-hero h1', 'fontFamily')).toContain('Nunito')
    expect(await estilo('.ini-hero-imagem img', 'borderRadius')).toBe('36px')

    // No celular a navegação fica oculta, então é conferida pelo atributo.
    await expect(page.locator('nav[aria-label="Seções da página"]')).toBeAttached()
    await expect(page.getByRole('link', { name: 'Bendito Fogão, início' })).toBeVisible()
    await expect(page.getByAltText('Bendito Fogão Marmitaria Delivery')).toBeVisible()
  })

  test('continua legível com a fonte e a logo bloqueadas', async ({ page }) => {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (rota) => rota.abort())
    await page.route('**/logo.jpeg', (rota) => rota.abort())
    await abrirSemSessao(page)

    await expect(page.getByRole('button', { name: 'Entrar no sistema' })).toBeVisible()
    await expect(page.getByText('Todos os seus canais, um só caixa')).toBeVisible()
    expect(
      await page.locator('.ini-hero h1').evaluate((el) => getComputedStyle(el).fontFamily)
    ).toContain('system-ui')
    await semRolagemHorizontal(page)
  })
}

/** Cenário 2: links de seção com o título abaixo do topo fixo, e a marca. */
function cenarioLinksDeSecao() {
  test('os links de seção levam o título para baixo do topo fixo', async ({ page }) => {
    await abrirSemSessao(page)
    const topo = page.getByRole('banner')
    const navegacao = page.getByRole('navigation', { name: 'Seções da página' })

    for (const [link, secao, titulo] of [
      ['Canais', '#canais', 'Todos os seus canais, um só caixa'],
      ['O que você controla', '#recursos', 'O que você controla'],
    ]) {
      await navegacao.getByRole('link', { name: link }).click()
      await expect(page).toHaveURL(new RegExp(`${secao}$`))
      const cabeca = page.locator(secao).getByRole('heading', { name: titulo })
      await expect(cabeca).toBeInViewport()
      await expect
        .poll(async () => {
          const caixaTopo = await topo.boundingBox()
          const caixaTitulo = await cabeca.boundingBox()
          return caixaTitulo.y >= caixaTopo.y + caixaTopo.height - 1
        })
        .toBe(true)
    }

    await page.getByRole('link', { name: 'Bendito Fogão, início' }).click()
    await expect(page).toHaveURL(/#inicio$/)
    await expect(page.getByRole('heading', { level: 1, name: TITULO_PAGINA })).toBeInViewport()
  })
}

/** Cenário 5 no computador. */
function cenarioLargurasComputador() {
  for (const largura of [1024, 1280, 1920]) {
    test(`se reorganiza em ${largura} pixels sem rolagem horizontal`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 })
      await abrirSemSessao(page)

      await semRolagemHorizontal(page)
      await botoesComAlturaMinima(page)
      await expect(page.getByRole('navigation', { name: 'Seções da página' })).toBeVisible()
      const miolo = await page.locator('main .ini-miolo').first().boundingBox()
      expect(miolo.width).toBeGreaterThanOrEqual(largura * 0.9)
    })
  }
}

/** Cenário 5 em largura de celular e de tablet. */
function cenarioLargurasCelular() {
  for (const largura of [320, 390, 768]) {
    test(`se reorganiza em ${largura} pixels sem rolagem horizontal`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 800 })
      await abrirSemSessao(page)

      await semRolagemHorizontal(page)
      await botoesComAlturaMinima(page)
      await expect(page.getByRole('navigation', { name: 'Seções da página' })).toBeHidden()
      await expect(page.getByRole('banner').getByRole('button', { name: 'Entrar' })).toBeVisible()

      const logo = await page.getByAltText('Bendito Fogão Marmitaria Delivery').boundingBox()
      const titulo = await page.getByRole('heading', { level: 1 }).boundingBox()
      expect(logo.y).toBeLessThan(titulo.y)

      const chamada = page.getByRole('button', { name: 'Entrar no sistema' })
      await chamada.scrollIntoViewIfNeeded()
      const caixaChamada = await chamada.boundingBox()
      const caixaBloco = await page.locator('.ini-chamada').boundingBox()
      expect(caixaChamada.width).toBeGreaterThanOrEqual(caixaBloco.width - 48 - 1)

      const faixa = page.locator('.ini-categorias')
      const medidas = await faixa.evaluate((el) => ({
        total: el.scrollWidth,
        visivel: el.clientWidth,
        rolagem: getComputedStyle(el).overflowX,
      }))
      if (largura <= 640) {
        expect(medidas.rolagem).toBe('auto')
        expect(medidas.total).toBeGreaterThan(medidas.visivel)
      } else {
        expect(medidas.total).toBeLessThanOrEqual(medidas.visivel)
      }
    })
  }
}

export function testesPaginaInicialComputador() {
  test.describe('Página inicial no computador', () => {
    cenarioOrdemETextos()
    cenarioLinksDeSecao()
    cenarioSemDadoDoCaixa()
    cenarioLargurasComputador()
    cenarioIdentidade()
  })
}

export function testesPaginaInicialCelular() {
  test.describe('Página inicial no celular', () => {
    cenarioOrdemETextos()
    cenarioSemDadoDoCaixa()
    cenarioLargurasCelular()
    cenarioIdentidade()
  })
}
