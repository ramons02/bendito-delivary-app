import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { abrirEdicao, linhaDoItem, semRolagemHorizontal } from '../apoio/cardapio.js'
import {
  abrirPedidos,
  cardapioDoGuia,
  escolherItem,
  irParaPedidos,
  janelaDoPedido,
  preencherPedido,
  registrarPedidoNaTela,
} from '../apoio/pedido.js'

/**
 * `Copiar comanda em texto` na seção `WhatsApp` da janela do pedido (spec
 * 022). Os testes usam a API simulada dos testes de tela no lugar da API
 * real; a cópia não chama a API, então a simulação só prepara o pedido.
 */

const ROTULO = 'Copiar comanda em texto'
const SEM_TELEFONE = 'Este pedido não tem telefone. Copie a mensagem e cole na conversa.'
const LEMA = 'Feito no dia, feito com amor!'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) =>
  texto
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const secaoWhats = (janela) => janela.getByRole('region', { name: 'WhatsApp' })
const botoesDaSecao = (janela) => secaoWhats(janela).getByRole('button')
// O segundo botão da seção, depois de `Copiar mensagem`, qualquer que seja o texto mostrado.
const botaoComanda = (janela) => botoesDaSecao(janela).nth(1)
// A região de aviso do botão da comanda, a segunda da seção.
const avisoDaComanda = (janela) => secaoWhats(janela).getByRole('status').nth(1)

/** Data e hora recortadas do registro gravado na simulação. */
function dataHoraDoRegistro(registradoEm) {
  const [data, resto] = registradoEm.split('T')
  const [ano, mes, dia] = data.split('-')
  return `${dia}/${mes}/${ano} às ${resto.slice(0, 5)}`
}

/** Cenário 1 do guia: Maria, 2 Marmita grande e 1 Suco natural, em dinheiro, com observação. */
const PEDIDO_MARIA = {
  itens: [
    ['Marmita grande', 2],
    ['Suco natural', 1],
  ],
  cliente: 'Maria',
  telefone: '(91) 98888-7777',
  canal: 'WhatsApp/Balcão',
  forma: 'Dinheiro',
  recebido: '100,00',
  observacao: 'sem pimenta',
}

/** Cenário 2 do guia: Ana, 1 Suco natural, sem telefone, iFood, PIX, sem observação. */
const PEDIDO_ANA = {
  itens: [['Suco natural', 1]],
  cliente: 'Ana',
  canal: 'iFood',
  forma: 'PIX',
}

/** Texto esperado do pedido de Maria, com a data e a hora do registro. */
function textoDaMaria(estado, numero = 1) {
  const pedido = estado.pedidos.find((item) => item.numero === numero)
  return [
    `COZINHA, PEDIDO ${numero}`,
    `${dataHoraDoRegistro(pedido.registradoEm)}, WhatsApp/Balcão`,
    'Cliente: Maria',
    '',
    '2 x Marmita grande',
    '1 x Suco natural',
    'OBSERVAÇÃO: sem pimenta',
  ].join('\n')
}

/** Os textos que a comanda em texto nunca traz. */
function semValores(texto) {
  for (const proibido of [
    'R$',
    'Total',
    'Pagamento',
    'Dinheiro',
    'Recebido',
    'Troco',
    '98888',
    '(91)',
    LEMA,
  ]) {
    expect(texto).not.toContain(proibido)
  }
}

/** Registra pela tela um pedido e devolve a janela aberta. */
async function registrar(page, numero, { itens, ...dados }) {
  for (const [nome, vezes] of itens) await escolherItem(page, nome, vezes)
  await preencherPedido(page, dados)
  await registrarPedidoNaTela(page)
  const janela = janelaDoPedido(page, numero)
  await expect(janela).toBeVisible()
  return janela
}

/** Registra as requisições à API que saírem da tela a partir de agora. */
function registrarRequisicoes(page) {
  const feitas = []
  page.on('request', (requisicao) => {
    if (new URL(requisicao.url()).pathname.startsWith('/api/')) {
      feitas.push(`${requisicao.method()} ${requisicao.url()}`)
    }
  })
  return feitas
}

