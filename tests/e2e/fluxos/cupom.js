import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { semRolagemHorizontal } from '../apoio/cardapio.js'
import {
  abrirPedidos,
  cardapioDoGuia,
  escolherItem,
  formularioPedido,
  janelaDoPedido,
  listaDeEscolha,
  nomesDoPedido,
  preencherPedido,
  registrarPedidoNaTela,
} from '../apoio/pedido.js'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim()

/** Texto do cupom da janela, normalizado. */
async function textoDoCupom(janela) {
  return normalizar(await janela.locator('.cupom').innerText())
}

/** Confere que os trechos aparecem no texto, nesta ordem. */
function emOrdem(texto, trechos) {
  let desde = 0
  for (const trecho of trechos) {
    const posicao = texto.indexOf(trecho, desde)
    expect(posicao, `"${trecho}" depois da posição ${desde} em: ${texto}`).toBeGreaterThanOrEqual(0)
    desde = posicao + trecho.length
  }
}

/** Data e hora do cupom recortadas do registro gravado na simulação. */
function dataHoraDoRegistro(registradoEm) {
  const [data, resto] = registradoEm.split('T')
  const [ano, mes, dia] = data.split('-')
  return `${dia}/${mes}/${ano} às ${resto.slice(0, 5)}`
}

/** Cenário 1: 2 Marmita grande e 1 Suco natural, em dinheiro, com observação. */
async function registrarCenario1(page, { cliente = 'Maria', observacao = 'sem pimenta' } = {}) {
  await escolherItem(page, 'Marmita grande', 2)
  await escolherItem(page, 'Suco natural')
  await preencherPedido(page, {
    cliente,
    canal: 'WhatsApp/Balcão',
    forma: 'Dinheiro',
    observacao,
  })
  await page.getByRole('button', { name: 'R$ 100,00' }).click()
  await registrarPedidoNaTela(page)
}

/** Botão `Imprimir` da janela, pelo nome exato. */
function botaoImprimir(janela) {
  return janela.getByRole('button', { name: 'Imprimir', exact: true })
}

/** Elemento com o foco, descrito pelo texto e pela janela em que está. */
function focoAtual(page) {
  return page.evaluate(() => {
    const ativo = document.activeElement
    return {
      texto: ativo?.textContent ?? '',
      naJanela: Boolean(ativo?.closest('[role="dialog"]')),
    }
  })
}

/**
 * Cenários 1, 2 e 3 do guia rápido da HU-016 (cupom ao registrar e fechar a
 * janela) e, em largura de celular, o passo 2 do cenário 10: a janela cabe sem
 * rolagem horizontal, rola na vertical, e textos longos quebram no cupom.
 */
