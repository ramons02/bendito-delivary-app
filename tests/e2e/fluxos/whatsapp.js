import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { semRolagemHorizontal } from '../apoio/cardapio.js'
import {
  abrirPedidos,
  cancelamentoSimulado,
  cardapioDoGuia,
  escolherItem,
  janelaDoPedido,
  preencherPedido,
  registrarPedidoNaTela,
  registrarPedidoSimulado,
} from '../apoio/pedido.js'
import { registrarImpressoes, terminarImpressao } from './cupom.js'

/**
 * Seção `WhatsApp` da janela do pedido (spec 021) e o botão `WhatsApp` da
 * lista `Pedidos de hoje` (cenário 14 do guia rápido da spec 017). O link
 * `wa.me` nunca chega ao WhatsApp de verdade: a rota do endereço é atendida
 * por uma página vazia, e o teste confere o endereço da aba aberta.
 */

const LEMA = 'Feito no dia, feito com amor!'
const SEM_TELEFONE = 'Este pedido não tem telefone. Copie a mensagem e cole na conversa.'

/** Troca só o espaço não separável, sem mexer nas quebras de linha. */
const semNbsp = (texto) => texto.replace(/ /g, ' ')

const secaoWhats = (janela) => janela.getByRole('region', { name: 'WhatsApp' })
const opcao = (janela, nome) => janela.getByRole('radio', { name: nome, exact: true })
const linkAbrir = (janela) => janela.getByRole('link', { name: 'Abrir no WhatsApp' })
// O primeiro botão da seção é `Copiar mensagem`; o segundo, `Copiar comanda em texto` (spec 022).
const botaoCopiar = (janela) => secaoWhats(janela).getByRole('button').first()
const botaoCopiarComanda = (janela) => secaoWhats(janela).getByRole('button').nth(1)
// Cada botão de cópia tem a sua região de aviso; a primeira é a de `Copiar mensagem`.
const avisoDaMensagem = (secao) => secao.getByRole('status').first()
const previaDe = async (janela) => semNbsp(await janela.locator('.whats-previa').textContent())

/** Página vazia no lugar do WhatsApp, para nenhum teste abrir a conversa de verdade. */
async function interceptarWhatsApp(page) {
  await page.context().route('https://wa.me/**', (rota) =>
    rota.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>wa</title>',
    })
  )
}

/** Permite ler e escrever a área de transferência na origem do app. */
async function permitirAreaDeTransferencia(page) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
}

const lerAreaDeTransferencia = (page) => page.evaluate(() => navigator.clipboard.readText())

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

