import { expect, test } from '@playwright/test'
import { prepararApi } from '../apoio.js'
import { abrirConfiguracao } from '../apoio/contas.js'
import { MARCA_PADRAO, MENSAGENS_MARCA, imagemPng, pedidosDaMarca } from '../apoio/marca.js'
import { conferirRedacao, semRolagemHorizontal } from '../apoio/paginaInicial.js'

const PERGUNTA =
  'Restaurar a identidade padrão? A logo, o nome, o lema, os contatos e a cor voltam aos originais.'
const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.'

const secao = (page) => page.getByRole('region', { name: 'Identidade da marca' })
const campo = (page, rotulo) => secao(page).getByLabel(rotulo, { exact: true })
const botao = (page, nome) => secao(page).getByRole('button', { name: nome, exact: true })
const aviso = (page) => secao(page).getByRole('status')

/** Escolhe um arquivo pela janela de escolha aberta por `Escolher imagem`. */
async function escolherImagem(page, nome, buffer, mimeType = 'image/png') {
  const escolha = page.waitForEvent('filechooser')
  await botao(page, 'Escolher imagem').click()
  const janela = await escolha
  await janela.setFiles({ name: nome, mimeType, buffer })
}

/** Os dois tons da cor de ação em uso na página. */
async function corDeAcao(page) {
  return page.evaluate(() => {
    const estilo = getComputedStyle(document.documentElement)
    return [
      estilo.getPropertyValue('--laranja').trim(),
      estilo.getPropertyValue('--laranja-escuro').trim(),
    ]
  })
}

/** O fundo do botão principal da seção, para conferir que a cor chegou ao botão. */
async function fundoDoBotaoPrincipal(page) {
  return botao(page, 'Salvar identidade').evaluate((el) => getComputedStyle(el).backgroundImage)
}

/**
 * Configuração, seção Identidade da marca (cenários 11, 13 e 14 do guia
 * rápido), com a API simulada. Os arquivos de imagem são montados no próprio
 * teste. Em largura de celular, cada teste também confere que a página não
 * rola na horizontal.
 */
