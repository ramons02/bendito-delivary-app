import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DetalheFechamento from '../../src/components/DetalheFechamento.jsx'
import { ErroApi } from '../../src/services/api.js'
import { obterDetalhe } from '../../src/services/detalheDiaService.js'
import { baixarCsvDetalhe } from '../../src/services/exportacaoService.js'
import { imprimir } from '../../src/utils/impressao.js'
import { adiado, detalheDoExemplo } from './apoioDetalhe.js'

vi.mock('../../src/services/detalheDiaService.js', () => ({
  obterDetalhe: vi.fn(),
}))

vi.mock('../../src/services/exportacaoService.js', () => ({
  baixarCsvLista: vi.fn(),
  baixarCsvDetalhe: vi.fn(),
}))

vi.mock('../../src/utils/impressao.js', () => ({
  imprimir: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  baixarCsvDetalhe.mockResolvedValue(undefined)
})

function janela() {
  return screen.getByRole('dialog', { name: 'Detalhe do caixa' })
}

describe('Exportar CSV no detalhe', () => {
  it('baixa o arquivo do dia exibido, com a data de início para o nome de reserva', async () => {
    const usuario = userEvent.setup()
    obterDetalhe.mockResolvedValue(detalheDoExemplo())
    render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)
    await screen.findByRole('heading', { name: 'Vendas de 01/12/2026' })

    await usuario.click(within(janela()).getByRole('button', { name: 'Exportar CSV' }))

    expect(baixarCsvDetalhe).toHaveBeenCalledWith(17, { dataInicio: '2026-12-01' })
  })

  it('não aparece enquanto o detalhe carrega', () => {
    obterDetalhe.mockReturnValue(adiado().promessa)
    render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)

    expect(within(janela()).queryByRole('button', { name: 'Exportar CSV' })).toBeNull()
  })

  it('não aparece na recusa nem na falha de carregamento', async () => {
    obterDetalhe.mockRejectedValueOnce(
      new ErroApi(422, { sucesso: false, mensagem: 'Este dia ainda não foi encerrado.' })
    )
    const { unmount } = render(<DetalheFechamento diaId={18} onFechar={vi.fn()} />)
    await within(janela()).findByRole('alert')
    expect(within(janela()).queryByRole('button', { name: 'Exportar CSV' })).toBeNull()
    unmount()

    obterDetalhe.mockRejectedValueOnce(new ErroApi(500, null))
    render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)
    await within(janela()).findByRole('alert')
    expect(within(janela()).queryByRole('button', { name: 'Exportar CSV' })).toBeNull()
  })

  it('a falha da exportação avisa sem trocar o detalhe exibido', async () => {
    const usuario = userEvent.setup()
    obterDetalhe.mockResolvedValue(detalheDoExemplo())
    baixarCsvDetalhe.mockRejectedValue(new ErroApi(500, null))
    render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)
    await screen.findByRole('heading', { name: 'Vendas de 01/12/2026' })

    await usuario.click(within(janela()).getByRole('button', { name: 'Exportar CSV' }))

    expect(await within(janela()).findByRole('alert')).toHaveTextContent(
      'Não foi possível exportar o CSV.'
    )
    expect(screen.getByRole('heading', { name: 'Vendas de 01/12/2026' })).toBeInTheDocument()
    expect(obterDetalhe).toHaveBeenCalledTimes(1)
    expect(within(janela()).getByRole('button', { name: 'Exportar CSV' })).toBeEnabled()
  })
})

describe('Imprimir no detalhe', () => {
  it('abre a impressão no modo do detalhe', async () => {
    const usuario = userEvent.setup()
    obterDetalhe.mockResolvedValue(detalheDoExemplo())
    render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)
    await screen.findByRole('heading', { name: 'Vendas de 01/12/2026' })

    await usuario.click(within(janela()).getByRole('button', { name: 'Imprimir' }))

    expect(imprimir).toHaveBeenCalledTimes(1)
    expect(imprimir).toHaveBeenCalledWith('detalhe')
  })

  it('não aparece enquanto o detalhe carrega', () => {
    obterDetalhe.mockReturnValue(adiado().promessa)
    render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)

    expect(within(janela()).queryByRole('button', { name: 'Imprimir' })).toBeNull()
  })
})
