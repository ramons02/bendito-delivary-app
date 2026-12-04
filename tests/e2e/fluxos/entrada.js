import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import {
  TITULO_PAGINA,
  esperarLogin,
  esperarPaginaInicial,
  esperarVendasDoDia,
  registrarPedidos,
  tituloApareceu,
  vigiarTituloDaPagina,
} from '../apoio/paginaInicial.js'
import { pedidosDeSessao } from '../apoio/sessao.js'

const SESSAO = { usuario: 'admin', segundosRestantes: 28800 }

function json(corpo, status = 200) {
  return { status, contentType: 'application/json', body: JSON.stringify(corpo) }
}

const ACESSOS = [
  ['Entrar do topo', (page) => page.getByRole('banner').getByRole('button', { name: 'Entrar' })],
  [
    'Entrar do bloco de acesso',
    (page) => page.getByRole('main').getByRole('button', { name: 'Entrar', exact: true }),
  ],
  ['Entrar no sistema', (page) => page.getByRole('button', { name: 'Entrar no sistema' })],
]

async function abrirSemSessao(page) {
  const estado = await prepararApi(page, { sessaoAtiva: false })
  await page.goto('/')
  await esperarPaginaInicial(page)
  return estado
}

const rolagem = (page) => page.evaluate(() => window.scrollY)

/** Cenário 3: os acessos levam ao login e o voltar à página inicial no topo. */
function cenarioAcessos({ celular }) {
  for (const [nome, acesso] of ACESSOS) {
    test(`${nome} leva ao login e o voltar à página inicial no topo`, async ({ page }) => {
      const estado = await abrirSemSessao(page)

      await acesso(page).click()
      await esperarLogin(page)
      await page.getByRole('button', { name: 'Voltar para o início' }).click()

      await esperarPaginaInicial(page)
      await expect.poll(() => rolagem(page)).toBe(0)
      expect(pedidosDeSessao(estado)).toEqual([{ metodo: 'GET', corpo: undefined }])
    })
  }

  test('a volta do login começa no topo depois de ir a uma seção', async ({ page }) => {
    await abrirSemSessao(page)

    if (celular) {
      // No celular o link Canais não aparece no topo: a página é rolada até a chamada final.
      await page.getByRole('button', { name: 'Entrar no sistema' }).scrollIntoViewIfNeeded()
    } else {
      await page
        .getByRole('navigation', { name: 'Seções da página' })
        .getByRole('link', { name: 'Canais' })
        .click()
      await expect(page).toHaveURL(/#canais$/)
    }
    await expect.poll(() => rolagem(page)).toBeGreaterThan(0)

    await page.getByRole('button', { name: 'Entrar no sistema' }).click()
    await esperarLogin(page)
    await page.getByRole('button', { name: 'Voltar para o início' }).click()

    await esperarPaginaInicial(page)
    await expect.poll(() => rolagem(page)).toBe(0)
  })

  test('o clique duplo leva ao login uma única vez', async ({ page }) => {
    await abrirSemSessao(page)

    await page.getByRole('button', { name: 'Entrar no sistema' }).dblclick()

    await esperarLogin(page)
    await expect(page.getByRole('heading', { name: 'Acesso ao caixa' })).toHaveCount(1)
  })

  test('a sessão aberta depois não troca a página nem gera conferência nova', async ({ page }) => {
    const estado = await abrirSemSessao(page)

    estado.sessao.ativa = true
    await page.waitForTimeout(1500)

    await expect(page.getByRole('heading', { level: 1, name: TITULO_PAGINA })).toBeVisible()
    expect(pedidosDeSessao(estado, 'GET')).toHaveLength(1)
  })
}

/** Cenário 6: com sessão, a espera e as vendas do dia, sem a página inicial. */
function cenarioComSessao() {
  test('com sessão mostra a espera e depois as vendas do dia', async ({ page }) => {
    await vigiarTituloDaPagina(page)
    const pedidos = registrarPedidos(page)
    let liberar
    const liberada = new Promise((resolver) => (liberar = resolver))
    await prepararApi(page, {
      responderSessao: async ({ pedido }) => {
        if (pedido.metodo !== 'GET') return undefined
        await liberada
        return json(SESSAO)
      },
    })

    await page.goto('/')
    await expect(page.getByRole('status')).toHaveText('Carregando')
    await page.waitForTimeout(500)
    expect(pedidos).toEqual(['GET /api/v1/sessao'])

    liberar()
    await esperarVendasDoDia(page)
    expect(pedidos[0]).toBe('GET /api/v1/sessao')
    expect(pedidos.filter((p) => p === 'GET /api/v1/sessao')).toHaveLength(1)
    expect(await tituloApareceu(page)).toBe(false)
  })
}

/** Cenário 7: falhas e demora da conferência levam à página inicial. */
function cenarioFalhas() {
  const falhas = [
    ['falha de rede', ({ rota }) => rota.abort('failed').then(() => 'abortada')],
    ['resposta 500', () => json({ sucesso: false, mensagem: 'Erro interno.' }, 500)],
    ['resposta inesperada', () => json({ qualquer: 'coisa' })],
  ]
  for (const [nome, responder] of falhas) {
    test(`com ${nome} mostra a página inicial, sem mensagem de erro`, async ({ page }) => {
      const pedidos = registrarPedidos(page)
      await prepararApi(page, {
        responderSessao: (argumentos) =>
          argumentos.pedido.metodo === 'GET' ? responder(argumentos) : undefined,
      })

      await page.goto('/')

      await esperarPaginaInicial(page)
      await expect(page.getByRole('alert')).toHaveCount(0)
      expect(pedidos).toEqual(['GET /api/v1/sessao'])
    })
  }

  test('sem resposta em 10 segundos mostra a página inicial e ignora a resposta tardia', async ({
    page,
  }) => {
    await page.clock.install()
    const pedidos = registrarPedidos(page)
    let rotaPendente
    await prepararApi(page, {
      responderSessao: ({ pedido, rota }) => {
        if (pedido.metodo !== 'GET') return undefined
        rotaPendente = rota
        return 'abortada'
      },
    })

    await page.goto('/')
    await expect(page.getByRole('status')).toHaveText('Carregando')
    await expect.poll(() => Boolean(rotaPendente)).toBe(true)

    await page.clock.runFor(9000)
    await expect(page.getByRole('status')).toHaveText('Carregando')

    await page.clock.runFor(1000)
    await esperarPaginaInicial(page)

    await page.clock.runFor(5000)
    await rotaPendente.fulfill(json(SESSAO))
    await page.clock.runFor(1000)
    await page.waitForTimeout(300)

    await expect(page.getByRole('heading', { level: 1, name: TITULO_PAGINA })).toBeVisible()
    await expect(page.getByRole('form', { name: 'Registrar venda' })).toHaveCount(0)
    expect(pedidos).toEqual(['GET /api/v1/sessao'])
  })
}

export function testesEntrada({ celular = false } = {}) {
  test.describe(`Tela de entrada no ${celular ? 'celular' : 'computador'}`, () => {
    cenarioAcessos({ celular })
    cenarioComSessao()
    cenarioFalhas()
  })
}
