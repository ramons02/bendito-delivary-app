import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { abrirEdicao, linhaDoItem, semRolagemHorizontal } from '../apoio/cardapio.js'
import {
  abrirPedidos,
  cardapioDoGuia,
  escolherItem,
  fecharJanelaDoPedido,
  formularioPedido,
  irParaPedidos,
  janelaDoPedido,
  preencherPedido,
  registrarPedidoNaTela,
} from '../apoio/pedido.js'
import { impressoes, registrarImpressoes, terminarImpressao } from './cupom.js'

const AMBOS = 'Imprimir cupom e comanda'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim()

/** 80 mm em pixels CSS, a 96 por polegada. */
const OITENTA_MM = (80 * 96) / 25.4

/** Confere que os trechos aparecem no texto, nesta ordem. */
function emOrdem(texto, trechos) {
  let desde = 0
  for (const trecho of trechos) {
    const posicao = texto.indexOf(trecho, desde)
    expect(posicao, `"${trecho}" depois da posição ${desde} em: ${texto}`).toBeGreaterThanOrEqual(0)
    desde = posicao + trecho.length
  }
}

/** Data e hora recortadas do registro gravado na simulação. */
function dataHoraDoRegistro(registradoEm) {
  const [data, resto] = registradoEm.split('T')
  const [ano, mes, dia] = data.split('-')
  return `${dia}/${mes}/${ano} às ${resto.slice(0, 5)}`
}

const aba = (janela, nome) => janela.getByRole('tab', { name: nome, exact: true })
const botaoImprimir = (janela) => janela.getByRole('button', { name: 'Imprimir', exact: true })
const botaoAmbos = (janela) => janela.getByRole('button', { name: AMBOS, exact: true })

/**
 * Texto da comanda como está no documento, sem a caixa alta do estilo, com um
 * espaço entre os pedaços de texto.
 */
async function textoDaComanda(janela) {
  const pedacos = await janela.locator('.comanda').evaluate((elemento) => {
    const caminhante = document.createTreeWalker(elemento, NodeFilter.SHOW_TEXT)
    const textos = []
    while (caminhante.nextNode()) textos.push(caminhante.currentNode.textContent)
    return textos
  })
  return normalizar(pedacos.join(' '))
}