export function testesCupomRegistro({ celular = false } = {}) {
  test.describe('cupom ao registrar o pedido', () => {
    test('cenário 1: cupom em dinheiro com troco e observação', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)

      await registrarCenario1(page)

      const janela = janelaDoPedido(page, 1)
      await expect(janela).toBeVisible()
      await expect(janela).toHaveAttribute('aria-modal', 'true')
      await expect(botaoImprimir(janela)).toBeFocused()
      const texto = await textoDoCupom(janela)
      emOrdem(texto, [
        'Bendito Fogão',
        'Marmitaria delivery',
        'Pedido 1',
        dataHoraDoRegistro(estado.pedidos[0].registradoEm),
        'Cliente: Maria',
        '2 x Marmita grande',
        'R$ 56,00',
        'R$ 28,00 cada',
        '1 x Suco natural',
        'R$ 8,00',
        'R$ 8,00 cada',
        'Total',
        'R$ 64,00',
        'Canal',
        'WhatsApp/Balcão',
        'Pagamento',
        'Dinheiro',
        'Recebido',
        'R$ 100,00',
        'Troco',
        'R$ 36,00',
        'Observação: sem pimenta',
        'Feito no dia, feito com amor!',
      ])
      expect(texto).toMatch(/\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/)
      expect(texto).not.toContain('Pedido cancelado')
      await expect(page.getByText('Pedido 1 registrado.')).toHaveCount(0)
      expect(estado.leiturasPedido).toHaveLength(0)
      if (celular) await semRolagemHorizontal(page)
    })

    if (!celular) {
      test('cenário 1: o cupom não mostra o telefone', async ({ page }) => {
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await escolherItem(page, 'Marmita grande')
        await preencherPedido(page, { telefone: '(91) 98888-7777' })
        await registrarPedidoNaTela(page)

        const texto = await textoDoCupom(janelaDoPedido(page, 1))
        expect(texto).not.toMatch(/98888|91988887777/)
      })

      test('cenário 2: cupom sem dinheiro, sem observação, e troco zero', async ({ page }) => {
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await escolherItem(page, 'Suco natural')
        await preencherPedido(page, { cliente: 'Ana', canal: 'iFood', forma: 'PIX' })
        await registrarPedidoNaTela(page)

        const janela = janelaDoPedido(page, 1)
        const texto = await textoDoCupom(janela)
        emOrdem(texto, ['1 x Suco natural', 'R$ 8,00', 'R$ 8,00 cada', 'Pagamento', 'PIX'])
        expect(texto).not.toContain('Recebido')
        expect(texto).not.toContain('Troco')
        expect(texto).not.toContain('Observação:')
        await janela.getByRole('button', { name: 'Fechar' }).click()

        await escolherItem(page, 'Feijão tropeiro')
        await preencherPedido(page, { cliente: 'Rui', forma: 'Dinheiro' })
        await page.getByRole('button', { name: 'Valor exato' }).click()
        await registrarPedidoNaTela(page)

        emOrdem(await textoDoCupom(janelaDoPedido(page, 2)), [
          'Recebido',
          'R$ 15,00',
          'Troco',
          'R$ 0,00',
        ])
      })
    }

    test('cenário 3: fechar por Fechar e por Esc, sem fechar ao tocar fora', async ({ page }) => {
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await page.getByLabel('Buscar item').fill('marmita')
      await escolherItem(page, 'Marmita grande')
      await preencherPedido(page)
      await registrarPedidoNaTela(page)
      const janela = janelaDoPedido(page, 1)
      await expect(janela).toBeVisible()

      // Toque fora da janela, no canto do fundo escurecido.
      await page.mouse.click(4, 4)
      await expect(janela).toBeVisible()

      await janela.getByRole('button', { name: 'Fechar' }).click()
      await expect(janela).toHaveCount(0)
      expect(await nomesDoPedido(page)).toEqual([])
      await expect(page.getByLabel('Buscar item')).toHaveValue('')
      await expect(page.getByLabel('Nome do cliente')).toHaveValue('')
      await expect(
        formularioPedido(page).getByRole('button', { name: 'Registrar pedido' })
      ).toBeFocused()

      await escolherItem(page, 'Suco natural')
      await preencherPedido(page, { cliente: 'Bia' })
      await registrarPedidoNaTela(page)
      const segunda = janelaDoPedido(page, 2)
      await expect(segunda).toBeVisible()

      for (let vez = 0; vez < 6; vez += 1) {
        await page.keyboard.press('Tab')
        expect((await focoAtual(page)).naJanela).toBe(true)
      }
      for (let vez = 0; vez < 3; vez += 1) {
        await page.keyboard.press('Shift+Tab')
        expect((await focoAtual(page)).naJanela).toBe(true)
      }

      await page.keyboard.press('Escape')
      await expect(segunda).toHaveCount(0)
      await expect(
        formularioPedido(page).getByRole('button', { name: 'Registrar pedido' })
      ).toBeFocused()
      await expect(listaDeEscolha(page)).toBeVisible()
      if (celular) await semRolagemHorizontal(page)
    })

    if (celular) {
      test('cenário 10, passo 2: cabe na largura, rola na vertical e quebra textos longos', async ({
        page,
      }) => {
        const cliente = 'Maria Aparecida dos Santos Albuquerque de Nazaré Ferreira Lim'.slice(0, 60)
        const observacao =
          'sem pimenta, sem cebola, trocar o arroz por salada verde e mandar talheres descartáveis ok'.padEnd(
            100,
            '.'
          )
        expect([...cliente]).toHaveLength(60)
        expect([...observacao]).toHaveLength(100)
        await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        for (const nome of ['Marmita pequena', 'Refrigerante lata']) {
          await escolherItem(page, nome)
        }

        await registrarCenario1(page, { cliente, observacao })

        const janela = janelaDoPedido(page, 1)
        await expect(janela).toBeVisible()
        await semRolagemHorizontal(page)
        const medidas = await janela.evaluate((elemento) => {
          const cupom = elemento.querySelector('.cupom')
          const caixa = cupom.getBoundingClientRect()
          const dentro = [...cupom.querySelectorAll('*')].every((filho) => {
            const medida = filho.getBoundingClientRect()
            return medida.left >= caixa.left - 1 && medida.right <= caixa.right + 1
          })
          return {
            dentro,
            cupomSobra: cupom.scrollWidth - cupom.clientWidth,
            janelaSobra: elemento.scrollWidth - elemento.clientWidth,
            larguraJanela: elemento.getBoundingClientRect().width,
            larguraTela: window.innerWidth,
            rolagem: getComputedStyle(elemento).overflowY,
            altura: elemento.scrollHeight,
            visivel: elemento.clientHeight,
          }
        })
        expect(medidas.dentro).toBe(true)
        expect(medidas.cupomSobra).toBeLessThanOrEqual(0)
        expect(medidas.janelaSobra).toBeLessThanOrEqual(0)
        expect(medidas.larguraJanela).toBeLessThanOrEqual(medidas.larguraTela)
        expect(['auto', 'scroll']).toContain(medidas.rolagem)
        expect(medidas.altura).toBeGreaterThan(medidas.visivel)

        const texto = await textoDoCupom(janela)
        expect(texto).toContain(`Cliente: ${cliente}`)
        expect(texto).toContain(`Observação: ${observacao}`)

        await janela.getByText('Feito no dia, feito com amor!').scrollIntoViewIfNeeded()
        await expect(janela.getByText('Feito no dia, feito com amor!')).toBeInViewport()
        await botaoImprimir(janela).scrollIntoViewIfNeeded()
        await expect(botaoImprimir(janela)).toBeInViewport()
        await semRolagemHorizontal(page)
      })
    }
  })
}

