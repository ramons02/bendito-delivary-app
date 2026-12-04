import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import IdentidadeMarca from '../../src/components/IdentidadeMarca.jsx'
import { MARCA_PADRAO } from '../../src/constants/marca.js'
import { MarcaContexto } from '../../src/contexts/MarcaContexto.jsx'
import { ErroApi } from '../../src/services/api.js'
import { restaurar, salvar } from '../../src/services/marcaService.js'

vi.mock('../../src/services/marcaService.js', () => ({
  ler: vi.fn(),
  salvar: vi.fn(),
  restaurar: vi.fn(),
}))

const FALHA = 'Não foi possível salvar. Verifique a conexão e tente de novo.'
const PERGUNTA =
  'Restaurar a identidade padrão? A logo, o nome, o lema, os contatos e a cor voltam aos originais.'

const MARCA_SALVA = {
  nome: 'Casa da Ana',
  lema: 'Comida de verdade',
  whatsapp1: '62981112222',
  whatsapp2: null,
  instagram: 'casadaana',
  cor: 'ERVA',
  logoVersao: 4,
}

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

function montar(marca = MARCA_PADRAO) {
  const aoMudarMarca = vi.fn()
  const { unmount } = render(
    <MarcaContexto.Provider value={{ marca, aoMudarMarca }}>
      <IdentidadeMarca />
    </MarcaContexto.Provider>
  )
  return { aoMudarMarca, unmount, usuario: userEvent.setup() }
}

const secao = () => screen.getByRole('region', { name: 'Identidade da marca' })
const campo = (rotulo) => within(secao()).getByLabelText(rotulo)
const botao = (nome) => within(secao()).getByRole('button', { name: nome })
const entradaArquivo = () => screen.getByTestId('marca-arquivo')

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

const recusaDeCampo = (campoDaApi, mensagem) =>
  new ErroApi(400, { message: `[${campoDaApi}] ${mensagem}`, severity: 'WARNING', status: 400 })

beforeEach(() => {
  vi.clearAllMocks()
  let contador = 0
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: vi.fn(() => `blob:previa-${++contador}`),
      revokeObjectURL: vi.fn(),
    })
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('IdentidadeMarca: estrutura', () => {
  it('preenche com a identidade em uso, com a logo atual e a cor marcada', () => {
    montar(MARCA_SALVA)
    expect(within(secao()).getByRole('img', { name: 'Logo atual' })).toHaveAttribute(
      'src',
      '/api/v1/marca/logo?v=4'
    )
    expect(campo('Nome da marca')).toHaveValue('Casa da Ana')
    expect(campo('Lema')).toHaveValue('Comida de verdade')
    expect(campo('WhatsApp 1 (opcional)')).toHaveValue('62981112222')
    expect(campo('WhatsApp 1 (opcional)')).toHaveAttribute('inputmode', 'numeric')
    expect(campo('WhatsApp 2 (opcional)')).toHaveValue('')
    expect(campo('Instagram (opcional)')).toHaveValue('casadaana')
    const grupo = within(secao()).getByRole('group', { name: 'Cor principal' })
    const opcoes = within(grupo).getAllByRole('radio')
    expect(opcoes.map((o) => o.closest('label').textContent)).toEqual([
      'Laranja chama',
      'Vermelho tomate',
      'Amarelo mostarda',
      'Verde erva',
      'Azul céu',
      'Rosa goiaba',
    ])
    expect(within(grupo).getByRole('radio', { name: 'Verde erva' })).toBeChecked()
    expect(entradaArquivo()).toHaveAttribute('accept', 'image/png,image/jpeg,image/webp')
    expect(botao('Salvar identidade')).toBeEnabled()
    expect(botao('Restaurar padrão')).toBeEnabled()
  })

  it('usa a logo padrão sem logo própria', () => {
    montar()
    expect(within(secao()).getByRole('img', { name: 'Logo atual' })).toHaveAttribute(
      'src',
      '/logo.jpeg'
    )
  })
})