/** Elemento com o foco, pelo papel, pelo texto e pela janela em que está. */
function focoAtual(page) {
  return page.evaluate(() => {
    const ativo = document.activeElement
    return {
      papel: ativo?.getAttribute('role') ?? ativo?.tagName.toLowerCase(),
      texto: ativo?.textContent ?? '',
      naJanela: Boolean(ativo?.closest('[role="dialog"]')),
    }
  })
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

function botaoDaLinha(page, numero, nome) {
  return linhaDaLista(page, numero).getByRole('button', { name: nome, exact: true })
}

async function reimprimir(page, numero) {
  await expect(page.getByText('Carregando os pedidos do dia.')).toHaveCount(0)
  await botaoDaLinha(page, numero, 'Reimprimir').click()
  const janela = janelaDoPedido(page, numero)
  await expect(aba(janela, 'Cupom')).toBeVisible()
  return janela
}

/** Cenário 1 do guia: 2 Marmita grande e 1 Suco natural, Ana Souza, em PIX, com observação. */
async function registrarCenario1(page) {
  await escolherItem(page, 'Marmita grande', 2)
  await escolherItem(page, 'Suco natural')
  await preencherPedido(page, {
    cliente: 'Ana Souza',
    telefone: '(91) 98888-7777',
    canal: 'Telefone',
    forma: 'PIX',
    observacao: 'sem pimenta',
  })
  await registrarPedidoNaTela(page)
}

/** Cenário 2 do guia: 12 Suco natural para Bruno, iFood, em dinheiro com R$ 100,00. */
async function registrarCenario2(page) {
  await escolherItem(page, 'Suco natural', 12)
  await preencherPedido(page, { cliente: 'Bruno', canal: 'iFood', forma: 'Dinheiro' })
  await page.getByRole('button', { name: 'R$ 100,00' }).click()
  await registrarPedidoNaTela(page)
}

const NOME_LONGO = 'Marmita executiva de frango grelhado com arroz integral feijão e salada'

/** Cardápio do guia com um item de nome longo e, se pedido, 13 itens a mais. */
function cardapioDaComanda({ longo = false, quinze = false } = {}) {
  const itens = cardapioDoGuia()
  if (longo) itens.push({ id: 7, nome: NOME_LONGO, preco: '32.00', ativo: true })
  if (quinze) {
    for (let indice = 0; indice < 13; indice += 1) {
      itens.push({
        id: 100 + indice,
        nome: `Prato número ${String(indice + 1).padStart(2, '0')} da casa`,
        preco: `${10 + indice}.00`,
        ativo: true,
      })
    }
  }
  return itens
}

/** Os textos que a comanda nunca traz. */
function semValores(texto, extras = []) {
  for (const proibido of [
    'R$',
    'Total',
    'Pagamento',
    'Bendito Fogão',
    'Feito no dia, feito com amor!',
    ...extras,
  ]) {
    expect(texto).not.toContain(proibido)
  }
}

/** Confere que a comanda cabe na janela e que os textos quebram dentro dela. */
async function comandaDentroDaLargura(page, janela) {
  const medidas = await janela.evaluate((elemento) => {
    const comanda = elemento.querySelector('.comanda')
    const caixa = comanda.getBoundingClientRect()
    const dentro = [...comanda.querySelectorAll('*')].every((filho) => {
      const medida = filho.getBoundingClientRect()
      return medida.left >= caixa.left - 1 && medida.right <= caixa.right + 1
    })
    return {
      dentro,
      comandaSobra: comanda.scrollWidth - comanda.clientWidth,
      janelaSobra: elemento.scrollWidth - elemento.clientWidth,
      larguraJanela: elemento.getBoundingClientRect().width,
      larguraTela: window.innerWidth,
    }
  })
  expect(medidas.dentro).toBe(true)
  expect(medidas.comandaSobra).toBeLessThanOrEqual(0)
  expect(medidas.janelaSobra).toBeLessThanOrEqual(0)
  expect(medidas.larguraJanela).toBeLessThanOrEqual(medidas.larguraTela)
  await semRolagemHorizontal(page)
}

/** O seletor e os três botões ficam dentro da largura da tela. */
async function controlesNaLargura(page, janela) {
  const larguraTela = await page.evaluate(() => window.innerWidth)
  for (const controle of [
    janela.getByRole('tablist', { name: 'Modelo de impressão' }),
    janela.getByRole('button', { name: 'Fechar' }),
    botaoAmbos(janela),
    botaoImprimir(janela),
  ]) {
    await controle.scrollIntoViewIfNeeded()
    const caixa = await controle.boundingBox()
    expect(caixa.x).toBeGreaterThanOrEqual(0)
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(larguraTela)
  }
}

/**
 * Cenários 1, 2 e 3 do guia rápido da comanda da cozinha e, em largura de
 * celular, o cenário 1 e o passo 3 do cenário 2.
 */
export function testesComanda({ celular = false } = {}) {
  test.describe('comanda da cozinha na janela do pedido', () => {
    test('cenário 1: ver a comanda e voltar ao cupom', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await registrarCenario1(page)
      const janela = janelaDoPedido(page, 1)

      await expect(aba(janela, 'Cupom')).toHaveAttribute('aria-selected', 'true')
      await expect(janela.locator('.cupom')).toBeVisible()
      await expect(janela.locator('.comanda')).toHaveCount(0)
      expect(normalizar(await janela.locator('.cupom').innerText())).toContain('2 x Marmita grande')
      if (celular) await controlesNaLargura(page, janela)

      await aba(janela, 'Comanda da cozinha').click()

      await expect(janela.locator('.cupom')).toHaveCount(0)
      await expect(janela.locator('.comanda')).toBeVisible()
      const texto = await textoDaComanda(janela)
      emOrdem(texto, [
        'Cozinha',
        'Pedido 1',
        dataHoraDoRegistro(estado.pedidos[0].registradoEm),
        'Telefone',
        'Cliente: Ana Souza',
        '2',
        'Marmita grande',
        '1',
        'Suco natural',
        'Observação',
        'sem pimenta',
      ])
      expect(texto).toMatch(/\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/)
      semValores(texto, ['PIX', '98888', 'Pedido cancelado'])
      if (celular) {
        await comandaDentroDaLargura(page, janela)
        await controlesNaLargura(page, janela)
      }

      await aba(janela, 'Cupom').click()

      await expect(janela.locator('.comanda')).toHaveCount(0)
      await expect(janela.locator('.cupom')).toBeVisible()
    })

    if (!celular) {
      test('cenário 2: comanda sem observação e em dinheiro', async ({ page }) => {
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await registrarCenario2(page)
        const janela = janelaDoPedido(page, 1)

        await aba(janela, 'Comanda da cozinha').click()

        const linhas = janela.locator('.comanda-itens li')
        await expect(linhas).toHaveCount(1)
        await expect(linhas.locator('.comanda-qtd')).toHaveText('12')
        await expect(linhas.locator('.comanda-nome')).toHaveText('Suco natural')
        await expect(janela.locator('.comanda-obs')).toHaveCount(0)
        semValores(await textoDaComanda(janela), ['Observação', 'Recebido', 'Troco', 'Dinheiro'])
      })

      test('cenário 3: seletor no teclado, Tab preso e reabertura em Cupom', async ({ page }) => {
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await registrarCenario1(page)
        const janela = janelaDoPedido(page, 1)
        await expect(aba(janela, 'Cupom')).toHaveAttribute('aria-selected', 'true')
        await expect(botaoImprimir(janela)).toBeFocused()
        const requisicoes = registrarRequisicoes(page)

        await page.keyboard.press('Tab')
        await expect(aba(janela, 'Cupom')).toBeFocused()
        await page.keyboard.press('ArrowRight')
        await expect(aba(janela, 'Comanda da cozinha')).toBeFocused()
        await expect(aba(janela, 'Comanda da cozinha')).toHaveAttribute('aria-selected', 'true')
        await expect(janela.locator('.comanda')).toBeVisible()
        await expect(janela.locator('.cupom')).toHaveCount(0)
        await page.keyboard.press('ArrowLeft')
        await expect(aba(janela, 'Cupom')).toBeFocused()
        await expect(janela.locator('.cupom')).toBeVisible()
        await page.keyboard.press('End')
        await expect(aba(janela, 'Comanda da cozinha')).toBeFocused()
        await expect(janela.locator('.comanda')).toBeVisible()
        await page.keyboard.press('Home')
        await expect(aba(janela, 'Cupom')).toBeFocused()
        await expect(janela.locator('.cupom')).toBeVisible()

        const vistos = []
        for (let vez = 0; vez < 16; vez += 1) {
          await page.keyboard.press('Tab')
          const foco = await focoAtual(page)
          expect(foco.naJanela).toBe(true)
          vistos.push(`${foco.papel} ${normalizar(foco.texto)}`.trim())
        }
        // A seção WhatsApp (spec 021), com Copiar comanda em texto (spec 022), fica entre a
        // área do modelo e os botões.
        const volta = [
          'input',
          'a Abrir no WhatsApp',
          'button Copiar mensagem',
          'button Copiar comanda em texto',
          'button Fechar',
          `button ${AMBOS}`,
          'button Imprimir',
          'tab Cupom',
        ]
        expect(vistos).toEqual([...volta, ...volta])
        for (let vez = 0; vez < 4; vez += 1) {
          await page.keyboard.press('Shift+Tab')
          expect((await focoAtual(page)).naJanela).toBe(true)
        }
        expect(requisicoes).toEqual([])

        await aba(janela, 'Comanda da cozinha').click()
        await janela.getByRole('button', { name: 'Fechar' }).click()
        await expect(janela).toHaveCount(0)
        const reaberta = await reimprimir(page, 1)
        await expect(aba(reaberta, 'Cupom')).toHaveAttribute('aria-selected', 'true')
        await expect(reaberta.locator('.cupom')).toBeVisible()
        await expect(reaberta.locator('.comanda')).toHaveCount(0)
      })
    }

    if (celular) {
      test('cenário 2, passo 3: textos longos quebram dentro da comanda', async ({ page }) => {
        const cliente = 'Maria Aparecida dos Santos Albuquerque de Nazaré Ferreira Lim'.slice(0, 60)
        const observacao =
          'sem pimenta, sem cebola, trocar o arroz por salada verde e mandar talheres descartáveis ok'.padEnd(
            100,
            '.'
          )
        expect([...cliente]).toHaveLength(60)
        expect([...observacao]).toHaveLength(100)
        await prepararApi(page, { itensCardapio: cardapioDaComanda({ longo: true }) })
        await abrirPedidos(page)
        await escolherItem(page, NOME_LONGO)
        await escolherItem(page, 'Suco natural')
        await preencherPedido(page, { cliente, observacao })
        await registrarPedidoNaTela(page)
        const janela = janelaDoPedido(page, 1)

        await aba(janela, 'Comanda da cozinha').click()

        const texto = await textoDaComanda(janela)
        expect(texto).toContain(`Cliente: ${cliente}`)
        expect(texto).toContain(NOME_LONGO)
        expect(texto).toContain(observacao)
        await comandaDentroDaLargura(page, janela)
        await controlesNaLargura(page, janela)
        await botaoImprimir(janela).scrollIntoViewIfNeeded()
        await expect(botaoImprimir(janela)).toBeInViewport()
        await semRolagemHorizontal(page)
      })
    }
  })
}