/** Espera a tela parar de pedir a lista e a relação depois de um registro. */
async function esperarSossego(page) {
  await expect(page.getByText('Carregando os pedidos do dia.')).toHaveCount(0)
  await page.waitForLoadState('networkidle')
}

const gravado = (estado) =>
  JSON.stringify({ dia: estado.dia, vendas: estado.vendas, pedidos: estado.pedidos })

const lerAreaDeTransferencia = (page) => page.evaluate(() => navigator.clipboard.readText())

/** Põe outro texto na área de transferência, para provar a cópia seguinte. */
const limparAreaDeTransferencia = (page) =>
  page.evaluate(() => navigator.clipboard.writeText('outro texto'))

/** Linha da lista `Pedidos de hoje` pelo número do pedido. */
function linhaDaLista(page, numero) {
  return page
    .getByRole('region', { name: 'Pedidos de hoje' })
    .getByRole('list', { name: 'Pedidos de hoje' })
    .getByRole('listitem')
    .filter({
      has: page.locator('.pedido-num', { hasText: new RegExp(`^Pedido ${numero}$`) }),
    })
}

const botaoDaLinha = (page, numero, nome) =>
  linhaDaLista(page, numero).getByRole('button', { name: nome, exact: true })

async function esperarLista(page, quantidade) {
  await expect(page.getByText('Carregando os pedidos do dia.')).toHaveCount(0)
  await expect(
    page
      .getByRole('region', { name: 'Pedidos de hoje' })
      .getByRole('list', { name: 'Pedidos de hoje' })
      .getByRole('listitem')
  ).toHaveCount(quantidade)
}

/** Abre a janela pela linha da lista e espera o pedido lido. */
async function abrirPelaLista(page, numero, nome = 'Reimprimir') {
  await expect(page.getByText('Carregando os pedidos do dia.')).toHaveCount(0)
  await botaoDaLinha(page, numero, nome).click()
  const janela = janelaDoPedido(page, numero)
  await expect(janela.getByRole('button', { name: 'Imprimir', exact: true })).toBeVisible()
  return janela
}

async function fechar(janela) {
  await janela.getByRole('button', { name: 'Fechar' }).click()
  await expect(janela).toHaveCount(0)
}

/** Troca o nome de um item pela aba Cardápio e volta à aba Pedidos. */
async function renomearNoCardapio(page, antigo, novo) {
  await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Itens do cardápio' })).toBeVisible()
  await expect(page.getByText('Carregando o cardápio...')).toHaveCount(0)
  const edicao = await abrirEdicao(page, antigo)
  await edicao.getByLabel('Nome').fill(novo)
  await edicao.getByRole('button', { name: 'Salvar' }).click()
  await expect(linhaDoItem(page, novo)).toBeVisible()
  await irParaPedidos(page)
}

/** Totais do painel e movimentações do dia, lidos pela aba Vendas do dia. */
async function painelEMovimentos(page) {
  await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
  await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
  const movimentacoes = page
    .getByRole('region', { name: 'Movimentações do dia' })
    .getByRole('listitem')
  await expect(movimentacoes).toHaveCount(1)
  const entradas = page
    .locator('.kpi')
    .filter({ has: page.getByText('Total de entradas', { exact: true }) })
  await expect
    .poll(async () => normalizar(await entradas.locator('.kpi-valor').innerText()))
    .toBe('R$ 64,00')
  const resultado = {
    painel: (await page.locator('.kpi').allInnerTexts()).map(normalizar),
    movimentos: (await movimentacoes.allInnerTexts()).map(normalizar),
  }
  await irParaPedidos(page)
  await esperarLista(page, 1)
  return resultado
}

/** Toca no botão da comanda, confere `Copiado` e devolve o texto copiado. */
async function copiarComanda(page, janela) {
  await limparAreaDeTransferencia(page)
  await botaoComanda(janela).click()
  await expect(botaoComanda(janela)).toHaveText('Copiado')
  return lerAreaDeTransferencia(page)
}

/**
 * Os botões da seção cabem na largura, com alvo de toque de pelo menos 44 px,
 * e nem a janela nem a página rolam na horizontal.
 */