describe('IdentidadeMarca: imagem', () => {
  it('mostra a prévia da imagem aceita e libera a anterior ao trocar', async () => {
    const { usuario } = montar()
    await usuario.upload(entradaArquivo(), new File([PNG], 'logo-nova.png', { type: 'image/png' }))
    const previa = await within(secao()).findByRole('img', { name: 'Prévia da nova logo' })
    expect(previa).toHaveAttribute('src', 'blob:previa-1')
    expect(within(secao()).queryByRole('img', { name: 'Logo atual' })).toBeNull()

    await usuario.upload(entradaArquivo(), new File([PNG], 'outra.png', { type: 'image/png' }))
    await waitFor(() =>
      expect(within(secao()).getByRole('img', { name: 'Prévia da nova logo' })).toHaveAttribute(
        'src',
        'blob:previa-2'
      )
    )
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:previa-1')
  })

  it('recusa arquivo que não é imagem e imagem maior que 1 MB, mantendo a logo atual', async () => {
    const { usuario } = montar()
    const falsa = new File(['texto'], 'falsa.png', { type: 'image/png' })
    await usuario.upload(entradaArquivo(), falsa)
    expect(await within(secao()).findByText('Envie uma imagem PNG, JPEG ou WebP.')).toBeVisible()
    expect(within(secao()).getByRole('img', { name: 'Logo atual' })).toBeInTheDocument()
    expect(botao('Escolher imagem')).toHaveAttribute('aria-describedby', 'marca-logo-erro')

    const grande = new Uint8Array(1048577)
    grande.set(PNG)
    await usuario.upload(entradaArquivo(), new File([grande], 'grande.png', { type: 'image/png' }))
    expect(await within(secao()).findByText('A imagem pode ter no máximo 1 MB.')).toBeVisible()
    expect(within(secao()).getByRole('img', { name: 'Logo atual' })).toBeInTheDocument()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('libera a prévia ao sair da tela', async () => {
    const { usuario, unmount } = montar()
    await usuario.upload(entradaArquivo(), new File([PNG], 'logo.png', { type: 'image/png' }))
    await within(secao()).findByRole('img', { name: 'Prévia da nova logo' })
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:previa-1')
  })
})

describe('IdentidadeMarca: salvar', () => {
  it('salva sem logo quando nenhuma foi escolhida e entrega a resposta a aoMudarMarca', async () => {
    salvar.mockResolvedValue(MARCA_SALVA)
    const { usuario, aoMudarMarca } = montar()
    await usuario.clear(campo('Nome da marca'))
    await usuario.type(campo('Nome da marca'), 'Casa da Ana')
    await usuario.click(within(secao()).getByRole('radio', { name: 'Verde erva' }))
    await usuario.click(botao('Salvar identidade'))

    expect(salvar).toHaveBeenCalledTimes(1)
    const [campos, logo] = salvar.mock.calls[0]
    expect(campos).toMatchObject({ nome: 'Casa da Ana', cor: 'ERVA' })
    expect(logo).toBeUndefined()
    expect(aoMudarMarca).toHaveBeenCalledWith(MARCA_SALVA)
    const aviso = await within(secao()).findByRole('status')
    expect(aviso).toHaveTextContent('Identidade salva.')
    await waitFor(() => expect(aviso).toHaveFocus())
  })

  it('salva com a imagem em Base64 e a prévia some depois', async () => {
    salvar.mockResolvedValue(MARCA_SALVA)
    const { usuario } = montar()
    await usuario.upload(entradaArquivo(), new File([PNG], 'logo.png', { type: 'image/png' }))
    await within(secao()).findByRole('img', { name: 'Prévia da nova logo' })
    await usuario.click(botao('Salvar identidade'))

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1))
    expect(salvar.mock.calls[0][1]).toBe(btoa(String.fromCharCode(...PNG)))
    await within(secao()).findByText('Identidade salva.')
    expect(within(secao()).queryByRole('img', { name: 'Prévia da nova logo' })).toBeNull()
  })

  it('recusa na tela sem enviar, com as mensagens e o foco no primeiro campo', async () => {
    const { usuario } = montar()
    await usuario.clear(campo('Nome da marca'))
    await usuario.clear(campo('Lema'))
    await usuario.type(campo('Lema'), 'a'.repeat(81))
    await usuario.clear(campo('WhatsApp 1 (opcional)'))
    await usuario.type(campo('WhatsApp 1 (opcional)'), '12345')
    await usuario.clear(campo('Instagram (opcional)'))
    await usuario.type(campo('Instagram (opcional)'), 'ana souza')
    await usuario.click(botao('Salvar identidade'))

    expect(salvar).not.toHaveBeenCalled()
    expect(within(secao()).getByText('Informe o nome da marca.')).toBeVisible()
    expect(within(secao()).getByText('O lema pode ter no máximo 80 caracteres.')).toBeVisible()
    expect(within(secao()).getByText('Informe o WhatsApp com DDD, 10 ou 11 números.')).toBeVisible()
    expect(
      within(secao()).getByText('Use só letras, números, ponto e sublinhado, até 30 caracteres.')
    ).toBeVisible()
    expect(campo('Nome da marca')).toHaveAttribute('aria-invalid', 'true')
    expect(campo('Nome da marca')).toHaveAttribute('aria-describedby', 'marca-nome-erro')
    await waitFor(() => expect(campo('Nome da marca')).toHaveFocus())

    await usuario.type(campo('Nome da marca'), 'A')
    expect(within(secao()).queryByText('Informe o nome da marca.')).toBeNull()
  })

  it.each([
    ['nome', 'Nome da marca', 'O nome da marca pode ter no máximo 40 caracteres.'],
    ['whatsapp2', 'WhatsApp 2 (opcional)', 'Informe o WhatsApp com DDD, 10 ou 11 números.'],
    [
      'instagram',
      'Instagram (opcional)',
      'Use só letras, números, ponto e sublinhado, até 30 caracteres.',
    ],
  ])(
    'mostra a recusa [%s] do servidor abaixo do campo, com o foco nele',
    async (prefixo, rotulo, mensagem) => {
      salvar.mockRejectedValue(recusaDeCampo(prefixo, mensagem))
      const { usuario } = montar()
      await usuario.click(botao('Salvar identidade'))

      expect(await within(secao()).findByText(mensagem)).toBeVisible()
      await waitFor(() => expect(campo(rotulo)).toHaveFocus())
      expect(botao('Salvar identidade')).toBeEnabled()
    }
  )

  it('mostra a recusa [logo] do servidor abaixo do botão da imagem', async () => {
    salvar.mockRejectedValue(recusaDeCampo('logo', 'A imagem pode ter no máximo 1 MB.'))
    const { usuario } = montar()
    await usuario.click(botao('Salvar identidade'))

    expect(await within(secao()).findByText('A imagem pode ter no máximo 1 MB.')).toBeVisible()
    await waitFor(() => expect(botao('Escolher imagem')).toHaveFocus())
  })

  it('na falha de rede avisa no formulário e mantém o que foi digitado', async () => {
    salvar.mockRejectedValue(new ErroApi(0, { mensagem: 'rede' }))
    const { usuario, aoMudarMarca } = montar()
    await usuario.clear(campo('Lema'))
    await usuario.type(campo('Lema'), 'Lema novo')
    await usuario.click(botao('Salvar identidade'))

    expect(await within(secao()).findByRole('alert')).toHaveTextContent(FALHA)
    expect(campo('Lema')).toHaveValue('Lema novo')
    expect(aoMudarMarca).not.toHaveBeenCalled()
    expect(botao('Salvar identidade')).toBeEnabled()
  })

  it('sem sessão não mostra aviso nenhum', async () => {
    salvar.mockRejectedValue(new ErroApi(401, { mensagem: 'Faça o login para continuar.' }))
    const { usuario } = montar()
    await usuario.click(botao('Salvar identidade'))
    await waitFor(() => expect(botao('Salvar identidade')).toBeEnabled())
    expect(within(secao()).queryByRole('alert')).toBeNull()
    expect(within(secao()).queryByRole('status')).toBeNull()
  })

  it('ignora o toque duplo e deixa o botão indisponível durante o envio', async () => {
    const pendente = adiado()
    salvar.mockReturnValue(pendente.promessa)
    const { usuario } = montar()
    await usuario.dblClick(botao('Salvar identidade'))

    expect(salvar).toHaveBeenCalledTimes(1)
    expect(botao('Salvar identidade')).toBeDisabled()
    pendente.resolver(MARCA_PADRAO)
    await within(secao()).findByText('Identidade salva.')
    expect(botao('Salvar identidade')).toBeEnabled()
  })

  it('o aviso de sucesso some ao editar um campo', async () => {
    salvar.mockResolvedValue(MARCA_PADRAO)
    const { usuario } = montar()
    await usuario.click(botao('Salvar identidade'))
    await within(secao()).findByText('Identidade salva.')
    await usuario.type(campo('Lema'), '!')
    expect(within(secao()).queryByText('Identidade salva.')).toBeNull()
  })
})