/** Texto do link `wa.me` decodificado, e o telefone do endereço. */
function partesDoLink(endereco) {
  const url = new URL(endereco)
  return { origem: `${url.origin}${url.pathname}`, texto: url.searchParams.get('text') }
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

/** Cenário 1 do guia: Maria, 2 Marmita grande e 1 Suco natural, em dinheiro, com telefone. */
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

const RECEBIDO_MARIA = (numero) =>
  [
    `Olá, Maria! Recebemos o seu pedido ${numero} no Bendito Fogão.`,
    '',
    '2 x Marmita grande',
    '1 x Suco natural',
    'Observação: sem pimenta',
    '',
    'Total: R$ 64,00',
    'Pagamento: Dinheiro',
    '',
    LEMA,
  ].join('\n')

const ENTREGA = (cliente, numero) =>
  `Olá, ${cliente}! O seu pedido ${numero} do Bendito Fogão saiu para entrega. Bom apetite!\n\n${LEMA}`

const RETIRADA = (cliente, numero) =>
  `Olá, ${cliente}! O seu pedido ${numero} do Bendito Fogão está pronto para retirada no balcão.\n\n${LEMA}`

/** O link leva o texto da prévia, para o telefone dado. */
async function linkConfere(janela, digitos) {
  const endereco = await linkAbrir(janela).getAttribute('href')
  expect(endereco.startsWith(`https://wa.me/55${digitos}?text=`)).toBe(true)
  expect(partesDoLink(endereco).texto).toBe(await previaDe(janela))
  return endereco
}

/** Os controles da seção cabem na largura e têm alvo de toque de pelo menos 44 px. */
async function controlesDaSecaoNaLargura(page, janela) {
  const larguraTela = await page.evaluate(() => window.innerWidth)
  const controles = [
    ...(await secaoWhats(janela).locator('.whats-opcao').all()),
    ...(await linkAbrir(janela).all()),
    botaoCopiar(janela),
    botaoCopiarComanda(janela),
  ]
  for (const controle of controles) {
    await controle.scrollIntoViewIfNeeded()
    const caixa = await controle.boundingBox()
    expect(caixa.x).toBeGreaterThanOrEqual(0)
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(larguraTela)
    expect(caixa.height).toBeGreaterThanOrEqual(44)
  }
  const sobra = await janela.evaluate((elemento) => {
    const previa = elemento.querySelector('.whats-previa')
    return {
      previa: previa.scrollWidth - previa.clientWidth,
      janela: elemento.scrollWidth - elemento.clientWidth,
    }
  })
  expect(sobra.previa).toBeLessThanOrEqual(0)
  expect(sobra.janela).toBeLessThanOrEqual(0)
  await semRolagemHorizontal(page)
}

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

async function reimprimir(page, numero) {
  await botaoDaLinha(page, numero, 'Reimprimir').click()
  const janela = janelaDoPedido(page, numero)
  await expect(janela.getByRole('button', { name: 'Imprimir', exact: true })).toBeVisible()
  return janela
}

async function fechar(janela) {
  await janela.getByRole('button', { name: 'Fechar' }).click()
  await expect(janela).toHaveCount(0)
}

/** Abre o link pelo toque e confere a aba nova, interceptada, com o endereço do link. */
async function abrirNoWhatsApp(page, janela) {
  const endereco = await linkAbrir(janela).getAttribute('href')
  const [aba] = await Promise.all([page.waitForEvent('popup'), linkAbrir(janela).click()])
  await aba.waitForLoadState()
  const aberta = partesDoLink(aba.url())
  const esperada = partesDoLink(endereco)
  expect(aberta).toEqual(esperada)
  await aba.close()
  await expect(janela).toBeVisible()
  return aberta
}

/**
 * Cenários 1 a 6 e 8 do guia rápido da spec 021, em computador; em largura de
 * celular, os cenários 1, 3, 4 e 9.
 */
export function testesWhatsAppPedido({ celular = false } = {}) {
  test.describe('WhatsApp na janela do pedido', () => {
    test.beforeEach(async ({ page }) => {
      await interceptarWhatsApp(page)
      await permitirAreaDeTransferencia(page)
    })

    test('cenário 1: pedido recebido com telefone, link e outra aba', async ({ page }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, PEDIDO_MARIA)
      await esperarSossego(page)
      const requisicoes = registrarRequisicoes(page)

      const secao = secaoWhats(janela)
      await expect(secao).toBeVisible()
      const ordem = await janela.evaluate((elemento) => {
        const area = elemento.querySelector('[role="tabpanel"]')
        const whats = elemento.querySelector('.whats')
        const acoes = elemento.querySelector('.acoes')
        const segue = Node.DOCUMENT_POSITION_FOLLOWING
        return {
          depoisDoCupom: Boolean(area.compareDocumentPosition(whats) & segue),
          antesDosBotoes: Boolean(whats.compareDocumentPosition(acoes) & segue),
        }
      })
      expect(ordem).toEqual({ depoisDoCupom: true, antesDosBotoes: true })
      await expect(opcao(janela, 'Pedido recebido')).toBeChecked()
      const previa = await previaDe(janela)
      expect(previa).toBe(RECEBIDO_MARIA(1))
      for (const proibido of ['Recebido', 'Troco', 'R$ 28,00', 'WhatsApp/Balcão']) {
        expect(previa).not.toContain(proibido)
      }

      await expect(secao.getByText('Cliente: (91) 98888-7777')).toBeVisible()
      await expect(linkAbrir(janela)).toHaveAttribute('target', '_blank')
      await expect(linkAbrir(janela)).toHaveAttribute('rel', /noopener/)
      await linkConfere(janela, '91988887777')

      await abrirNoWhatsApp(page, janela)
      await expect(janela).toBeVisible()
      expect(requisicoes).toEqual([])
      if (celular) await controlesDaSecaoNaLargura(page, janela)
    })

    if (!celular) {
      test('cenário 2: sem observação, em PIX, com telefone fixo', async ({ page }) => {
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        const janela = await registrar(page, 1, {
          itens: [['Marmita pequena', 1]],
          cliente: 'Bruno',
          telefone: '(91) 3333-4444',
          canal: 'Telefone',
          forma: 'PIX',
        })

        const linhas = (await previaDe(janela)).split('\n')
        expect(linhas.slice(2)).toEqual([
          '1 x Marmita pequena',
          '',
          'Total: R$ 20,00',
          'Pagamento: PIX',
          '',
          LEMA,
        ])
        expect(linhas.join('\n')).not.toContain('Observação')
        await expect(secaoWhats(janela).getByText('Cliente: (91) 3333-4444')).toBeVisible()
        await linkConfere(janela, '9133334444')
      })
    }

    test('cenário 3: saiu para entrega, pronto para retirada, teclado e reabertura', async ({
      page,
    }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, PEDIDO_MARIA)
      await esperarSossego(page)
      const requisicoes = registrarRequisicoes(page)

      await opcao(janela, 'Saiu para entrega').click()
      await expect(opcao(janela, 'Saiu para entrega')).toBeChecked()
      expect(await previaDe(janela)).toBe(ENTREGA('Maria', 1))
      expect(await previaDe(janela)).not.toContain('R$')
      await linkConfere(janela, '91988887777')

      await opcao(janela, 'Pronto para retirada').click()
      expect(await previaDe(janela)).toBe(RETIRADA('Maria', 1))
      await linkConfere(janela, '91988887777')

      await opcao(janela, 'Pronto para retirada').focus()
      await page.keyboard.press('ArrowLeft')
      await expect(opcao(janela, 'Saiu para entrega')).toBeChecked()
      await expect(opcao(janela, 'Saiu para entrega')).toBeFocused()
      expect(await previaDe(janela)).toBe(ENTREGA('Maria', 1))
      await page.keyboard.press('ArrowLeft')
      await expect(opcao(janela, 'Pedido recebido')).toBeChecked()
      expect(await previaDe(janela)).toBe(RECEBIDO_MARIA(1))
      await page.keyboard.press('ArrowRight')
      await expect(opcao(janela, 'Saiu para entrega')).toBeChecked()
      expect(requisicoes).toEqual([])

      await fechar(janela)
      const reaberta = await reimprimir(page, 1)
      await expect(opcao(reaberta, 'Pedido recebido')).toBeChecked()
      expect(await previaDe(reaberta)).toBe(RECEBIDO_MARIA(1))
      if (celular) await controlesDaSecaoNaLargura(page, reaberta)
    })

    test('cenário 4: pedido sem telefone e a cópia', async ({ page }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      const janela = await registrar(page, 1, {
        itens: [['Suco natural', 1]],
        cliente: 'Carla',
        canal: 'iFood',
        forma: 'PIX',
      })
      await esperarSossego(page)
      const requisicoes = registrarRequisicoes(page)
      const secao = secaoWhats(janela)

      await expect(secao.getByText(SEM_TELEFONE)).toBeVisible()
      await expect(linkAbrir(janela)).toHaveCount(0)
      await expect(botaoCopiar(janela)).toHaveText('Copiar mensagem')
      await expect(botaoCopiarComanda(janela)).toHaveText('Copiar comanda em texto')

      await botaoCopiar(janela).click()
      await expect(botaoCopiar(janela)).toHaveText('Copiado')
      await expect(avisoDaMensagem(secao)).toHaveText('Copiado')
      await expect(botaoCopiar(janela)).toBeFocused()
      expect(await lerAreaDeTransferencia(page)).toBe(await previaDe(janela))
      await expect(botaoCopiar(janela)).toHaveText('Copiar mensagem', { timeout: 4000 })

      if (!celular) {
        // Passo 4: trocar a mensagem volta o rótulo na hora, e a cópia nova leva o texto novo.
        await botaoCopiar(janela).click()
        await expect(botaoCopiar(janela)).toHaveText('Copiado')
        await opcao(janela, 'Saiu para entrega').click()
        await expect(botaoCopiar(janela)).toHaveText('Copiar mensagem', { timeout: 500 })
        await botaoCopiar(janela).click()
        await expect(botaoCopiar(janela)).toHaveText('Copiado')
        expect(await lerAreaDeTransferencia(page)).toBe(ENTREGA('Carla', 1))
        await expect(botaoCopiar(janela)).toHaveText('Copiar mensagem', { timeout: 4000 })

        // Passo 5: dois toques com um segundo entre eles; Copiado fica até 2 s depois do segundo.
        await botaoCopiar(janela).click()
        await expect(botaoCopiar(janela)).toHaveText('Copiado')
        await page.waitForTimeout(1000)
        await botaoCopiar(janela).click()
        await page.waitForTimeout(1300)
        await expect(botaoCopiar(janela)).toHaveText('Copiado')
        await expect(botaoCopiar(janela)).toHaveText('Copiar mensagem', { timeout: 4000 })

        // Passo 6: a área de transferência e a alternativa falham.
        await page.evaluate(() => {
          Object.defineProperty(navigator.clipboard, 'writeText', {
            configurable: true,
            value: () => Promise.reject(new Error('negado')),
          })
          document.execCommand = () => false
        })
        const antes = await previaDe(janela)
        await botaoCopiar(janela).click()
        await expect(botaoCopiar(janela)).toHaveText('Não foi possível copiar')
        await expect(avisoDaMensagem(secao)).toHaveText('Não foi possível copiar')
        expect(await previaDe(janela)).toBe(antes)
        await expect(botaoCopiar(janela)).toHaveText('Copiar mensagem', { timeout: 4000 })
      }
      expect(requisicoes).toEqual([])
      await fechar(janela)

      // Passo 7: o pedido com telefone também tem Copiar mensagem.
      const comTelefone = await registrar(page, 2, PEDIDO_MARIA)
      await expect(linkAbrir(comTelefone)).toBeVisible()
      await expect(botaoCopiar(comTelefone)).toHaveText('Copiar mensagem')
      if (celular) await controlesDaSecaoNaLargura(page, comTelefone)
    })

    if (!celular) {
      test('cenário 5: nada muda no pedido nem no caixa', async ({ page }) => {
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        const janela = await registrar(page, 1, PEDIDO_MARIA)
        await esperarSossego(page)
        const antes = JSON.stringify({
          dia: estado.dia,
          vendas: estado.vendas,
          pedidos: estado.pedidos,
        })
        const requisicoes = registrarRequisicoes(page)

        await opcao(janela, 'Saiu para entrega').click()
        await opcao(janela, 'Pronto para retirada').click()
        await opcao(janela, 'Pedido recebido').click()
        await botaoCopiar(janela).click()
        await expect(botaoCopiar(janela)).toHaveText('Copiado')
        await abrirNoWhatsApp(page, janela)

        expect(requisicoes).toEqual([])
        expect(
          JSON.stringify({ dia: estado.dia, vendas: estado.vendas, pedidos: estado.pedidos })
        ).toBe(antes)
        const guardado = await page.evaluate(() =>
          [localStorage, sessionStorage].flatMap((area) =>
            Object.keys(area).map((chave) => `${chave}=${area.getItem(chave)}`)
          )
        )
        for (const valor of guardado) {
          expect(valor).not.toContain('Recebemos')
          expect(valor).not.toContain(LEMA)
        }
      })

      test('cenário 6: pedido cancelado não oferece mensagens', async ({ page }) => {
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await fechar(await registrar(page, 1, PEDIDO_MARIA))
        await fechar(await registrar(page, 2, { ...PEDIDO_MARIA, cliente: 'Bruno' }))
        await esperarLista(page, 2)

        // Passo 1: cancela o pedido 1 pela lista e reabre.
        await botaoDaLinha(page, 1, 'Cancelar pedido').click()
        await botaoDaLinha(page, 1, 'Confirmar cancelamento').click()
        await expect(linhaDaLista(page, 1).getByText('Cancelado', { exact: true })).toBeVisible()
        const cancelada = await reimprimir(page, 1)
        await expect(cancelada.getByText('Pedido cancelado')).toBeVisible()
        await expect(secaoWhats(cancelada)).toHaveCount(0)
        await expect(linkAbrir(cancelada)).toHaveCount(0)
        await expect(cancelada.getByRole('button', { name: 'Copiar mensagem' })).toHaveCount(0)
        await fechar(cancelada)

        // Passo 2: a linha cancelada não tem WhatsApp.
        await expect(botaoDaLinha(page, 1, 'WhatsApp')).toHaveCount(0)
        await expect(botaoDaLinha(page, 2, 'WhatsApp')).toBeVisible()

        // Passo 3: com a janela do pedido 2 aberta, ele é cancelado em outro lugar.
        const aberta = await reimprimir(page, 2)
        await expect(secaoWhats(aberta)).toBeVisible()
        const segundo = estado.pedidos.find((pedido) => pedido.numero === 2)
        expect(cancelamentoSimulado(estado, '17', String(segundo.id)).status).toBe(200)
        await opcao(aberta, 'Saiu para entrega').click()
        await expect(secaoWhats(aberta)).toBeVisible()
        await expect(linkAbrir(aberta)).toBeVisible()
        await fechar(aberta)
        const relida = await reimprimir(page, 2)
        await expect(relida.getByText('Pedido cancelado')).toBeVisible()
        await expect(secaoWhats(relida)).toHaveCount(0)
      })

      test('cenário 8: caracteres especiais e textos longos', async ({ page }) => {
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        const observacao = '100% sem "cebola"? + farofa'
        const janela = await registrar(page, 1, {
          itens: [['Marmita grande', 1]],
          cliente: 'Zé & Cia #1',
          telefone: '(91) 98888-7777',
          canal: 'WhatsApp/Balcão',
          forma: 'PIX',
          observacao,
        })

        const endereco = await linkConfere(janela, '91988887777')
        const texto = partesDoLink(endereco).texto
        expect(texto).toContain('Olá, Zé & Cia #1!')
        expect(texto).toContain(`Observação: ${observacao}`)
        await fechar(janela)

        const cliente = 'Maria Aparecida dos Santos Albuquerque de Nazaré Ferreira Lim'.slice(0, 60)
        // Com uma palavra longa, para conferir a quebra dentro da prévia.
        const longa = `sem pimenta, ${'trocaroarrozporsaladaverde'.repeat(4)}`.slice(0, 100)
        expect([...cliente]).toHaveLength(60)
        expect([...longa]).toHaveLength(100)
        const comprida = await registrar(page, 2, {
          itens: [['Suco natural', 1]],
          cliente,
          telefone: '(91) 98888-7777',
          canal: 'iFood',
          forma: 'PIX',
          observacao: longa,
        })
        expect(await previaDe(comprida)).toContain(`Observação: ${longa}`)
        await controlesDaSecaoNaLargura(page, comprida)
      })
    }

    if (celular) {
      test('cenário 9: celular e impressão', async ({ page }) => {
        await registrarImpressoes(page)
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        const janela = await registrar(page, 1, PEDIDO_MARIA)
        await controlesDaSecaoNaLargura(page, janela)

        await janela.getByRole('button', { name: 'Imprimir', exact: true }).click()
        await page.emulateMedia({ media: 'print' })
        await expect(secaoWhats(janela)).toBeHidden()
        await expect(janela.locator('.cupom')).toBeVisible()
        await terminarImpressao(page)
        await expect(secaoWhats(janela)).toBeVisible()
      })
    }
  })
}