async function botoesNaLargura(page, janela) {
  const larguraTela = await page.evaluate(() => window.innerWidth)
  for (const botao of await botoesDaSecao(janela).all()) {
    await botao.scrollIntoViewIfNeeded()
    const caixa = await botao.boundingBox()
    expect(caixa.x).toBeGreaterThanOrEqual(0)
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(larguraTela)
    expect(caixa.height).toBeGreaterThanOrEqual(44)
  }
  const sobra = await janela.evaluate((elemento) => ({
    janela: elemento.scrollWidth - elemento.clientWidth,
    acoes: (() => {
      const acoes = elemento.querySelector('.whats-acoes')
      return acoes.scrollWidth - acoes.clientWidth
    })(),
  }))
  expect(sobra.janela).toBeLessThanOrEqual(0)
  expect(sobra.acoes).toBeLessThanOrEqual(0)
  await semRolagemHorizontal(page)
}

/** Cenários 1 a 6 do guia rápido da spec 022, em computador e em largura de celular. */
export function testesComandaTexto({ celular = false } = {}) {
  test.describe('copiar a comanda em texto', () => {
    test.beforeEach(async ({ page }) => {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    })

    test('cenário 1: copiar a comanda com observação', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, PEDIDO_MARIA)
      await esperarSossego(page)
      const requisicoes = registrarRequisicoes(page)

      await expect(botoesDaSecao(janela)).toHaveText(['Copiar mensagem', ROTULO])
      await expect(botaoComanda(janela)).toHaveClass(/nao-imprimir/)

      const texto = await copiarComanda(page, janela)

      await expect(avisoDaComanda(janela)).toHaveText('Copiado')
      await expect(botaoComanda(janela)).toBeFocused()
      expect(texto).toBe(textoDaMaria(estado))
      expect(texto.split('\n')[1]).toMatch(/^\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}, WhatsApp\/Balcão$/)
      semValores(texto)
      await expect(botaoComanda(janela)).toHaveText(ROTULO, { timeout: 4000 })
      await expect(botaoComanda(janela)).toBeFocused()
      await expect(botoesDaSecao(janela).first()).toHaveText('Copiar mensagem')
      expect(requisicoes).toEqual([])
      if (celular) await botoesNaLargura(page, janela)
    })

    test('cenário 2: pedido sem observação, sem telefone e com um item', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, PEDIDO_ANA)

      await expect(secaoWhats(janela).getByText(SEM_TELEFONE)).toBeVisible()
      await expect(botaoComanda(janela)).toHaveText(ROTULO)

      const texto = await copiarComanda(page, janela)

      expect(texto).toBe(
        [
          'COZINHA, PEDIDO 1',
          `${dataHoraDoRegistro(estado.pedidos[0].registradoEm)}, iFood`,
          'Cliente: Ana',
          '',
          '1 x Suco natural',
        ].join('\n')
      )
      expect(texto).not.toContain('OBSERVAÇÃO')
      expect(texto.endsWith('\n')).toBe(false)
      semValores(texto)
      if (celular) await botoesNaLargura(page, janela)
    })

    test('cenário 3: copiar duas vezes não altera nada', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await fechar(await registrar(page, 1, PEDIDO_MARIA))
      await esperarLista(page, 1)
      const listaAntes = await linhaDaLista(page, 1).innerText()
      const painelAntes = await painelEMovimentos(page)
      const antes = gravado(estado)

      await irParaPedidos(page)
      const janela = await abrirPelaLista(page, 1)
      const requisicoes = registrarRequisicoes(page)
      await botaoComanda(janela).click()
      await expect(botaoComanda(janela)).toHaveText('Copiado')
      await page.waitForTimeout(1000)
      await botaoComanda(janela).click()
      await page.waitForTimeout(1300)
      await expect(botaoComanda(janela)).toHaveText('Copiado')
      await expect(botaoComanda(janela)).toHaveText(ROTULO, { timeout: 4000 })
      expect(await lerAreaDeTransferencia(page)).toBe(textoDaMaria(estado))
      expect(requisicoes).toEqual([])
      expect(gravado(estado)).toBe(antes)
      await fechar(janela)

      expect(await linhaDaLista(page, 1).innerText()).toBe(listaAntes)
      expect(await painelEMovimentos(page)).toEqual(painelAntes)
      expect(gravado(estado)).toBe(antes)
      if (celular) await semRolagemHorizontal(page)
    })

    test('cenário 4: o mesmo texto pela reimpressão e pelo WhatsApp da lista', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, PEDIDO_MARIA)
      const guardado = await copiarComanda(page, janela)
      expect(guardado).toBe(textoDaMaria(estado))
      await fechar(janela)

      await renomearNoCardapio(page, 'Marmita grande', 'Marmita G')
      await esperarLista(page, 1)

      const reimpressa = await abrirPelaLista(page, 1)
      expect(await copiarComanda(page, reimpressa)).toBe(guardado)
      await fechar(reimpressa)

      const pelaLista = await abrirPelaLista(page, 1, 'WhatsApp')
      const texto = await copiarComanda(page, pelaLista)
      expect(texto).toBe(guardado)
      expect(texto).toContain('2 x Marmita grande')
      expect(texto).not.toContain('Marmita G\n')
      if (celular) await botoesNaLargura(page, pelaLista)
    })

    test('cenário 5: cancelado, carregando e falha de leitura, sem o botão', async ({ page }) => {
      let leitura = 'normal'
      let liberar
      const segurar = new Promise((resolver) => {
        liberar = resolver
      })
      await prepararApi(page, {
        itensCardapio: cardapioDoGuia(),
        responderLeituraPedido: async ({ rota }) => {
          if (leitura === 'reter') await segurar
          if (leitura === 'falhar') {
            await rota.abort('failed')
            return 'abortada'
          }
          return null
        },
      })
      await abrirPedidos(page)
      await fechar(await registrar(page, 1, PEDIDO_MARIA))
      await fechar(await registrar(page, 2, PEDIDO_ANA))
      await esperarLista(page, 2)

      // Passos 1 e 2: o pedido 2 cancelado pela lista não oferece a cópia.
      await botaoDaLinha(page, 2, 'Cancelar pedido').click()
      await botaoDaLinha(page, 2, 'Confirmar cancelamento').click()
      await expect(linhaDaLista(page, 2).getByText('Cancelado', { exact: true })).toBeVisible()
      const cancelada = await abrirPelaLista(page, 2)
      await expect(cancelada.getByText('Pedido cancelado')).toBeVisible()
      await expect(secaoWhats(cancelada)).toHaveCount(0)
      await expect(cancelada.getByRole('button', { name: ROTULO })).toHaveCount(0)
      if (celular) await semRolagemHorizontal(page)
      await fechar(cancelada)

      // Passo 3: enquanto o pedido carrega e quando a leitura falha, não há o botão.
      leitura = 'reter'
      await botaoDaLinha(page, 1, 'Reimprimir').click()
      const carregando = janelaDoPedido(page, 1)
      await expect(carregando.getByText('Carregando o pedido.')).toBeVisible()
      await expect(carregando.getByRole('button', { name: ROTULO })).toHaveCount(0)
      leitura = 'normal'
      liberar()
      await expect(carregando.getByRole('button', { name: ROTULO })).toBeVisible()
      await fechar(carregando)

      leitura = 'falhar'
      await botaoDaLinha(page, 1, 'Reimprimir').click()
      const falha = janelaDoPedido(page, 1)
      await expect(falha.getByRole('alert')).toHaveText('Não foi possível carregar o pedido.')
      await expect(falha.getByRole('button', { name: ROTULO })).toHaveCount(0)
      await fechar(falha)
    })

    test('cenário 6: janela fechada durante o aviso e reaberta com o rótulo', async ({ page }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, PEDIDO_MARIA)

      await botaoComanda(janela).click()
      await expect(botaoComanda(janela)).toHaveText('Copiado')
      await fechar(janela)

      const reaberta = await abrirPelaLista(page, 1)
      await expect(botaoComanda(reaberta)).toHaveText(ROTULO)
      await page.waitForTimeout(2200)
      await expect(botaoComanda(reaberta)).toHaveText(ROTULO)
      if (celular) await botoesNaLargura(page, reaberta)
    })
  })
}

