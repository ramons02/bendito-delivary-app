import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { abrirConfiguracao } from '../apoio/contas.js'
import { imagemPng, pedidosDaMarca } from '../apoio/marca.js'
import {
  abrirPedidos,
  cardapioDoGuia,
  escolherItem,
  irParaPedidos,
  janelaDoPedido,
  preencherPedido,
  registrarPedidoNaTela,
} from '../apoio/pedido.js'
import {
  conferirRedacao,
  esperarPaginaInicial,
  semRolagemHorizontal,
} from '../apoio/paginaInicial.js'
import { entrarPeloLogin } from '../apoio/sessao.js'

/**
 * Identidade aplicada (cenários 11, 12 e 15 do guia rápido): com uma marca
 * salva na simulação, a página inicial e o login sem sessão, o topo, o título
 * da aba, o cupom com o WhatsApp novo, a mensagem do WhatsApp e o cardápio
 * para enviar usam a identidade lida; salvar e restaurar não mudam os pedidos
 * nem as vendas gravados.
 */

const MARCA_SALVA = {
  nome: 'Casa da Ana',
  lema: 'Comida de verdade',
  whatsapp1: '62981112222',
  whatsapp2: null,
  instagram: 'casadaana',
  cor: 'ERVA',
  logoVersao: 1,
}
const LOGO = '/api/v1/marca/logo?v=1'
const ALT = 'Casa da Ana Marmitaria Delivery'

const semNbsp = (texto) => texto.replace(/ /g, ' ')

async function prepararComMarca(page, extra = {}) {
  const estado = await prepararApi(page, {
    marca: MARCA_SALVA,
    itensCardapio: cardapioDoGuia(),
    ...extra,
  })
  estado.marca.logo = { bytes: imagemPng(), tipo: 'image/png' }
  return estado
}

async function corDeAcao(page) {
  return page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--laranja').trim()
  )
}

/** Registra pela tela um pedido de Maria, com 2 Marmita grande, e devolve a janela aberta. */
async function registrarPedidoDaMaria(page) {
  await escolherItem(page, 'Marmita grande', 2)
  await preencherPedido(page, {
    cliente: 'Maria',
    telefone: '(91) 98888-7777',
    canal: 'WhatsApp/Balcão',
    forma: 'PIX',
  })
  await registrarPedidoNaTela(page)
  const janela = janelaDoPedido(page, 1)
  await expect(janela).toBeVisible()
  return janela
}