/** Troca `window.print` por um registro do modo marcado no body a cada chamada. */
export async function registrarImpressoes(page) {
  await page.addInitScript(() => {
    window.__impressoes = []
    window.print = () => {
      window.__impressoes.push(document.body.dataset.imprimir ?? null)
    }
  })
}

export const impressoes = (page) => page.evaluate(() => window.__impressoes)

/** Fim da impressão, como o navegador avisa ao fechar a janela de impressão. */
export async function terminarImpressao(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: 'screen' })
}

/** 80 mm em pixels CSS, a 96 por polegada. */
const OITENTA_MM = (80 * 96) / 25.4

/** Cardápio com 15 itens ativos, para o pedido longo do passo 4 do cenário 4. */
function cardapioLongo() {
  return Array.from({ length: 15 }, (_, indice) => ({
    id: 100 + indice,
    nome: `Prato número ${String(indice + 1).padStart(2, '0')} da casa`,
    preco: `${10 + indice}.00`,
    ativo: true,
  }))
}

/** Confere a mídia de impressão do modo pedido: só o cupom, em 80 mm e fundo branco. */
async function conferirPapel(page, janela) {
  await page.emulateMedia({ media: 'print' })
  const fundo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(fundo).toBe('rgb(255, 255, 255)')
  await expect(page.locator('header.cabecalho')).toBeHidden()
  await expect(page.getByRole('navigation', { name: 'Seções' })).toBeHidden()
  await expect(formularioPedido(page)).toBeHidden()
  await expect(page.getByRole('region', { name: 'Itens do cardápio' })).toBeHidden()
  await expect(page.locator('button:visible')).toHaveCount(0)
  const cupom = janela.locator('.cupom')
  await expect(cupom).toBeVisible()
  const medidas = await cupom.evaluate((elemento) => {
    const estilo = getComputedStyle(elemento)
    const fundoDaJanela = getComputedStyle(elemento.closest('.cupom-fundo')).backgroundColor
    return {
      largura: elemento.getBoundingClientRect().width,
      cor: estilo.color,
      fundo: estilo.backgroundColor,
      fundoDaJanela,
      posicao: getComputedStyle(elemento.closest('.cupom-fundo')).position,
    }
  })
  expect(Math.abs(medidas.largura - OITENTA_MM)).toBeLessThan(1)
  expect(medidas.cor).toBe('rgb(0, 0, 0)')
  expect(medidas.fundo).toBe('rgb(255, 255, 255)')
  expect(medidas.fundoDaJanela).toBe('rgba(0, 0, 0, 0)')
  expect(medidas.posicao).toBe('static')
}

/**
 * Cenários 4 e 5 do guia rápido da HU-016: `Imprimir` chama a impressão no
 * modo `pedido`; na mídia de impressão só o cupom aparece, em 80 mm e fundo
 * branco; a janela continua aberta depois do `afterprint`; imprimir não grava
 * nada; e o pedido de 15 itens sai inteiro.
 */