/**
 * Mídia de impressão: só os modelos pedidos aparecem, em 80 mm, fundo branco e
 * texto preto, sem seletor, botões, cabeçalho, abas, formulário nem lista.
 */
async function conferirPapel(page, janela, { cupom, comanda }) {
  await page.emulateMedia({ media: 'print' })
  const fundo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(fundo).toBe('rgb(255, 255, 255)')
  await expect(page.locator('header.cabecalho')).toBeHidden()
  await expect(page.getByRole('navigation', { name: 'Seções' })).toBeHidden()
  await expect(formularioPedido(page)).toBeHidden()
  await expect(page.getByRole('region', { name: 'Pedidos de hoje' })).toBeHidden()
  await expect(janela.getByRole('tablist')).toBeHidden()
  await expect(page.locator('button:visible')).toHaveCount(0)
  await expect(page.locator('[role="tab"]:visible')).toHaveCount(0)
  for (const [classe, mostrado] of [
    ['.cupom', cupom],
    ['.comanda', comanda],
  ]) {
    const modelo = janela.locator(classe)
    if (!mostrado) {
      await expect(modelo).toHaveCount(0)
      continue
    }
    await expect(modelo).toBeVisible()
    const medidas = await modelo.evaluate((elemento) => {
      const estilo = getComputedStyle(elemento)
      return {
        largura: elemento.getBoundingClientRect().width,
        cor: estilo.color,
        fundo: estilo.backgroundColor,
        quebra: estilo.breakBefore,
        fundoDaJanela: getComputedStyle(elemento.closest('.cupom-fundo')).backgroundColor,
      }
    })
    expect(Math.abs(medidas.largura - OITENTA_MM)).toBeLessThan(1)
    expect(medidas.cor).toBe('rgb(0, 0, 0)')
    expect(medidas.fundo).toBe('rgb(255, 255, 255)')
    expect(medidas.fundoDaJanela).toBe('rgba(0, 0, 0, 0)')
    if (classe === '.comanda') expect(medidas.quebra).toBe(cupom ? 'page' : 'auto')
  }
  if (comanda) {
    const bordas = await janela.locator('.comanda').evaluate((elemento) =>
      ['.comanda-topo', '.comanda-itens', '.comanda-obs']
        .map((seletor) => elemento.querySelector(seletor))
        .filter(Boolean)
        .map((parte) => {
          const estilo = getComputedStyle(parte)
          return [estilo.borderBottomColor, estilo.borderTopColor].filter(
            (_cor, indice) =>
              Number.parseFloat(indice === 0 ? estilo.borderBottomWidth : estilo.borderTopWidth) > 0
          )
        })
        .flat()
    )
    expect(bordas.length).toBeGreaterThan(0)
    for (const cor of bordas) expect(cor).toBe('rgb(0, 0, 0)')
  }
  if (cupom && comanda) {
    const ordem = await janela.evaluate((elemento) => {
      const area = elemento.querySelector('[role="tabpanel"]')
      return [...area.children].map((filho) => filho.className)
    })
    expect(ordem).toEqual(['cupom', 'comanda'])
  }
}

