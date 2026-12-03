import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ListaMovimentos from '../../src/components/ListaMovimentos.jsx'
import { listagemDoExemplo, listagemVazia, normalizar, saida, venda } from './apoioMovimentos.js'

function linhas() {
  return within(screen.getByRole('list')).getAllByRole('listitem')
}

const textoDa = (linha) => normalizar(linha.textContent)

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('ListaMovimentos', () => {
  it('mostra o título e as linhas na ordem recebida, com vendas e saídas distinguíveis', () => {
    render(<ListaMovimentos lista={listagemDoExemplo()} />)

    expect(screen.getByRole('heading', { name: 'Movimentações do dia' })).toBeInTheDocument()
    const [sangria, motoboy, pix, dinheiro] = linhas()
    expect(textoDa(sangria)).toContain('12:30')
    expect(textoDa(sangria)).toContain('Saída')
    expect(textoDa(sangria)).toContain('Sangria · Dinheiro da gaveta')
    expect(textoDa(sangria)).toContain('Saiu R$ 15,00')
    expect(textoDa(motoboy)).toContain('12:10')
    expect(textoDa(motoboy)).toContain('Pagamento de Motoboy · Dinheiro da gaveta')
    expect(textoDa(motoboy)).toContain('Saiu R$ 30,00')
    expect(textoDa(pix)).toContain('11:40')
    expect(textoDa(pix)).toContain('Venda')
    expect(textoDa(pix)).toContain('iFood · PIX')
    expect(textoDa(dinheiro)).toContain('11:02')
    expect(textoDa(dinheiro)).toContain('WhatsApp/Balcão · Dinheiro')
    expect(textoDa(dinheiro)).toContain('Marmita grande')
    expect(textoDa(dinheiro)).toContain('R$ 32,50')
    expect(textoDa(dinheiro)).not.toContain('Saiu')
    expect(dinheiro).toHaveClass('venda')
    expect(motoboy).toHaveClass('saida')
  })

  it('recorta o horário do texto, sem mudar com o fuso do dispositivo', () => {
    vi.stubEnv('TZ', 'Asia/Tokyo')
    render(
      <ListaMovimentos
        lista={{
          diaId: 17,
          estado: 'EM_ANDAMENTO',
          itens: [venda({ registradoEm: '2026-12-01T23:59:59-03:00' })],
        }}
      />
    )

    expect(textoDa(linhas()[0])).toContain('23:59')
  })

  it('mostra a descrição só quando houver', () => {
    render(
      <ListaMovimentos
        lista={{
          diaId: 17,
          estado: 'EM_ANDAMENTO',
          itens: [venda({ id: 1, descricao: null }), saida({ id: 2, descricao: 'Gás' })],
        }}
      />
    )

    const [semDescricao, comDescricao] = linhas()
    expect(semDescricao.querySelectorAll('.mov-desc')).toHaveLength(1)
    expect(textoDa(comDescricao)).toContain('Gás')
  })

  it('mostra recebido e troco só na venda em dinheiro com troco maior que zero', () => {
    render(
      <ListaMovimentos
        lista={{
          diaId: 17,
          estado: 'EM_ANDAMENTO',
          itens: [
            venda({ id: 1 }),
            venda({ id: 2, valorRecebido: '32.50', troco: '0.00' }),
            venda({ id: 3, formaPagamento: 'PIX', valorRecebido: null, troco: null }),
            saida({ id: 4 }),
          ],
        }}
      />
    )

    const [comTroco, exato, digital, gaveta] = linhas()
    expect(textoDa(comTroco)).toContain('Recebido R$ 50,00, troco R$ 17,50')
    expect(textoDa(exato)).not.toContain('Recebido')
    expect(textoDa(digital)).not.toContain('Recebido')
    expect(textoDa(gaveta)).not.toContain('Recebido')
  })

  it('marca a estornada com a etiqueta, o destaque e a data e a hora do estorno', () => {
    render(
      <ListaMovimentos
        lista={{
          diaId: 17,
          estado: 'EM_ANDAMENTO',
          itens: [
            venda({
              id: 1,
              registradoEm: '2026-12-01T23:50:00-03:00',
              estornado: true,
              estornadoEm: '2026-12-02T00:10:05-03:00',
            }),
            venda({ id: 2 }),
          ],
        }}
      />
    )

    const [estornada, valida] = linhas()
    expect(within(estornada).getByText('Estornada')).toBeInTheDocument()
    expect(estornada).toHaveClass('estornada')
    expect(textoDa(estornada)).toContain('Estornada em 02/12/2026 às 00:10')
    expect(textoDa(valida)).not.toContain('Estornada')
  })

  it('mostra a mensagem própria com a lista vazia', () => {
    render(<ListaMovimentos lista={listagemVazia()} />)

    expect(screen.getByText('Ainda não houve lançamentos neste dia.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('mostra o carregamento como estado, sem a mensagem de lista vazia, antes da primeira listagem', () => {
    render(<ListaMovimentos lista={null} />)

    expect(screen.getByRole('status')).toHaveTextContent('Carregando as movimentações do dia.')
    expect(screen.queryByText('Ainda não houve lançamentos neste dia.')).not.toBeInTheDocument()
  })

  it('na falha mantém as linhas, avisa e não mostra a mensagem de lista vazia', () => {
    const { rerender } = render(
      <ListaMovimentos lista={listagemDoExemplo()} falhou onTentarDeNovo={() => {}} />
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível atualizar as movimentações.'
    )
    expect(linhas()).toHaveLength(4)

    rerender(<ListaMovimentos lista={listagemVazia()} falhou onTentarDeNovo={() => {}} />)
    expect(screen.queryByText('Ainda não houve lançamentos neste dia.')).not.toBeInTheDocument()

    rerender(<ListaMovimentos lista={null} falhou tentando onTentarDeNovo={() => {}} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
  })
})
