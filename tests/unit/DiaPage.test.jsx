import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MENSAGENS_DIA } from '../../src/constants/venda.js'
import DiaPage from '../../src/pages/DiaPage.jsx'
import { ErroApi } from '../../src/services/api.js'
import { buscarDiaAtual, conferirCaixa, encerrarDia } from '../../src/services/diaService.js'
import { obterResumo } from '../../src/services/resumoDiaService.js'
import { resumoZeradoPorDia } from './apoioResumo.js'
import { registrarVenda } from '../../src/services/lancamentoService.js'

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

async function preencherVenda(user) {
  await user.type(screen.getByLabelText('Valor da venda'), '32,50')
  await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
  await user.click(screen.getByRole('radio', { name: 'PIX', exact: true }))
}

/** Fecha o caixa pela janela da HU-008: conta, confere e confirma. */
async function fecharCaixa(user, contado = '10,00') {
  await user.click(screen.getByRole('button', { name: 'Fechar o caixa do dia' }))
  await user.type(screen.getByLabelText('Dinheiro contado na gaveta'), contado)
  await user.click(screen.getByRole('button', { name: 'Conferir' }))
  await user.click(await screen.findByRole('button', { name: 'Confirmar fechamento' }))
}

beforeEach(() => {
  vi.clearAllMocks()
  conferirCaixa.mockImplementation(async (diaId, { valorContado }) => {
    const valor = valorContado.replace('.', '').replace(',', '.')
    return {
      diaId,
      trocoInicial: '0.00',
      valorEsperado: valor,
      valorContado: valor,
      diferenca: '0.00',
      situacao: 'EXATO',
    }
  })
  obterResumo.mockImplementation(async (diaId) => resumoZeradoPorDia(diaId))
})

describe('DiaPage, encerramento', () => {
  it('depois do encerramento mostra o dia novo zerado e os formulários disponíveis', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(
        dia({ totalLancamentos: 2, totalEntradas: '82.50', resultado: '82.50' })
      )
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    encerrarDia.mockResolvedValue({
      diaEncerrado: dia({ estado: 'ENCERRADO', encerradoEm: '2026-12-02T23:48:12-03:00' }),
      diaEmAndamento: dia({ id: 18, horaInicio: '23:48:12' }),
    })

    render(<DiaPage />)
    await screen.findByText('Vendas de hoje')

    await user.click(screen.getByRole('button', { name: 'Fechar o caixa do dia' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Dinheiro contado na gaveta'), '82,50')
    await user.click(screen.getByRole('button', { name: 'Conferir' }))
    await user.click(await screen.findByRole('button', { name: 'Confirmar fechamento' }))

    expect(
      await screen.findByText('Caixa encerrado. O novo dia já está em andamento.')
    ).toBeInTheDocument()
    expect(encerrarDia).toHaveBeenCalledWith(17, {
      valorContado: '82.50',
      trocoInicial: '0.00',
      valorEsperado: '82.50',
    })
    expect(buscarDiaAtual).toHaveBeenCalledTimes(2)
    expect(await screen.findByText(/Dia em andamento desde 02\/12\/2026 23:48/)).toBeInTheDocument()
    expect((await screen.findAllByText('R$ 0,00')).length).toBeGreaterThanOrEqual(4)
    expect(screen.getByRole('button', { name: 'Fechar o caixa do dia' })).toBeDisabled()
    expect(screen.getByLabelText('Valor da venda')).toBeEnabled()
  })

  it('não deixa fechar um dia sem lançamentos', async () => {
    buscarDiaAtual.mockResolvedValue(dia())

    render(<DiaPage />)
    await screen.findByText('Vendas de hoje')

    expect(screen.getByRole('button', { name: 'Fechar o caixa do dia' })).toBeDisabled()
    expect(screen.getByText('Não há lançamentos para fechar.')).toBeInTheDocument()
  })

  it('recusa de dia já encerrado mostra a mensagem e recarrega o dia atual', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia({ totalLancamentos: 1, totalEntradas: '10.00' }))
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    encerrarDia.mockRejectedValue(
      new ErroApi(422, { sucesso: false, mensagem: MENSAGENS_DIA.DIA_JA_ENCERRADO })
    )

    render(<DiaPage />)
    await screen.findByText('Vendas de hoje')
    await fecharCaixa(user)

    expect(await screen.findByText(MENSAGENS_DIA.DIA_JA_ENCERRADO)).toBeInTheDocument()
    await waitFor(() => expect(buscarDiaAtual).toHaveBeenCalledTimes(2))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText(/Dia em andamento desde 02\/12\/2026 23:48/)).toBeInTheDocument()
  })

  it('venda recusada por dia encerrado recarrega o dia e passa a enviar o dia novo', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockResolvedValueOnce(dia({ id: 17 }))
      .mockResolvedValueOnce(dia({ id: 18, horaInicio: '23:48:12' }))
    registrarVenda.mockRejectedValueOnce(
      new ErroApi(422, { sucesso: false, mensagem: MENSAGENS_DIA.DIA_ENCERRADO })
    )

    render(<DiaPage />)
    await screen.findByText('Vendas de hoje')
    await preencherVenda(user)
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText(MENSAGENS_DIA.DIA_ENCERRADO)).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByText(/Dia em andamento desde 02\/12\/2026 23:48/)).toBeInTheDocument()
    )
    expect(screen.getByLabelText('Valor da venda')).toHaveValue('32,50')

    registrarVenda.mockResolvedValueOnce({ id: 4821, diaId: 18 })
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText('Venda registrada.')).toBeInTheDocument()
    expect(registrarVenda).toHaveBeenLastCalledWith(18, {
      valor: '32,50',
      canal: 'IFOOD',
      formaPagamento: 'PIX',
      valorRecebido: '',
      descricao: '',
    })
  })

  it('erro ao carregar o dia oferece tentar de novo', async () => {
    const user = userEvent.setup()
    buscarDiaAtual
      .mockRejectedValueOnce(
        new ErroApi(500, { mensagem: 'Erro interno. Tente novamente em instantes.' })
      )
      .mockResolvedValueOnce(dia())

    render(<DiaPage />)

    expect(
      await screen.findByText('Erro interno. Tente novamente em instantes.')
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }))

    expect(await screen.findByText('Vendas de hoje')).toBeInTheDocument()
  })
})
