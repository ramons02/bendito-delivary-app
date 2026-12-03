import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HistoricoPage from '../../src/pages/HistoricoPage.jsx'
import { listarEncerrados } from '../../src/services/diaService.js'
import { obterDetalhe } from '../../src/services/detalheDiaService.js'
import { adiado, detalheDoExemplo } from './apoioDetalhe.js'
import { DIA_14, DIA_15, DIA_16, DIA_17, respostaHistorico } from './apoioHistorico.js'

vi.mock('../../src/services/diaService.js', () => ({
  listarEncerrados: vi.fn(),
}))

vi.mock('../../src/services/detalheDiaService.js', () => ({
  obterDetalhe: vi.fn(),
}))

/** Detalhe simulado do dia, com a data de início da linha do histórico. */
function detalheDoDia(dia) {
  return detalheDoExemplo({
    diaId: dia.id,
    dataInicio: dia.dataInicio,
    horaInicio: dia.horaInicio,
    encerradoEm: dia.encerradoEm,
  })
}

function responderPeloFiltro({ dataInicial, dataFinal } = {}) {
  const itens = [DIA_17, DIA_16, DIA_15, DIA_14].filter(
    (dia) =>
      (!dataInicial || dia.dataInicio >= dataInicial) && (!dataFinal || dia.dataInicio <= dataFinal)
  )
  return Promise.resolve(respostaHistorico(itens))
}

/** Botão Ver detalhes da linha que começa pela data informada. */
function verDetalhesDa(data) {
  const linha = screen.getAllByRole('row').find((tr) => tr.textContent.startsWith(data))
  return within(linha).getByRole('button', { name: 'Ver detalhes' })
}

function janela() {
  return screen.queryByRole('dialog', { name: 'Detalhe do caixa' })
}

async function abrirHistorico() {
  render(<HistoricoPage />)
  await screen.findByRole('table')
}

beforeEach(() => {
  vi.clearAllMocks()
  listarEncerrados.mockImplementation(responderPeloFiltro)
  obterDetalhe.mockImplementation(async (diaId) =>
    detalheDoDia([DIA_17, DIA_16, DIA_15, DIA_14].find((dia) => dia.id === diaId))
  )
})