export function testesImpressaoPedido({ celular = false } = {}) {
  test.describe('imprimir o cupom', () => {
    test('cenário 4: só o cupom no papel, e a janela fica aberta depois', async ({ page }) => {
      await registrarImpressoes(page)
      await prepararApi(page, { itensCardapio: cardapioDoGuia() })
      await abrirPedidos(page)
      await registrarCenario1(page)
      const janela = janelaDoPedido(page, 1)

      await botaoImprimir(janela).click()

      expect(await impressoes(page)).toEqual(['pedido'])
      await conferirPapel(page, janela)
      if (celular) await semRolagemHorizontal(page)

      await terminarImpressao(page)
      await expect(page.locator('body')).not.toHaveAttribute('data-imprimir')
      await expect(janela).toBeVisible()
      await expect(janela.getByRole('button', { name: 'Fechar' })).toBeVisible()
      await botaoImprimir(janela).click()
      expect(await impressoes(page)).toEqual(['pedido', 'pedido'])
      await terminarImpressao(page)
      await expect(janela).toBeVisible()
    })

    test('cenário 4, passo 4: o pedido de 15 itens sai inteiro', async ({ page }) => {
      await registrarImpressoes(page)
      const cardapio = cardapioLongo()
      await prepararApi(page, { itensCardapio: cardapio })
      await abrirPedidos(page)
      for (const item of cardapio) await escolherItem(page, item.nome)
      await preencherPedido(page)
      await registrarPedidoNaTela(page)
      const janela = janelaDoPedido(page, 1)

      await botaoImprimir(janela).click()
      await conferirPapel(page, janela)

      const linhas = janela.locator('.cupom-itens li')
      await expect(linhas).toHaveCount(15)
      for (const linha of await linhas.all()) await expect(linha).toBeVisible()
      const corte = await janela.evaluate((elemento) => {
        const modal = elemento.closest('.modal-cupom') ?? elemento
        return modal.scrollHeight - modal.clientHeight
      })
      expect(corte).toBeLessThanOrEqual(0)
      const texto = await textoDoCupom(janela)
      for (const item of cardapio) expect(texto).toContain(`1 x ${item.nome}`)
      await terminarImpressao(page)
    })

    if (!celular) {
      test('cenário 5: imprimir três vezes não grava nada', async ({ page }) => {
        await registrarImpressoes(page)
        const estado = await prepararApi(page, { itensCardapio: cardapioDoGuia() })
        await abrirPedidos(page)
        await registrarCenario1(page)
        const janela = janelaDoPedido(page, 1)
        await expect(janela).toBeVisible()
        const antes = JSON.stringify({
          dia: estado.dia,
          vendas: estado.vendas,
          pedidos: estado.pedidos,
        })
        const escritas = []
        page.on('request', (requisicao) => {
          if (requisicao.method() !== 'GET') {
            escritas.push(`${requisicao.method()} ${requisicao.url()}`)
          }
        })

        for (let vez = 0; vez < 3; vez += 1) {
          await botaoImprimir(janela).click()
          await terminarImpressao(page)
        }

        expect(await impressoes(page)).toEqual(['pedido', 'pedido', 'pedido'])
        expect(escritas).toEqual([])
        expect(estado.tentativasPedido).toHaveLength(1)
        expect(estado.leiturasPedido).toHaveLength(0)
        expect(
          JSON.stringify({ dia: estado.dia, vendas: estado.vendas, pedidos: estado.pedidos })
        ).toBe(antes)

        await janela.getByRole('button', { name: 'Fechar' }).click()
        await page.getByRole('button', { name: 'Vendas do dia', exact: true }).click()
        await expect(page.getByText('Carregando as movimentações do dia.')).toHaveCount(0)
        const movimentacoes = page
          .getByRole('region', { name: 'Movimentações do dia' })
          .getByRole('listitem')
        await expect(movimentacoes).toHaveCount(1)
        expect(normalizar(await movimentacoes.first().innerText())).toContain('Pedido 1, Maria')
        const entradas = page
          .locator('.kpi')
          .filter({ has: page.getByText('Total de entradas', { exact: true }) })
        await expect
          .poll(async () => normalizar(await entradas.locator('.kpi-valor').innerText()))
          .toBe('R$ 64,00')
        expect(escritas).toEqual([])
      })
    }
  })
}