/**
 * Troca a área de transferência e o `execCommand` antes de a página abrir.
 * `area`: `ausente` remove `navigator.clipboard`; `recusada` mantém, com a
 * escrita sempre recusada. `execCommand('copy')` registra o campo em foco e
 * devolve `window.__copiaAceita`, que o teste muda.
 */
async function trocarAreaDeTransferencia(page, area) {
  await page.addInitScript((modo) => {
    if (modo === 'ausente') {
      Object.defineProperty(Navigator.prototype, 'clipboard', {
        configurable: true,
        get: () => undefined,
      })
    } else {
      Object.defineProperty(Navigator.prototype, 'clipboard', {
        configurable: true,
        get: () => ({ writeText: () => Promise.reject(new Error('negado')) }),
      })
    }
    window.__copias = []
    window.__copiaAceita = true
    const original = document.execCommand.bind(document)
    document.execCommand = (comando, ...resto) => {
      if (comando !== 'copy') return original(comando, ...resto)
      const campo = document.activeElement
      window.__copias.push({
        valor: campo?.value ?? null,
        somenteLeitura: Boolean(campo?.readOnly),
        naJanela: Boolean(campo?.closest?.('[role="dialog"]')),
        selecionado: campo ? campo.selectionEnd - campo.selectionStart : 0,
      })
      return window.__copiaAceita
    }
  }, area)
}