/**
 * Cenários 4, 5 e 6 do guia rápido: `Imprimir` leva ao papel o modelo
 * escolhido; `Imprimir cupom e comanda` leva o cupom e, depois de uma quebra
 * de página, a comanda; nada é gravado nem pedido ao servidor.
 */
export function testesImpressaoComanda({ celular = false } = {}) {
  test.describe('imprimir a comanda', () => {
    test('cenário 4: Imprimir leva ao papel o modelo escolhido', async ({ page }) => {
      await registrarImpressoes(page)
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await registrarCenario1(page)
      const janela = janelaDoPedido(page, 1)
      await aba(janela, 'Comanda da cozinha').click()

      await botaoImprimir(janela).click()

      expect(await impressoes(page)).toEqual(['pedido'])
      await expect(botaoImprimir(janela)).toBeFocused()
      await conferirPapel(page, janela, { cupom: false, comanda: true })
      if (celular) await semRolagemHorizontal(page)
      await terminarImpressao(page)
      await expect(page.locator('body')).not.toHaveAttribute('data-imprimir')
      await expect(aba(janela, 'Comanda da cozinha')).toHaveAttribute('aria-selected', 'true')
      await expect(janela.locator('.comanda')).toBeVisible()
      // A mídia de impressão emulada esconde o botão e tira o foco dele; na
      // impressão de verdade a tela não muda, então o fim é conferido sem ela.
      await botaoImprimir(janela).click()
      await terminarImpressao(page)
      await expect(botaoImprimir(janela)).toBeFocused()
      expect(await impressoes(page)).toEqual(['pedido', 'pedido'])

      await aba(janela, 'Cupom').click()
      await botaoImprimir(janela).click()

      expect(await impressoes(page)).toEqual(['pedido', 'pedido', 'pedido'])
      await conferirPapel(page, janela, { cupom: true, comanda: false })
      await terminarImpressao(page)
      await expect(janela).toBeVisible()
    })

    for (const [inicial, mostrado] of [
      ['Cupom', '.cupom'],
      ['Comanda da cozinha', '.comanda'],
    ]) {
      test(`cenário 5: Imprimir cupom e comanda com ${inicial} escolhido`, async ({ page }) => {
        await registrarImpressoes(page)
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await registrarCenario1(page)
        const janela = janelaDoPedido(page, 1)
        await aba(janela, inicial).click()

        await botaoAmbos(janela).click()

        expect(await impressoes(page)).toEqual(['ambos'])
        await expect(botaoAmbos(janela)).toBeFocused()
        await conferirPapel(page, janela, { cupom: true, comanda: true })
        if (celular) await semRolagemHorizontal(page)
        await terminarImpressao(page)
        await expect(page.locator('body')).not.toHaveAttribute('data-imprimir')
        await expect(janela.locator('[role="tabpanel"] > *')).toHaveCount(1)
        await expect(janela.locator(mostrado)).toBeVisible()
        await expect(aba(janela, inicial)).toHaveAttribute('aria-selected', 'true')
        await expect(janela).toBeVisible()

        // Sem a mídia emulada, que tira o foco do botão escondido no papel.
        await botaoAmbos(janela).click()
        await expect(janela.locator('[role="tabpanel"] > *')).toHaveCount(2)
        await terminarImpressao(page)
        await expect(janela.locator('[role="tabpanel"] > *')).toHaveCount(1)
        await expect(janela.locator(mostrado)).toBeVisible()
        await expect(botaoAmbos(janela)).toBeFocused()
        expect(await impressoes(page)).toEqual(['ambos', 'ambos'])
      })
    }

    test('cenário 5, passo 3: o pedido de 15 itens sai inteiro no cupom e na comanda', async ({
      page,
    }) => {
      await registrarImpressoes(page)
      const cardapio = cardapioDaComanda({ quinze: true }).filter((item) => item.ativo)
      const quinze = [
        ...cardapio.filter((item) => ['Marmita grande', 'Suco natural'].includes(item.nome)),
        ...cardapio.filter((item) => item.id >= 100),
      ]
      expect(quinze).toHaveLength(15)
      await prepararApi(page, { itensCardapio: cardapio })
      await abrirPedidos(page)
      for (const item of quinze) await escolherItem(page, item.nome)
      await preencherPedido(page)
      await registrarPedidoNaTela(page)
      const janela = janelaDoPedido(page, 1)

      await botaoAmbos(janela).click()
      await conferirPapel(page, janela, { cupom: true, comanda: true })

      for (const seletor of ['.cupom-itens li', '.comanda-itens li']) {
        const linhas = janela.locator(seletor)
        await expect(linhas).toHaveCount(15)
        for (const linha of await linhas.all()) await expect(linha).toBeVisible()
      }
      const corte = await janela.evaluate(
        (elemento) => elemento.scrollHeight - elemento.clientHeight
      )
      expect(corte).toBeLessThanOrEqual(0)
      const comanda = await textoDaComanda(janela)
      for (const item of quinze) expect(comanda).toContain(item.nome)
      await terminarImpressao(page)

      await aba(janela, 'Comanda da cozinha').click()
      await botaoImprimir(janela).click()
      await conferirPapel(page, janela, { cupom: false, comanda: true })
      await expect(janela.locator('.comanda-itens li')).toHaveCount(15)
      await terminarImpressao(page)
    })

    if (!celular) {
      test('cenário 6: imprimir não grava nada nem chama a API', async ({ page }) => {
        await registrarImpressoes(page)
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await registrarCenario1(page)
        await fecharJanelaDoPedido(page, 1)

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
        const painelAntes = (await page.locator('.kpi').allInnerTexts()).map(normalizar)
        const movimentosAntes = (await movimentacoes.allInnerTexts()).map(normalizar)
        const gravadoAntes = JSON.stringify({
          dia: estado.dia,
          vendas: estado.vendas,
          pedidos: estado.pedidos,
        })

        await irParaPedidos(page)
        const janela = await reimprimir(page, 1)
        await expect(botaoImprimir(janela)).toBeFocused()
        const requisicoes = registrarRequisicoes(page)
        for (let vez = 0; vez < 3; vez += 1) {
          await aba(janela, 'Comanda da cozinha').click()
          await botaoImprimir(janela).click()
          await terminarImpressao(page)
          await aba(janela, 'Cupom').click()
          await botaoAmbos(janela).click()
          await terminarImpressao(page)
        }
        expect(requisicoes).toEqual([])
        expect(await impressoes(page)).toEqual([
          'pedido',
          'ambos',
          'pedido',
          'ambos',
          'pedido',
          'ambos',
        ])
        await janela.getByRole('button', { name: 'Fechar' }).click()

        await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
        await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
        await expect(movimentacoes).toHaveCount(1)
        await expect
          .poll(async () => (await page.locator('.kpi').allInnerTexts()).map(normalizar))
          .toEqual(painelAntes)
        expect((await movimentacoes.allInnerTexts()).map(normalizar)).toEqual(movimentosAntes)
        expect(
          JSON.stringify({ dia: estado.dia, vendas: estado.vendas, pedidos: estado.pedidos })
        ).toBe(gravadoAntes)
      })
    }
  })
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

/**
 * Cenário 7 do guia rápido: a comanda reimpressa pela lista é igual à do
 * registro, com o nome gravado do item, e o pedido cancelado traz a marca.
 */
export function testesComandaReimprimir({ celular = false } = {}) {
  test.describe('reimprimir a comanda', () => {
    test('cenário 7: comanda igual à do registro e cancelado com a marca', async ({ page }) => {
      await registrarImpressoes(page)
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)

      await escolherItem(page, 'Suco natural')
      await preencherPedido(page, { cliente: 'Carla' })
      await registrarPedidoNaTela(page)
      await fecharJanelaDoPedido(page, 1)

      await registrarCenario1(page)
      const segunda = janelaDoPedido(page, 2)
      await aba(segunda, 'Comanda da cozinha').click()
      const doRegistro = await textoDaComanda(segunda)
      expect(doRegistro).toContain('Marmita grande')
      await segunda.getByRole('button', { name: 'Fechar' }).click()
      await expect(segunda).toHaveCount(0)

      await escolherItem(page, 'Marmita pequena')
      await preencherPedido(page, { cliente: 'Davi' })
      await registrarPedidoNaTela(page)
      await fecharJanelaDoPedido(page, 3)

      await renomearNoCardapio(page, 'Marmita grande', 'Marmita G')
      expect(estado.cardapio.itens.find((item) => item.id === 1).nome).toBe('Marmita G')

      const reimpressa = await reimprimir(page, 2)
      await aba(reimpressa, 'Comanda da cozinha').click()
      expect(await textoDaComanda(reimpressa)).toBe(doRegistro)
      await expect(reimpressa.locator('.comanda-nome').first()).toHaveText('Marmita grande')
      if (celular) await comandaDentroDaLargura(page, reimpressa)
      await reimpressa.getByRole('button', { name: 'Fechar' }).click()
      await expect(reimpressa).toHaveCount(0)

      await botaoDaLinha(page, 3, 'Cancelar pedido').click()
      await botaoDaLinha(page, 3, 'Confirmar cancelamento').click()
      await expect(linhaDaLista(page, 3).getByText('Cancelado', { exact: true })).toBeVisible()
      const cancelada = await reimprimir(page, 3)
      await expect(cancelada.locator('.cupom')).toContainText('Pedido cancelado')
      await aba(cancelada, 'Comanda da cozinha').click()
      const texto = await textoDaComanda(cancelada)
      emOrdem(texto, ['Cozinha', 'Pedido 3', 'Pedido cancelado', 'Cliente: Davi'])
      await expect(botaoImprimir(cancelada)).toBeEnabled()
      await expect(botaoAmbos(cancelada)).toBeEnabled()
      if (celular) {
        await comandaDentroDaLargura(page, cancelada)
        await controlesNaLargura(page, cancelada)
      }

      await botaoImprimir(cancelada).click()
      await terminarImpressao(page)
      await botaoAmbos(cancelada).click()
      expect(await impressoes(page)).toEqual(['pedido', 'ambos'])
      await terminarImpressao(page)
      if (celular) await semRolagemHorizontal(page)
    })
  })
}
