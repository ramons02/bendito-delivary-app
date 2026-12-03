import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { listarEncerrados } from '../../src/services/diaService.js'
import { DIA_16, DIA_17, adiado, respostaHistorico } from './apoioHistorico.js'

vi.mock('../../src/services/diaService.js', () => ({
  listarEncerrados: vi.fn(),
}))

const ULTIMOS_7 = 'Últimos 7 dias'
const ESTE_MES = 'Este mês'
const TUDO = 'Tudo'

function botao(nome) {
  return screen.getByRole('button', { name: nome })
}

function datasDoUltimoPedido() {
  const chamadas = listarEncerrados.mock.calls
  const filtro = chamadas[chamadas.length - 1][0] ?? {}
  return Object.fromEntries(Object.entries(filtro).filter(([, valor]) => valor))
}

async function abrirPagina(resposta = respostaHistorico([DIA_17, DIA_16])) {
  listarEncerrados.mockResolvedValue(resposta)
  render(<HistoricoPage />)
  await screen.findByRole('table')
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('HistoricoPage, atalhos de período', () => {
  it('Últimos 7 dias preenche de seis dias antes de hoje até hoje e pede a lista', async () => {
    const usuario = userEvent.setup()
    await abrirPagina()

    await usuario.click(botao(ULTIMOS_7))

    expect(screen.getByLabelText('De')).toHaveValue('2026-11-25')
    expect(screen.getByLabelText('Até')).toHaveValue('2026-12-01')
    await waitFor(() =>
      expect(datasDoUltimoPedido()).toEqual({ dataInicial: '2026-11-25', dataFinal: '2026-12-01' })
    )
    expect(
      await screen.findByRole('heading', { name: 'Totais do período escolhido' })
    ).toBeInTheDocument()
  })

  it('Este mês preenche do primeiro ao último dia do mês de hoje', async () => {
    const usuario = userEvent.setup()
    await abrirPagina()

    await usuario.click(botao(ESTE_MES))

    expect(screen.getByLabelText('De')).toHaveValue('2026-12-01')
    expect(screen.getByLabelText('Até')).toHaveValue('2026-12-31')
    await waitFor(() =>
      expect(datasDoUltimoPedido()).toEqual({ dataInicial: '2026-12-01', dataFinal: '2026-12-31' })
    )
  })

  it('Tudo esvazia as datas e pede todo o histórico', async () => {
    const usuario = userEvent.setup()
    await abrirPagina()
    await usuario.click(botao(ESTE_MES))
    await screen.findByRole('heading', { name: 'Totais do período escolhido' })
    const pedidosAntes = listarEncerrados.mock.calls.length

    await usuario.click(botao(TUDO))

    expect(screen.getByLabelText('De')).toHaveValue('')
    expect(screen.getByLabelText('Até')).toHaveValue('')
    await waitFor(() => expect(listarEncerrados.mock.calls.length).toBeGreaterThan(pedidosAntes))
    expect(datasDoUltimoPedido()).toEqual({})
    expect(
      await screen.findByRole('heading', { name: 'Totais de todo o histórico' })
    ).toBeInTheDocument()
  })

  it('antes da primeira resposta só Tudo fica habilitado', async () => {
    const pedido = adiado()
    listarEncerrados.mockReturnValue(pedido.promessa)

    render(<HistoricoPage />)

    expect(botao(ULTIMOS_7)).toBeDisabled()
    expect(botao(ESTE_MES)).toBeDisabled()
    expect(botao(TUDO)).toBeEnabled()

    await act(async () => pedido.resolver(respostaHistorico([DIA_17])))
    expect(botao(ULTIMOS_7)).toBeEnabled()
    expect(botao(ESTE_MES)).toBeEnabled()
  })

  it('depois de a primeira resposta falhar os dois atalhos de data continuam desabilitados', async () => {
    listarEncerrados.mockRejectedValue(new ErroApi(500, {}))

    render(<HistoricoPage />)
    await screen.findByRole('alert')

    expect(botao(ULTIMOS_7)).toBeDisabled()
    expect(botao(ESTE_MES)).toBeDisabled()
    expect(botao(TUDO)).toBeEnabled()
  })

  it('usa o hoje da resposta mais recente', async () => {
    const usuario = userEvent.setup()
    await abrirPagina()
    listarEncerrados.mockResolvedValue(respostaHistorico([DIA_17], { hoje: '2027-01-04' }))

    await usuario.click(botao(TUDO))
    await waitFor(() => expect(listarEncerrados).toHaveBeenCalledTimes(2))
    await screen.findByRole('table')
    await usuario.click(botao(ULTIMOS_7))

    expect(screen.getByLabelText('De')).toHaveValue('2026-12-29')
    expect(screen.getByLabelText('Até')).toHaveValue('2027-01-04')
  })

  it('mantém o hoje já recebido quando um pedido seguinte falha', async () => {
    const usuario = userEvent.setup()
    await abrirPagina()
    listarEncerrados.mockRejectedValueOnce(new ErroApi(500, {}))

    await usuario.click(botao(TUDO))
    await screen.findByRole('alert')

    expect(botao(ULTIMOS_7)).toBeEnabled()
    await usuario.click(botao(ESTE_MES))
    expect(screen.getByLabelText('De')).toHaveValue('2026-12-01')
    expect(screen.getByLabelText('Até')).toHaveValue('2026-12-31')
  })
})
