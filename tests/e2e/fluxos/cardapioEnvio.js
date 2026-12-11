import { expect, test } from '@playwright/test'
import { criarDia, prepararApi } from '../apoio.js'
import {
  abrirCardapio,
  abrirEdicao,
  cadastrar,
  criarItem,
  falhaDoServidor,
  formularioNovo,
  linhaDoItem,
  linhaEmEdicao,
  listaDoCardapio,
  pedidosDoCardapio,
  semRolagemHorizontal,
} from '../apoio/cardapio.js'
import { fecharCaixa, janelaDeFechamento } from '../apoio/fechamento.js'
import { portao } from '../apoio/historico.js'

/**
 * Seção `Cardápio para enviar` da aba Cardápio (spec 023, cenários 1 a 7 do
 * guia rápido), com a API simulada no lugar da API real. A simulação guarda o
 * cardápio no estado de cada teste, sem banco compartilhado, então a massa do
 * guia entra direto no estado e o texto é conferido inteiro. O link `wa.me`
 * nunca chega ao WhatsApp de verdade: a rota do endereço é atendida por uma
 * página vazia, e o teste confere o endereço da aba aberta.
 */

const TITULO = 'Cardápio do Bendito Fogão'
const LEMA = 'Feito no dia, feito com amor!'
const AJUDA =
  'Lista só os itens ativos, com preço, pronta para colar na conversa ou no status do WhatsApp.'

/** Massa do guia rápido, na ordem de cadastro, com `Prato antigo` inativo. */
const MASSA = [
  criarItem({ id: 1, nome: 'Marmita grande', preco: '28.00' }),
  criarItem({ id: 2, nome: 'Suco natural', preco: '8.50' }),
  criarItem({ id: 3, nome: 'Água mineral', preco: '4.00' }),
  criarItem({ id: 4, nome: 'Prato antigo', preco: '30.00', ativo: false }),
  criarItem({ id: 5, nome: 'Bolo de pote', preco: '9.00' }),
]

const texto = (...linhas) => [TITULO, '', ...linhas, '', LEMA].join('\n')

const ESPERADO = texto(
  'Água mineral: R$ 4,00',
  'Bolo de pote: R$ 9,00',
  'Marmita grande: R$ 28,00',
  'Suco natural: R$ 8,50'
)

const secaoEnvio = (page) => page.getByRole('region', { name: 'Cardápio para enviar' })
const previaDe = (page) => secaoEnvio(page).locator('pre')
const linkAbrir = (page) => secaoEnvio(page).getByRole('link', { name: 'Abrir no WhatsApp' })
const botaoCopiar = (page) => secaoEnvio(page).getByRole('button')

async function textoDaPrevia(page) {
  return previaDe(page).textContent()
}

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

/** Abre o link pelo toque e devolve o texto decodificado da aba aberta. */
async function abrirNoWhatsApp(page) {
  const [aba] = await Promise.all([page.waitForEvent('popup'), linkAbrir(page).click()])
  await aba.waitForLoadState()
  const endereco = new URL(aba.url())
  expect(`${endereco.origin}${endereco.pathname}`).toBe('https://wa.me/')
  expect(aba.url().startsWith('https://wa.me/?text=')).toBe(true)
  const recebido = endereco.searchParams.get('text')
  await aba.close()
  return recebido
}

/** Toca em `Copiar cardápio`, confere `Copiado`, a volta do rótulo e devolve o texto copiado. */
async function copiarCardapio(page) {
  await botaoCopiar(page).click()
  await expect(botaoCopiar(page)).toHaveText('Copiado')
  const copiado = await lerAreaDeTransferencia(page)
  await expect(botaoCopiar(page)).toHaveText('Copiar cardápio', { timeout: 4000 })
  return copiado
}

/** Linhas dos itens na prévia, sem o título e o lema. */
async function linhasDosItens(page) {
  const linhas = (await textoDaPrevia(page)).split('\n')
  return linhas.slice(2, -2)
}

async function salvarEdicao(page, { nome, preco }) {
  const edicao = linhaEmEdicao(page)
  if (nome !== undefined) await edicao.getByLabel('Nome').fill(nome)
  if (preco !== undefined) await edicao.getByLabel('Preço').fill(preco)
  await edicao.getByRole('button', { name: 'Salvar' }).click()
  await expect(linhaEmEdicao(page)).toHaveCount(0)
}

