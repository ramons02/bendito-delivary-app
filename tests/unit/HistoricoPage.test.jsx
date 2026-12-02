import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { listarEncerrados } from '../../src/services/diaService.js'

vi.mock('../../src/services/diaService.js', () => ({
  listarEncerrados: vi.fn(),
}))

function dia(extra = {}) {
  return {
    id: 16,
    dataInicio: '2026-12-01',
    horaInicio: '08:10:00',
    estado: 'ENCERRADO',
    encerradoEm: '2026-12-01T22:05:00-03:00',
    totalLancamentos: 3,
    totalEntradas: '120.00',
    totalDespesas: '20.00',
    totalSangrias: '10.00',
    resultado: '100.00',
    ...extra,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('HistoricoPage', () => {
  it('mostra o estado sem dias encerrados', async () => {
    listarEncerrados.mockResolvedValue({ itens: [] })

    render(<HistoricoPage />)

    expect(await screen.findByText('Nenhum dia encerrado até agora.')).toBeInTheDocument()
  })

  it('lista data, hora, encerramento, lançamentos e valores do dia', async () => {
    listarEncerrados.mockResolvedValue({ itens: [dia()] })

    render(<HistoricoPage />)

    expect(await screen.findByText('01/12/2026 às 08:10')).toBeInTheDocument()
    expect(screen.getByText('01/12/2026 às 22:05')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('R$ 120,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 20,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 10,00')).toBeInTheDocument()
    expect(screen.getByText('R$ 100,00')).toBeInTheDocument()
  })

  it('não oferece ação de escrita em dia encerrado', async () => {
    listarEncerrados.mockResolvedValue({ itens: [dia()] })

    render(<HistoricoPage />)
    await screen.findByText('01/12/2026 às 08:10')

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('mostra a mensagem da API quando o histórico falha', async () => {
    listarEncerrados.mockRejectedValue(
      new ErroApi(500, { mensagem: 'Erro interno. Tente novamente em instantes.' })
    )

    render(<HistoricoPage />)

    expect(
      await screen.findByText('Erro interno. Tente novamente em instantes.')
    ).toBeInTheDocument()
  })
})
