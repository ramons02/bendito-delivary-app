import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MENSAGENS_DIA } from '../../src/constants/venda.js'
import DiaPage from '../../src/pages/DiaPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { buscarDiaAtual } from '../../src/services/diaService.js'
import { registrarVenda } from '../../src/services/lancamentoService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { resumoZeradoPorDia } from './apoioResumo.js'

// HU-002, T030: a aba aberta antes do fechamento recebe a recusa da API,
// mostra a mensagem fixa e recarrega o dia atual, sem perder o que foi digitado.

vi.mock('../../src/services/diaService.js', () => ({
  buscarDiaAtual: vi.fn(),
  conferirCaixa: vi.fn(),
  encerrarDia: vi.fn(),
}))

vi.mock('../../src/services/resumoDiaService.js', () => ({
  obterResumo: vi.fn(),
}))

vi.mock('../../src/services/lancamentoService.js', () => ({
  listar: vi.fn(async (diaId) => ({ diaId, estado: 'EM_ANDAMENTO', itens: [] })),
  registrarVenda: vi.fn(),
}))

function dia(extra = {}) {
  return {
    id: 17,
    ativo: true,
    dataInicio: '2026-12-02',
    horaInicio: '08:15:00',
    estado: 'EM_ANDAMENTO',
    encerradoEm: null,
    iniciadoEmDataAnterior: false,
    totalLancamentos: 0,
    totalEntradas: '0.00',
    totalDespesas: '0.00',
    totalSangrias: '0.00',
    resultado: '0.00',
    ...extra,
  }
}

async function registrarVendaPix(user) {
  await user.type(screen.getByLabelText('Valor da venda'), '32,50')
  await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
  await user.click(screen.getByRole('radio', { name: 'PIX', exact: true }))
  await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
})

describe('aba aberta antes do fechamento', () => {
  it.each([
    ['dia encerrado', 422, MENSAGENS_DIA.DIA_ENCERRADO],
    ['dia não encontrado', 404, MENSAGENS_DIA.DIA_NAO_ENCONTRADO],
  ])(
    'recusa por %s mostra a mensagem, recarrega o dia e envia ao dia novo',
    async (_caso, status, mensagem) => {
      const user = userEvent.setup()
      buscarDiaAtual
        .mockResolvedValue(dia({ id: 18, horaInicio: '23:48:12' }))
        .mockResolvedValueOnce(dia({ id: 17 }))
      registrarVenda.mockRejectedValueOnce(new ErroApi(status, { sucesso: false, mensagem }))

      render(<DiaPage />)
      await screen.findByText('Vendas de hoje')
      await registrarVendaPix(user)

      expect(await screen.findByText(mensagem)).toBeInTheDocument()
      await waitFor(() => expect(buscarDiaAtual).toHaveBeenCalledTimes(2))
      expect(registrarVenda).toHaveBeenCalledWith(17, expect.anything())
      expect(
        await screen.findByText(/Dia em andamento desde 02\/12\/2026 23:48/)
      ).toBeInTheDocument()
      expect(screen.getByLabelText('Valor da venda')).toHaveValue('32,50')

      registrarVenda.mockResolvedValueOnce({ id: 4821, diaId: 18 })
      await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

      expect(await screen.findByText('Venda registrada.')).toBeInTheDocument()
      expect(registrarVenda).toHaveBeenLastCalledWith(
        18,
        expect.objectContaining({ valor: '32,50' })
      )
    }
  )

  it('outra recusa (404 com outra mensagem) não recarrega o dia', async () => {
    const user = userEvent.setup()
    buscarDiaAtual.mockResolvedValue(dia({ id: 17 }))
    registrarVenda.mockRejectedValueOnce(
      new ErroApi(404, { sucesso: false, mensagem: 'Recurso não encontrado.' })
    )

    render(<DiaPage />)
    await screen.findByText('Vendas de hoje')
    await registrarVendaPix(user)

    expect(await screen.findByText('Recurso não encontrado.')).toBeInTheDocument()
    expect(buscarDiaAtual).toHaveBeenCalledTimes(1)
  })
})