function ehLeitura(pedido) {
  return pedido.metodo === 'GET' && pedido.caminho === '/api/v1/itens-cardapio'
}

/** Os controles da seção cabem na largura e têm alvo de toque de pelo menos 44 px. */
async function controlesNaLargura(page) {
  const largura = await page.evaluate(() => window.innerWidth)
  for (const controle of [linkAbrir(page), botaoCopiar(page)]) {
    await controle.scrollIntoViewIfNeeded()
    const caixa = await controle.boundingBox()
    expect(caixa.x).toBeGreaterThanOrEqual(0)
    expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura)
    expect(caixa.height).toBeGreaterThanOrEqual(44)
  }
  const sobra = await previaDe(page).evaluate((pre) => pre.scrollWidth - pre.clientWidth)
  expect(sobra).toBeLessThanOrEqual(0)
  await semRolagemHorizontal(page)
}

export function testesCardapioEnvio({ celular = false } = {}) {
  test.describe('cardápio para enviar', () => {
    test.beforeEach(async ({ page }) => {
      await interceptarWhatsApp(page)
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
    })

    test('cenário 1: prévia com os itens ativos, depois da lista', async ({ page }) => {
      await prepararApi(page, { itensCardapio: MASSA })
      await abrirCardapio(page)

      const secao = secaoEnvio(page)
      await expect(secao).toBeVisible()
      await expect(secao.getByRole('heading', { name: 'Cardápio para enviar' })).toBeVisible()
      await expect(secao.getByText(AJUDA)).toBeVisible()
      expect(await textoDaPrevia(page)).toBe(ESPERADO)
      expect(await textoDaPrevia(page)).not.toContain(' ')
      await expect(previaDe(page)).not.toContainText('Prato antigo')

      const posicao = await page.evaluate(() => {
        const lista = document.querySelector('ul.itens-cardapio')
        const secaoEnvio = document.querySelector('.whats-cardapio')
        const formulario = document.querySelector('form')
        const segue = Node.DOCUMENT_POSITION_FOLLOWING
        const caixaLista = lista.closest('section').getBoundingClientRect()
        const caixaEnvio = secaoEnvio.getBoundingClientRect()
        return {
          depoisDaLista: Boolean(lista.compareDocumentPosition(secaoEnvio) & segue),
          depoisDoFormulario: Boolean(formulario.compareDocumentPosition(secaoEnvio) & segue),
          abaixo: caixaEnvio.top >= caixaLista.bottom,
          larguraInteira: caixaEnvio.width >= caixaLista.width,
        }
      })
      expect(posicao).toEqual({
        depoisDaLista: true,
        depoisDoFormulario: true,
        abaixo: true,
        larguraInteira: true,
      })
      if (celular) await controlesNaLargura(page)
    })

    test('cenários 2 e 3: copia e abre o WhatsApp sem pedir nada ao servidor', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: MASSA })
      await abrirCardapio(page)
      await page.waitForLoadState('networkidle')
      const previa = await textoDaPrevia(page)
      const requisicoes = registrarRequisicoes(page)

      expect(await copiarCardapio(page)).toBe(previa)

      await expect(linkAbrir(page)).toHaveAttribute('target', '_blank')
      await expect(linkAbrir(page)).toHaveAttribute('rel', 'noopener noreferrer')
      expect(await abrirNoWhatsApp(page)).toBe(previa)
      expect(await abrirNoWhatsApp(page)).toBe(previa)
      expect(await copiarCardapio(page)).toBe(previa)

      expect(requisicoes).toEqual([])
      expect(estado.cardapio.itens).toEqual(MASSA)
      expect(await textoDaPrevia(page)).toBe(previa)

      // Troca de aba e volta: lista e prévia como estavam.
      await page.getByRole('button', { name: 'Vendas do dia' }).click()
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      await expect(previaDe(page)).toBeVisible()
      expect(await textoDaPrevia(page)).toBe(previa)
      await expect(linhaDoItem(page, 'Prato antigo')).toBeVisible()
      if (celular) await controlesNaLargura(page)
    })

    test('cenário 4: sem item ativo, só o título e o link desativado', async ({ page }) => {
      const inativos = MASSA.map((item) => ({ ...item, ativo: false }))
      // A leitura da lista é respondida só com inativos, sem mexer no cardápio do estado.
      let soInativos = true
      const estado = await prepararApi(page, {
        itensCardapio: MASSA,
        responderCardapio: ({ pedido }) =>
          soInativos && ehLeitura(pedido)
            ? { status: 200, contentType: 'application/json', body: JSON.stringify(inativos) }
            : undefined,
      })
      await abrirCardapio(page)

      await expect(listaDoCardapio(page).getByRole('listitem')).toHaveCount(5)
      expect(await textoDaPrevia(page)).toBe(TITULO)
      const link = linkAbrir(page)
      await expect(link).toHaveAttribute('aria-disabled', 'true')
      await expect(link).not.toHaveAttribute('href')
      await expect(link).toHaveClass(/desativado/)

      let abriu = false
      page.on('popup', () => {
        abriu = true
      })
      await link.click({ force: true })
      await page.waitForTimeout(300)
      expect(abriu).toBe(false)
      expect(page.url()).not.toContain('wa.me')

      // O Tab sai do último controle da lista direto para Copiar cardápio.
      await listaDoCardapio(page).getByRole('button').last().focus()
      await page.keyboard.press('Tab')
      await expect(botaoCopiar(page)).toBeFocused()
      await expect(link).not.toBeFocused()

      expect(await copiarCardapio(page)).toBe(TITULO)

      soInativos = false
      estado.cardapio.itens[2].ativo = false
      await linhaDoItem(page, 'Água mineral').getByRole('button', { name: 'Reativar' }).click()
      await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/)
      await expect(link).not.toHaveAttribute('aria-disabled')
      expect(await textoDaPrevia(page)).toBe(texto('Água mineral: R$ 4,00'))
    })

    test('cenário 5: a prévia segue a lista gravada', async ({ page }) => {
      const estado = await prepararApi(page, { itensCardapio: MASSA })
      await abrirCardapio(page)
      const leituras = () => pedidosDoCardapio(estado).filter(ehLeitura).length
      const leiturasAntes = leituras()

      await linhaDoItem(page, 'Suco natural').getByRole('button', { name: 'Inativar' }).click()
      await expect(previaDe(page)).not.toContainText('Suco natural')
      await linhaDoItem(page, 'Suco natural').getByRole('button', { name: 'Reativar' }).click()
      await expect(previaDe(page)).toContainText('Suco natural: R$ 8,50')
      expect((await linhasDosItens(page)).at(-1)).toBe('Suco natural: R$ 8,50')

      await abrirEdicao(page, 'Marmita grande')
      await salvarEdicao(page, { preco: '30,00' })
      await expect(previaDe(page)).toContainText('Marmita grande: R$ 30,00')

      await abrirEdicao(page, 'Bolo de pote')
      await salvarEdicao(page, { nome: 'Torta de frango' })
      await expect(previaDe(page)).toContainText('Torta de frango: R$ 9,00')
      expect(await linhasDosItens(page)).toEqual([
        'Água mineral: R$ 4,00',
        'Marmita grande: R$ 30,00',
        'Suco natural: R$ 8,50',
        'Torta de frango: R$ 9,00',
      ])

      await cadastrar(page, 'Arroz extra', '5,00')
      await expect(previaDe(page)).toContainText('Arroz extra: R$ 5,00')
      expect(await linhasDosItens(page)).toEqual([
        'Água mineral: R$ 4,00',
        'Arroz extra: R$ 5,00',
        'Marmita grande: R$ 30,00',
        'Suco natural: R$ 8,50',
        'Torta de frango: R$ 9,00',
      ])
      expect(leituras()).toBe(leiturasAntes)
      const gravado = await textoDaPrevia(page)

      // Edição sem salvar não muda a prévia.
      const edicao = await abrirEdicao(page, 'Marmita grande')
      await edicao.getByLabel('Preço').fill('99,00')
      expect(await textoDaPrevia(page)).toBe(gravado)
      await edicao.getByRole('button', { name: 'Cancelar' }).click()

      // Nome de outro item: a recusa da spec 014 e a prévia sem mudança.
      const recusada = await abrirEdicao(page, 'Marmita grande')
      await recusada.getByLabel('Nome').fill('Suco natural')
      await recusada.getByRole('button', { name: 'Salvar' }).click()
      await expect(recusada.getByText('Já existe um item com esse nome.')).toBeVisible()
      expect(await textoDaPrevia(page)).toBe(gravado)
      await recusada.getByRole('button', { name: 'Cancelar' }).click()

      // Preço alterado por outra tela só aparece depois de sair e voltar à aba.
      estado.cardapio.itens.find((item) => item.id === 2).preco = '9.50'
      expect(await textoDaPrevia(page)).toBe(gravado)
      await page.getByRole('button', { name: 'Vendas do dia' }).click()
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      await expect(previaDe(page)).toContainText('Suco natural: R$ 9,50')
      if (celular) await semRolagemHorizontal(page)
    })

    test('cenário 5: inativar o último ativo desativa o link e reativar o habilita', async ({
      page,
    }) => {
      await prepararApi(page, {
        itensCardapio: [criarItem({ id: 1, nome: 'Marmita grande', preco: '28.00' })],
      })
      await abrirCardapio(page)

      await linhaDoItem(page, 'Marmita grande').getByRole('button', { name: 'Inativar' }).click()
      await expect(linkAbrir(page)).toHaveAttribute('aria-disabled', 'true')
      expect(await textoDaPrevia(page)).toBe(TITULO)

      await linhaDoItem(page, 'Marmita grande').getByRole('button', { name: 'Reativar' }).click()
      await expect(linkAbrir(page)).toHaveAttribute('href', /^https:\/\/wa\.me\/\?text=/)
      expect(await textoDaPrevia(page)).toBe(texto('Marmita grande: R$ 28,00'))
    })

    test('cenário 5: sem a seção durante a leitura e na falha, com ela depois de Tentar de novo', async ({
      page,
    }) => {
      const espera = portao()
      let falhar = false
      await prepararApi(page, {
        itensCardapio: MASSA,
        responderCardapio: async ({ pedido }) => {
          if (!ehLeitura(pedido)) return undefined
          await espera.aberto
          return falhar ? falhaDoServidor() : undefined
        },
      })
      falhar = true
      await page.goto('/')
      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()

      await expect(page.getByText('Carregando o cardápio...')).toBeVisible()
      await expect(secaoEnvio(page)).toHaveCount(0)
      espera.liberar()
      await expect(page.getByText('Não foi possível carregar o cardápio.')).toBeVisible()
      await expect(secaoEnvio(page)).toHaveCount(0)
      await expect(formularioNovo(page)).toBeVisible()

      falhar = false
      await page.getByRole('button', { name: 'Tentar de novo' }).click()
      await expect(secaoEnvio(page)).toBeVisible()
      expect(await textoDaPrevia(page)).toBe(ESPERADO)
    })

    test('cenário 6: fechar o caixa não muda o texto', async ({ page }) => {
      await prepararApi(page, {
        itensCardapio: MASSA,
        dia: criarDia({ id: 17, totalLancamentos: 1 }),
        vendas: [{ id: 4801, diaId: 17, valor: '30.00', canal: 'IFOOD', formaPagamento: 'PIX' }],
      })
      await abrirCardapio(page)
      expect(await copiarCardapio(page)).toBe(ESPERADO)

      await page.getByRole('button', { name: 'Vendas do dia' }).click()
      await fecharCaixa(page, { contado: '0,00' })
      await expect(janelaDeFechamento(page)).toHaveCount(0)

      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      await expect(previaDe(page)).toBeVisible()
      expect(await textoDaPrevia(page)).toBe(ESPERADO)
    })

    if (celular) {
      test('cenário 7: nome de 60 caracteres quebra dentro do cartão', async ({ page }) => {
        const nome = 'Marmita de frango assado com arroz feijão farofa e salada ok'
        expect(nome).toHaveLength(60)
        await prepararApi(page, {
          itensCardapio: [...MASSA, criarItem({ id: 6, nome, preco: '35.00' })],
        })
        await abrirCardapio(page)

        await expect(previaDe(page)).toContainText(`${nome}: R$ 35,00`)
        const caixas = await page.evaluate(() => {
          const lista = document.querySelector('ul.itens-cardapio').closest('section')
          const secao = document.querySelector('.whats-cardapio')
          return {
            topoSecao: secao.getBoundingClientRect().top,
            fimLista: lista.getBoundingClientRect().bottom,
            larguraSecao: secao.getBoundingClientRect().width,
          }
        })
        expect(caixas.topoSecao).toBeGreaterThanOrEqual(caixas.fimLista)
        expect(caixas.larguraSecao).toBeLessThanOrEqual(390)
        await controlesNaLargura(page)
      })
    }
  })
}