describe('navegação entre o histórico e o detalhe', () => {
  it('Ver detalhes abre a janela do dia da linha', async () => {
    const usuario = userEvent.setup()
    await abrirHistorico()

    await usuario.click(verDetalhesDa('29/11/2026'))

    expect(obterDetalhe).toHaveBeenCalledWith(16)
    expect(
      await within(janela()).findByRole('heading', { name: 'Vendas de 29/11/2026' })
    ).toBeInTheDocument()
  })

  it('o foco vai para o título ao abrir e fica dentro da janela', async () => {
    const usuario = userEvent.setup()
    await abrirHistorico()

    await usuario.click(verDetalhesDa('30/11/2026'))
    const titulo = await within(janela()).findByRole('heading', { name: 'Vendas de 30/11/2026' })

    expect(titulo).toHaveFocus()
    for (let i = 0; i < 4; i += 1) {
      await usuario.tab()
      expect(janela()).toContainElement(document.activeElement)
    }
    for (let i = 0; i < 4; i += 1) {
      await usuario.tab({ shift: true })
      expect(janela()).toContainElement(document.activeElement)
    }
  })

  it('o foco vai para o título mesmo enquanto o detalhe carrega', async () => {
    const usuario = userEvent.setup()
    const pedido = adiado()
    obterDetalhe.mockReturnValueOnce(pedido.promessa)
    await abrirHistorico()

    await usuario.click(verDetalhesDa('30/11/2026'))

    const titulo = within(janela()).getByRole('heading')
    expect(titulo).toHaveFocus()
    await act(async () => pedido.resolver(detalheDoDia(DIA_17)))
    expect(titulo).toHaveTextContent('Vendas de 30/11/2026')
    expect(titulo).toHaveFocus()
  })

  it.each([
    ['Voltar ao histórico', (usuario) => usuario.click(screen.getByText('Voltar ao histórico'))],
    ['a tecla Esc', (usuario) => usuario.keyboard('{Escape}')],
  ])(
    'fechar por %s mantém o filtro, os totais e a lista, sem pedir de novo, e devolve o foco',
    async (_, fechar) => {
      const usuario = userEvent.setup()
      await abrirHistorico()
      fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-11-28' } })
      await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(4))
      const totais = screen.getByRole('region', { name: 'Totais do período escolhido' })
      const totaisAntes = totais.textContent
      const tabelaAntes = screen.getByRole('table').textContent
      const pedidosAntes = listarEncerrados.mock.calls.length

      const origem = verDetalhesDa('29/11/2026')
      await usuario.click(origem)
      await within(janela()).findByRole('heading', { name: 'Vendas de 29/11/2026' })

      await fechar(usuario)

      expect(janela()).toBeNull()
      expect(screen.getByLabelText('De')).toHaveValue('2026-11-28')
      expect(screen.getByRole('region', { name: 'Totais do período escolhido' })).toBe(totais)
      expect(totais.textContent).toBe(totaisAntes)
      expect(screen.getByRole('table').textContent).toBe(tabelaAntes)
      expect(listarEncerrados).toHaveBeenCalledTimes(pedidosAntes)
      expect(verDetalhesDa('29/11/2026')).toBe(origem)
      expect(origem).toHaveFocus()
    }
  )

  it('descarta a resposta de um detalhe já fechado', async () => {
    const usuario = userEvent.setup()
    const lento = adiado()
    obterDetalhe.mockReturnValueOnce(lento.promessa)
    await abrirHistorico()

    await usuario.click(verDetalhesDa('30/11/2026'))
    await usuario.click(screen.getByRole('button', { name: 'Voltar ao histórico' }))
    await act(async () => lento.resolver(detalheDoDia(DIA_17)))

    expect(janela()).toBeNull()
    expect(verDetalhesDa('30/11/2026')).toHaveFocus()
  })

  it('aplica só a resposta do dia aberto por último', async () => {
    const usuario = userEvent.setup()
    const primeiro = adiado()
    const segundo = adiado()
    obterDetalhe.mockReturnValueOnce(primeiro.promessa).mockReturnValueOnce(segundo.promessa)
    await abrirHistorico()

    await usuario.click(verDetalhesDa('30/11/2026'))
    await usuario.click(screen.getByRole('button', { name: 'Voltar ao histórico' }))
    await usuario.click(verDetalhesDa('29/11/2026'))
    await act(async () => segundo.resolver(detalheDoDia(DIA_16)))
    await act(async () => primeiro.resolver(detalheDoDia(DIA_17)))

    expect(within(janela()).getByRole('heading', { name: /^Vendas de/ })).toHaveTextContent(
      'Vendas de 29/11/2026'
    )
    expect(janela()).not.toHaveTextContent('30/11/2026')
    expect(obterDetalhe.mock.calls.map(([diaId]) => diaId)).toEqual([17, 16])
  })

  it('descarta a falha de um detalhe já fechado', async () => {
    const usuario = userEvent.setup()
    const lento = adiado()
    obterDetalhe.mockReturnValueOnce(lento.promessa)
    await abrirHistorico()

    await usuario.click(verDetalhesDa('30/11/2026'))
    await usuario.click(screen.getByRole('button', { name: 'Voltar ao histórico' }))
    await usuario.click(verDetalhesDa('29/11/2026'))
    await within(janela()).findByRole('heading', { name: 'Vendas de 29/11/2026' })
    await act(async () => lento.rejeitar(new Error('falha antiga')))

    expect(within(janela()).queryByRole('alert')).toBeNull()
    expect(within(janela()).getByRole('heading', { name: /^Vendas de/ })).toHaveTextContent(
      'Vendas de 29/11/2026'
    )
  })
})