export function testesMarcaAplicada({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('Identidade da marca aplicada', () => {
    test('cenário 11: página inicial e login sem sessão com a identidade salva', async ({
      page,
    }) => {
      const estado = await prepararComMarca(page, { sessaoAtiva: false })
      await page.goto('/')
      await esperarPaginaInicial(page)

      await expect(page).toHaveTitle('Casa da Ana Caixa')
      expect(await corDeAcao(page)).toBe('#5cc066')
      const topo = page.getByRole('link', { name: 'Casa da Ana, início' })
      await expect(topo).toContainText('Casa da Ana')
      await expect(topo.locator('img')).toHaveAttribute('src', LOGO)
      await expect(page.locator('.ini-lema')).toHaveText('Comida de verdade')
      await expect(page.getByText('Acesse o caixa do Casa da Ana')).toBeVisible()
      await expect(page.getByRole('img', { name: ALT })).toHaveAttribute('src', LOGO)
      await expect(page.locator('.ini-contatos span')).toHaveText([
        'WhatsApp 62 98111-2222',
        '@casadaana',
      ])
      await expect(page.locator('body')).not.toContainText('Bendito Fogão')
      // A logo própria foi servida pela rota aberta, sem sessão.
      expect(pedidosDaMarca(estado, 'GET').map((p) => p.caminho)).toContain('/api/v1/marca/logo')
      expect(
        await page.getByRole('img', { name: ALT }).evaluate((img) => img.naturalWidth)
      ).toBeGreaterThan(0)
      await conferirRedacao(page)
      await conferirLargura(page)

      await page.getByRole('banner').getByRole('button', { name: 'Entrar', exact: true }).click()
      await expect(page.getByRole('heading', { name: 'Acesso ao caixa' })).toBeVisible()
      await expect(page.getByRole('img', { name: ALT })).toHaveAttribute('src', LOGO)
      await expect(page.locator('.login-lema')).toHaveText('Comida de verdade')
      await expect(
        page.getByText('Acesso exclusivo do administrador do Casa da Ana.')
      ).toBeVisible()
      await conferirLargura(page)

      await page.getByRole('button', { name: 'Voltar para o início' }).click()
      await esperarPaginaInicial(page)
      await entrarPeloLogin(page)
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await expect(page.locator('.cabecalho .marca-nome')).toHaveText('Casa da Ana')
      await expect(page.getByRole('banner').getByRole('img', { name: ALT })).toHaveAttribute(
        'src',
        LOGO
      )
    })

    test('a tela de espera continua com a logo padrão enquanto a identidade é lida', async ({
      page,
    }) => {
      let liberar
      const liberada = new Promise((resolver) => (liberar = resolver))
      await prepararComMarca(page, {
        responderMarca: async ({ pedido }) => {
          if (pedido.metodo === 'GET' && pedido.caminho === '/api/v1/marca') await liberada
          return undefined
        },
      })
      await page.goto('/')
      await expect(page.getByRole('status')).toHaveText('Carregando')
      await expect(page.locator('.espera-logo')).toHaveAttribute('src', '/logo.jpeg')
      liberar()
      await expect(page.getByRole('form', { name: 'Registrar venda' })).toBeVisible()
      await expect(page.locator('.cabecalho .marca-nome')).toHaveText('Casa da Ana')
    })

    test('na falha da leitura vale a identidade padrão, sem aviso', async ({ page }) => {
      await prepararComMarca(page, {
        sessaoAtiva: false,
        responderMarca: ({ pedido }) =>
          pedido.caminho === '/api/v1/marca'
            ? { status: 500, contentType: 'application/json', body: '{}' }
            : undefined,
      })
      await page.goto('/')
      await esperarPaginaInicial(page)
      await expect(page.getByText('Acesse o caixa do Bendito Fogão')).toBeVisible()
      await expect(page).toHaveTitle('Bendito Fogão Caixa')
      await expect(page.getByRole('alert')).toHaveCount(0)
    })

    test('cenário 12: cupom com o WhatsApp novo, mensagem e cardápio para enviar com o nome', async ({
      page,
    }) => {
      await prepararComMarca(page)
      await abrirPedidos(page)
      const janela = await registrarPedidoDaMaria(page)

      const cupom = janela.locator('.cupom')
      await expect(cupom.locator('.cupom-marca')).toHaveText('Casa da Ana')
      await expect(cupom.locator('.cupom-contatos li')).toHaveText(['WhatsApp 62 98111-2222'])
      await expect(cupom.locator('.cupom-rodape')).toHaveText('Comida de verdade')
      await expect(cupom).not.toContainText('casadaana')
      const ordem = await cupom.evaluate((el) => {
        const contatos = el.querySelector('.cupom-contatos')
        const rodape = el.querySelector('.cupom-rodape')
        return contatos.compareDocumentPosition(rodape) & Node.DOCUMENT_POSITION_FOLLOWING
      })
      expect(ordem).toBeTruthy()

      const previa = semNbsp(await janela.locator('.whats-previa').textContent())
      expect(previa.split('\n')[0]).toBe('Olá, Maria! Recebemos o seu pedido 1 no Casa da Ana.')
      expect(previa.split('\n').at(-1)).toBe('Comida de verdade')
      await janela.getByRole('radio', { name: 'Saiu para entrega', exact: true }).click()
      expect(semNbsp(await janela.locator('.whats-previa').textContent())).toBe(
        'Olá, Maria! O seu pedido 1 do Casa da Ana saiu para entrega. Bom apetite!\n\nComida de verdade'
      )
      await conferirLargura(page)
      await janela.getByRole('button', { name: 'Fechar' }).click()

      await page.getByRole('button', { name: 'Cardápio', exact: true }).click()
      const envio = page.getByRole('region', { name: 'Cardápio para enviar' })
      await expect(envio.locator('pre')).toContainText('Cardápio do Casa da Ana')
      const texto = await envio.locator('pre').textContent()
      expect(texto.split('\n')[0]).toBe('Cardápio do Casa da Ana')
      expect(texto.split('\n').at(-1)).toBe('Comida de verdade')
      await conferirLargura(page)
    })

    test('cenário 15: salvar e restaurar a identidade não muda pedidos nem vendas', async ({
      page,
    }) => {
      const estado = await prepararComMarca(page)
      await abrirPedidos(page)
      const janela = await registrarPedidoDaMaria(page)
      await janela.getByRole('button', { name: 'Fechar' }).click()

      const gravado = () =>
        JSON.stringify({ dia: estado.dia, vendas: estado.vendas, pedidos: estado.pedidos })
      const lista = page.getByRole('region', { name: 'Pedidos de hoje' })
      await expect(lista.getByRole('listitem')).toHaveCount(1)
      const antes = { gravado: gravado(), lista: await lista.innerText() }

      await page.getByRole('button', { name: 'Configuração', exact: true }).click()
      const secao = page.getByRole('region', { name: 'Identidade da marca' })
      await secao.getByLabel('Nome da marca', { exact: true }).fill('Outra Marca')
      await secao.getByRole('button', { name: 'Salvar identidade', exact: true }).click()
      await expect(secao.getByRole('status')).toHaveText('Identidade salva.')
      expect(gravado()).toBe(antes.gravado)

      await secao.getByRole('button', { name: 'Restaurar padrão', exact: true }).click()
      await secao.getByRole('button', { name: 'Restaurar', exact: true }).click()
      await expect(secao.getByRole('status')).toHaveText('Identidade padrão restaurada.')
      expect(gravado()).toBe(antes.gravado)

      await irParaPedidos(page)
      await expect(lista.getByRole('listitem')).toHaveCount(1)
      expect(await lista.innerText()).toBe(antes.lista)
      await expect(page.locator('.cabecalho .marca-nome')).toHaveText('Bendito Fogão')
    })

    test('a configuração abre direto com a identidade salva', async ({ page }) => {
      await prepararComMarca(page)
      await abrirConfiguracao(page)
      const secao = page.getByRole('region', { name: 'Identidade da marca' })
      await expect(secao.getByLabel('Nome da marca', { exact: true })).toHaveValue('Casa da Ana')
      await expect(secao.getByRole('radio', { name: 'Verde erva' })).toBeChecked()
      await expect(secao.getByRole('img', { name: 'Logo atual' })).toHaveAttribute('src', LOGO)
    })
  })
}