describe('IdentidadeMarca: restaurar', () => {
  it('Cancelar fecha a confirmação sem enviar e devolve o foco', async () => {
    const { usuario } = montar(MARCA_SALVA)
    await usuario.click(botao('Restaurar padrão'))
    expect(within(secao()).getByText(PERGUNTA)).toBeVisible()
    await waitFor(() => expect(botao('Cancelar')).toHaveFocus())

    await usuario.click(botao('Cancelar'))
    expect(within(secao()).queryByText(PERGUNTA)).toBeNull()
    expect(restaurar).not.toHaveBeenCalled()
    await waitFor(() => expect(botao('Restaurar padrão')).toHaveFocus())
    expect(campo('Nome da marca')).toHaveValue('Casa da Ana')
  })

  it('Restaurar volta o formulário ao padrão, descarta a prévia e avisa', async () => {
    restaurar.mockResolvedValue(MARCA_PADRAO)
    const { usuario, aoMudarMarca } = montar(MARCA_SALVA)
    await usuario.upload(entradaArquivo(), new File([PNG], 'logo.png', { type: 'image/png' }))
    await within(secao()).findByRole('img', { name: 'Prévia da nova logo' })
    await usuario.click(botao('Restaurar padrão'))
    await usuario.click(botao('Restaurar'))

    expect(restaurar).toHaveBeenCalledTimes(1)
    expect(aoMudarMarca).toHaveBeenCalledWith(MARCA_PADRAO)
    expect(await within(secao()).findByRole('status')).toHaveTextContent(
      'Identidade padrão restaurada.'
    )
    expect(within(secao()).queryByText(PERGUNTA)).toBeNull()
    expect(within(secao()).queryByRole('img', { name: 'Prévia da nova logo' })).toBeNull()
    expect(campo('Nome da marca')).toHaveValue('Bendito Fogão')
    expect(campo('Lema')).toHaveValue('Feito no dia, feito com amor!')
    expect(campo('WhatsApp 1 (opcional)')).toHaveValue('62994007655')
    expect(campo('WhatsApp 2 (opcional)')).toHaveValue('62993239352')
    expect(campo('Instagram (opcional)')).toHaveValue('benditofogaocaseiro2026')
    expect(within(secao()).getByRole('radio', { name: 'Laranja chama' })).toBeChecked()
  })

  it('na falha de rede da restauração avisa e mantém a confirmação aberta', async () => {
    restaurar.mockRejectedValue(new ErroApi(0, { mensagem: 'rede' }))
    const { usuario, aoMudarMarca } = montar(MARCA_SALVA)
    await usuario.click(botao('Restaurar padrão'))
    await usuario.click(botao('Restaurar'))

    expect(await within(secao()).findByRole('alert')).toHaveTextContent(FALHA)
    expect(within(secao()).getByText(PERGUNTA)).toBeVisible()
    expect(aoMudarMarca).not.toHaveBeenCalled()
    expect(campo('Nome da marca')).toHaveValue('Casa da Ana')
  })
})