const copiasFeitas = (page) => page.evaluate(() => window.__copias)

/** Foco atual: o texto do elemento e se ele está dentro da janela. */
const focoAtual = (page) =>
  page.evaluate(() => ({
    texto: document.activeElement?.textContent ?? '',
    naJanela: Boolean(document.activeElement?.closest('[role="dialog"]')),
  }))

/** Cenários 7 e 8 do guia rápido da spec 022, em computador e em largura de celular. */
export function testesComandaTextoFalha({ celular = false } = {}) {
  test.describe('copiar a comanda sem a área de transferência', () => {
    for (const area of ['ausente', 'recusada']) {
      test(`cenário 7: área de transferência ${area}, cópia pelo modo alternativo`, async ({
        page,
      }) => {
        await trocarAreaDeTransferencia(page, area)
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        const janela = await registrar(page, 1, PEDIDO_MARIA)
        await esperarSossego(page)
        const requisicoes = registrarRequisicoes(page)

        await botaoComanda(janela).click()

        await expect(botaoComanda(janela)).toHaveText('Copiado')
        await expect(avisoDaComanda(janela)).toHaveText('Copiado')
        const copias = await copiasFeitas(page)
        expect(copias).toHaveLength(1)
        expect(copias[0]).toEqual({
          valor: textoDaMaria(estado),
          somenteLeitura: true,
          naJanela: true,
          selecionado: textoDaMaria(estado).length,
        })
        await expect(botaoComanda(janela)).toBeFocused()
        expect(await focoAtual(page)).toEqual({ texto: 'Copiado', naJanela: true })
        await expect(janela.locator('textarea')).toHaveCount(0)
        await expect(botaoComanda(janela)).toHaveText(ROTULO, { timeout: 4000 })
        expect(requisicoes).toEqual([])
        if (celular) await botoesNaLargura(page, janela)
      })
    }

    test('cenário 8: cópia impossível avisa e deixa tentar de novo', async ({ page }) => {
      await trocarAreaDeTransferencia(page, 'ausente')
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, PEDIDO_MARIA)
      await esperarSossego(page)
      const antes = gravado(estado)
      const requisicoes = registrarRequisicoes(page)
      await page.evaluate(() => {
        window.__copiaAceita = false
      })

      await botaoComanda(janela).click()

      await expect(botaoComanda(janela)).toHaveText('Não foi possível copiar')
      await expect(avisoDaComanda(janela)).toHaveText('Não foi possível copiar')
      await expect(botaoComanda(janela)).toBeEnabled()
      await expect(botaoComanda(janela)).toBeFocused()
      await expect(botaoComanda(janela)).toHaveText(ROTULO, { timeout: 4000 })

      await botaoComanda(janela).click()
      await expect(botaoComanda(janela)).toHaveText('Não foi possível copiar')
      expect(await copiasFeitas(page)).toHaveLength(2)
      await expect(botaoComanda(janela)).toHaveText(ROTULO, { timeout: 4000 })

      expect(requisicoes).toEqual([])
      expect(gravado(estado)).toBe(antes)
      if (celular) await botoesNaLargura(page, janela)
    })
  })
}