/** Corpo do registro na simulação, com telefone. */
function corpoComTelefone({ cliente, telefone, itens }) {
  const precos = Object.fromEntries(cardapioDoGuia().map((item) => [item.id, Number(item.preco)]))
  const total = itens.reduce((soma, [id, quantidade]) => soma + precos[id] * quantidade, 0)
  return {
    cliente,
    telefone,
    itens: itens.map(([itemCardapioId, quantidade]) => ({ itemCardapioId, quantidade })),
    total: total.toFixed(2),
    canal: 'WHATSAPP_BALCAO',
    formaPagamento: 'PIX',
    valorRecebido: null,
  }
}

/** Três pedidos gravados antes de a tela abrir; o 2 é cancelado. */
function semearPedidos(estado) {
  const pedidos = [
    { cliente: 'Ana', telefone: '91988887777', itens: [[1, 2]] },
    { cliente: 'Bruno', telefone: '9133334444', itens: [[2, 1]] },
    { cliente: 'Carla', telefone: '91977776666', itens: [[3, 1]] },
  ]
  pedidos.forEach((pedido, indice) => {
    const resposta = registrarPedidoSimulado(
      estado,
      String(estado.dia.id),
      corpoComTelefone(pedido),
      () => `2026-12-02T11:1${indice}:00-03:00`
    )
    expect(resposta.status).toBe(201)
  })
  const segundo = estado.pedidos.find((pedido) => pedido.numero === 2)
  expect(cancelamentoSimulado(estado, String(estado.dia.id), String(segundo.id)).status).toBe(200)
}