export function testesConfiguracaoMarca({ celular = false } = {}) {
  const conferirLargura = async (page) => {
    if (celular) await semRolagemHorizontal(page)
  }

  test.describe('Configuração: Identidade da marca', () => {
    test('cenário 11: prévia da logo, salvar e a identidade vale na hora', async ({ page }) => {
      const estado = await prepararApi(page)
      await abrirConfiguracao(page)

      await expect(secao(page).getByRole('img', { name: 'Logo atual' })).toHaveAttribute(
        'src',
        '/logo.jpeg'
      )
      await expect(campo(page, 'Nome da marca')).toHaveValue(MARCA_PADRAO.nome)
      await expect(secao(page).getByRole('radio', { name: 'Laranja chama' })).toBeChecked()
      expect(await corDeAcao(page)).toEqual(['#f58a1f', '#d86c0c'])
      await conferirRedacao(page)
      await conferirLargura(page)

      await escolherImagem(page, 'logo-nova.png', imagemPng())
      const previa = secao(page).getByRole('img', { name: 'Prévia da nova logo' })
      await expect(previa).toHaveAttribute('src', /^blob:/)
      await expect(secao(page).getByRole('img', { name: 'Logo atual' })).toHaveCount(0)

      await campo(page, 'Nome da marca').fill('Casa da Ana')
      await campo(page, 'Lema').fill('Comida de verdade')
      await secao(page).getByRole('radio', { name: 'Verde erva' }).check()
      await botao(page, 'Salvar identidade').click()

      await expect(aviso(page)).toHaveText('Identidade salva.')
      await expect(aviso(page)).toBeFocused()
      const [put] = pedidosDaMarca(estado, 'PUT')
      expect(put.corpo).toMatchObject({ nome: 'Casa da Ana', cor: 'ERVA' })
      expect(put.corpo.logo).toBe(imagemPng().toString('base64'))
      expect(estado.marca.atual).toMatchObject({ nome: 'Casa da Ana', logoVersao: 1 })

      // Vale na hora: topo, título da aba, cor dos botões, e a prévia vira a logo atual.
      await expect(page.locator('.cabecalho .marca-nome')).toHaveText('Casa da Ana')
      await expect(
        page.getByRole('banner').getByRole('img', { name: 'Casa da Ana Marmitaria Delivery' })
      ).toHaveAttribute('src', '/api/v1/marca/logo?v=1')
      await expect(page).toHaveTitle('Casa da Ana Caixa')
      expect(await corDeAcao(page)).toEqual(['#5cc066', '#22922e'])
      expect(await fundoDoBotaoPrincipal(page)).toContain('rgb(92, 192, 102)')
      await expect(secao(page).getByRole('img', { name: 'Logo atual' })).toHaveAttribute(
        'src',
        '/api/v1/marca/logo?v=1'
      )
      await expect(previa).toHaveCount(0)
      await conferirLargura(page)

      // O aviso some ao editar qualquer campo da seção.
      await campo(page, 'Lema').fill('Comida de verdade!')
      await expect(aviso(page)).toHaveCount(0)
    })

    test('cenário 13: restaurar com Cancelar não muda nada; Restaurar volta ao padrão', async ({
      page,
    }) => {
      const estado = await prepararApi(page, {
        marca: {
          nome: 'Casa da Ana',
          lema: 'Comida de verdade',
          whatsapp1: '62981112222',
          whatsapp2: null,
          instagram: 'casadaana',
          cor: 'GOIABA',
          logoVersao: 3,
        },
      })
      estado.marca.logo = { bytes: imagemPng(), tipo: 'image/png' }
      await abrirConfiguracao(page)
      expect(await corDeAcao(page)).toEqual(['#f2839f', '#e0466c'])

      await botao(page, 'Restaurar padrão').click()
      await expect(secao(page).getByText(PERGUNTA)).toBeVisible()
      await expect(botao(page, 'Cancelar')).toBeFocused()
      await botao(page, 'Cancelar').click()
      await expect(secao(page).getByText(PERGUNTA)).toHaveCount(0)
      await expect(botao(page, 'Restaurar padrão')).toBeFocused()
      expect(pedidosDaMarca(estado, 'POST')).toHaveLength(0)
      await expect(campo(page, 'Nome da marca')).toHaveValue('Casa da Ana')

      await escolherImagem(page, 'outra.png', imagemPng())
      await expect(secao(page).getByRole('img', { name: 'Prévia da nova logo' })).toBeVisible()
      await botao(page, 'Restaurar padrão').click()
      await botao(page, 'Restaurar').click()

      await expect(aviso(page)).toHaveText('Identidade padrão restaurada.')
      expect(pedidosDaMarca(estado, 'POST')).toHaveLength(1)
      await expect(secao(page).getByText(PERGUNTA)).toHaveCount(0)
      await expect(campo(page, 'Nome da marca')).toHaveValue('Bendito Fogão')
      await expect(campo(page, 'Lema')).toHaveValue('Feito no dia, feito com amor!')
      await expect(campo(page, 'WhatsApp 1 (opcional)')).toHaveValue('62994007655')
      await expect(campo(page, 'WhatsApp 2 (opcional)')).toHaveValue('62993239352')
      await expect(campo(page, 'Instagram (opcional)')).toHaveValue('benditofogaocaseiro2026')
      await expect(secao(page).getByRole('radio', { name: 'Laranja chama' })).toBeChecked()
      await expect(secao(page).getByRole('img', { name: 'Prévia da nova logo' })).toHaveCount(0)
      await expect(secao(page).getByRole('img', { name: 'Logo atual' })).toHaveAttribute(
        'src',
        '/logo.jpeg'
      )
      await expect(page.locator('.cabecalho .marca-nome')).toHaveText('Bendito Fogão')
      await expect(page).toHaveTitle('Bendito Fogão Caixa')
      expect(await corDeAcao(page)).toEqual(['#f58a1f', '#d86c0c'])
      await conferirLargura(page)
    })

    test('cenário 14: recusas da imagem e dos campos, sem enviar', async ({ page }) => {
      const estado = await prepararApi(page)
      await abrirConfiguracao(page)

      const grande = Buffer.concat([imagemPng(), Buffer.alloc(1048577)])
      await escolherImagem(page, 'logo-grande.jpg', grande, 'image/jpeg')
      await expect(secao(page).getByText(MENSAGENS_MARCA.LOGO_GRANDE)).toBeVisible()
      await expect(secao(page).getByRole('img', { name: 'Logo atual' })).toBeVisible()

      await escolherImagem(page, 'falsa.png', Buffer.from('isto é texto, não imagem'))
      await expect(secao(page).getByText(MENSAGENS_MARCA.LOGO_TIPO_INVALIDO)).toBeVisible()
      await expect(botao(page, 'Escolher imagem')).toHaveAccessibleDescription(
        MENSAGENS_MARCA.LOGO_TIPO_INVALIDO
      )
      await expect(secao(page).getByRole('img', { name: 'Logo atual' })).toBeVisible()

      await campo(page, 'Nome da marca').fill('')
      await campo(page, 'Lema').fill('a'.repeat(81))
      await campo(page, 'WhatsApp 1 (opcional)').fill('12345')
      await campo(page, 'Instagram (opcional)').fill('ana souza')
      await botao(page, 'Salvar identidade').click()

      await expect(campo(page, 'Nome da marca')).toHaveAccessibleDescription(
        MENSAGENS_MARCA.NOME_OBRIGATORIO
      )
      await expect(campo(page, 'Lema')).toHaveAccessibleDescription(MENSAGENS_MARCA.LEMA_LONGO)
      await expect(campo(page, 'WhatsApp 1 (opcional)')).toHaveAccessibleDescription(
        MENSAGENS_MARCA.WHATSAPP_INVALIDO
      )
      await expect(campo(page, 'Instagram (opcional)')).toHaveAccessibleDescription(
        MENSAGENS_MARCA.INSTAGRAM_INVALIDO
      )
      await expect(campo(page, 'Nome da marca')).toBeFocused()
      expect(pedidosDaMarca(estado, 'PUT')).toHaveLength(0)
      await conferirRedacao(page)
      await conferirLargura(page)
    })

    test('falha de rede ao salvar avisa e mantém o que foi digitado', async ({ page }) => {
      const estado = await prepararApi(page, {
        responderMarca: async ({ pedido, rota }) => {
          if (pedido.metodo !== 'PUT') return undefined
          await rota.abort('failed')
          return 'abortada'
        },
      })
      await abrirConfiguracao(page)

      await campo(page, 'Nome da marca').fill('Casa da Ana')
      await botao(page, 'Salvar identidade').click()

      await expect(secao(page).getByRole('alert')).toHaveText(FALHA)
      await expect(campo(page, 'Nome da marca')).toHaveValue('Casa da Ana')
      await expect(botao(page, 'Salvar identidade')).toBeEnabled()
      await expect(page.locator('.cabecalho .marca-nome')).toHaveText('Bendito Fogão')
      expect(estado.marca.atual.nome).toBe('Bendito Fogão')
    })
  })
}
