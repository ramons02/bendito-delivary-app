import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import DetalheFechamento from '../../src/components/DetalheFechamento.jsx'
import { obterDetalhe } from '../../src/services/detalheDiaService.js'
import { MOVIMENTACOES_COM_ESTORNO, detalheDoExemplo, normalizar } from './apoioDetalhe.js'

vi.mock('../../src/services/detalheDiaService.js', () => ({
  obterDetalhe: vi.fn(),
}))

async function abrirCom(movimentacoes) {
  obterDetalhe.mockResolvedValue(detalheDoExemplo({ movimentacoes }))
  render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)
  await screen.findByRole('heading', { name: /^Vendas de/ })
  return screen.getByRole('region', { name: 'Movimentações do dia' })
}

function linhas(secao) {
  return within(secao).getAllByRole('listitem')
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Movimentações do dia no detalhe', () => {
  it('fica dentro da janela, depois dos valores', async () => {
    const secao = await abrirCom(MOVIMENTACOES_COM_ESTORNO)

    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    expect(janela).toContainElement(secao)
    const lista = janela.querySelector('dl')
    expect(lista.compareDocumentPosition(secao) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('lista todas as movimentações na ordem recebida, no formato da listagem do dia', async () => {
    const secao = await abrirCom(MOVIMENTACOES_COM_ESTORNO)

    const [saida, pix, dinheiro] = linhas(secao).map((li) => normalizar(li.textContent))
    expect(linhas(secao)).toHaveLength(3)
    expect(saida).toContain('20:10')
    expect(saida).toContain('Saída')
    expect(saida).toContain('Pagamento de Motoboy · Dinheiro da gaveta')
    expect(saida).toContain('Saiu R$ 15,00')
    expect(pix).toContain('19:30')
    expect(pix).toContain('iFood · PIX')
    expect(pix).toContain('R$ 40,00')
    expect(dinheiro).toContain('12:05')
    expect(dinheiro).toContain('WhatsApp/Balcão · Dinheiro')
    expect(dinheiro).toContain('Marmita grande')
    expect(dinheiro).toContain('R$ 80,00')
  })

  it('marca a estornada com a data e a hora do estorno, mesmo depois da meia-noite', async () => {
    const secao = await abrirCom(MOVIMENTACOES_COM_ESTORNO)

    const [saida, pix, dinheiro] = linhas(secao)
    expect(within(pix).getByText('Estornada')).toBeInTheDocument()
    expect(within(pix).getByText('Estornada em 02/12/2026 às 00:15')).toBeInTheDocument()
    expect(within(saida).queryByText(/Estornada/)).toBeNull()
    expect(within(dinheiro).queryByText(/Estornada/)).toBeNull()
  })

  it('mostra o recebido e o troco da venda em dinheiro', async () => {
    const secao = await abrirCom(MOVIMENTACOES_COM_ESTORNO)

    const dinheiro = linhas(secao)[2]
    expect(normalizar(dinheiro.textContent)).toContain('Recebido R$ 100,00, troco R$ 20,00')
  })

  it('não oferece Estornar em nenhuma linha', async () => {
    const secao = await abrirCom(MOVIMENTACOES_COM_ESTORNO)

    expect(within(secao).queryAllByRole('button')).toHaveLength(0)
    expect(within(secao).queryByText('Estornar')).toBeNull()
  })

  it('sem movimentações mostra a mensagem do dia sem lançamentos', async () => {
    const secao = await abrirCom([])

    expect(within(secao).getByText('Ainda não houve lançamentos neste dia.')).toBeInTheDocument()
    expect(within(secao).queryAllByRole('listitem')).toHaveLength(0)
  })

  it('não mostra a seção enquanto o detalhe carrega', () => {
    obterDetalhe.mockReturnValue(new Promise(() => {}))
    render(<DetalheFechamento diaId={17} onFechar={vi.fn()} />)

    expect(screen.queryByRole('region', { name: 'Movimentações do dia' })).toBeNull()
    expect(screen.queryByText('Carregando as movimentações do dia.')).toBeNull()
  })
})