/**
 * Cenário 7 do guia rápido da spec 021 e cenário 14 do guia rápido da spec 017:
 * o botão `WhatsApp` da linha, em computador e em largura de celular.
 */
export function testesWhatsAppLista({ celular = false } = {}) {
  test.describe('WhatsApp pela lista de pedidos', () => {
    test.beforeEach(async ({ page }) => {
      await interceptarWhatsApp(page)
    })

    test('cenário 7: abre a janela nas mensagens, com o foco nelas, e volta à linha', async ({
      page,
    }) => {
      let liberar
      const segurar = new Promise((resolver) => {
        liberar = resolver
      })
      let reter = true
      const estado = await prepararApi(page, {
        itensCardapio: cardapioDoGuia(),
        responderLeituraPedido: async () => {
          if (reter) await segurar
          return null
        },
      })
      semearPedidos(estado)
      await abrirPedidos(page)
      await esperarLista(page, 3)

      // Cenário 14 da spec 017: a linha ativa tem WhatsApp, a cancelada não.
      await expect(botaoDaLinha(page, 3, 'WhatsApp')).toBeVisible()
      await expect(botaoDaLinha(page, 1, 'WhatsApp')).toBeVisible()
      await expect(botaoDaLinha(page, 2, 'WhatsApp')).toHaveCount(0)

      const origem = botaoDaLinha(page, 3, 'WhatsApp')
      await origem.click()
      const janela = janelaDoPedido(page, 3)
      await expect(janela.getByText('Carregando o pedido.')).toBeVisible()
      await expect(janela.getByRole('button', { name: 'Fechar' })).toBeFocused()

      reter = false
      liberar()
      await expect(secaoWhats(janela)).toBeVisible()
      await expect(opcao(janela, 'Pedido recebido')).toBeFocused()
      await expect(opcao(janela, 'Pedido recebido')).toBeChecked()
      expect(await previaDe(janela)).toContain('Olá, Carla! Recebemos o seu pedido 3')
      await expect(secaoWhats(janela).getByText('Cliente: (91) 97777-6666')).toBeVisible()
      await linkConfere(janela, '91977776666')
      if (celular) {
        await expect(opcao(janela, 'Pedido recebido')).toBeInViewport()
        await controlesDaSecaoNaLargura(page, janela)
      }

      await fechar(janela)
      await expect(origem).toBeFocused()

      // Passo 3: Reimprimir mantém o foco da spec 016, em Imprimir.
      await botaoDaLinha(page, 3, 'Reimprimir').click()
      const reimpressa = janelaDoPedido(page, 3)
      await expect(reimpressa.getByRole('button', { name: 'Imprimir', exact: true })).toBeFocused()
      await fechar(reimpressa)
      if (celular) await semRolagemHorizontal(page)
    })
  })
}
