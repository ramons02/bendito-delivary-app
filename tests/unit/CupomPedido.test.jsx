import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CupomPedido from '../../src/components/CupomPedido.jsx'
import { pedidoDoCupom, textoDe } from './apoioPedido.js'

function desenhar(extra) {
  const { container } = render(<CupomPedido pedido={pedidoDoCupom(extra)} />)
  return textoDe(container)
}

/** Posição de cada trecho no texto do cupom, para conferir a ordem. */
function emOrdem(texto, trechos) {
  let desde = 0
  for (const trecho of trechos) {
    const posicao = texto.indexOf(trecho, desde)
    expect(posicao, trecho).toBeGreaterThanOrEqual(0)
    desde = posicao + trecho.length
  }
}

describe('CupomPedido', () => {
  it('mostra os textos do contrato na ordem', () => {
    const texto = desenhar()

    emOrdem(texto, [
      'Bendito Fogão',
      'Marmitaria delivery',
      'Pedido 4',
      '01/12/2026 às 12:35',
      'Cliente: Maria',
      '2 x Marmita grande',
      'R$ 56,00',
      'R$ 28,00 cada',
      '1 x Suco natural',
      'R$ 8,00',
      'R$ 8,00 cada',
      'Total',
      'R$ 64,00',
      'Canal',
      'WhatsApp/Balcão',
      'Pagamento',
      'Dinheiro',
      'Recebido',
      'R$ 100,00',
      'Troco',
      'R$ 36,00',
      'Observação: sem pimenta',
      'WhatsApp 62 99400-7655',
      'WhatsApp 62 99323-9352',
      'Feito no dia, feito com amor!',
    ])
  })

  it('não mostra o telefone nem o cancelado no pedido ativo', () => {
    const texto = desenhar()

    expect(texto).not.toContain('91988887777')
    expect(texto).not.toContain('98888')
    expect(screen.queryByText('Pedido cancelado')).toBeNull()
  })

  it('troco R$ 0,00 em dinheiro com valor exato', () => {
    const texto = desenhar({ valorRecebido: '64.00', troco: '0.00' })

    emOrdem(texto, ['Recebido', 'R$ 64,00', 'Troco', 'R$ 0,00'])
  })

  it('sem Recebido nem Troco fora do dinheiro, e sem Observação com ela nula', () => {
    const texto = desenhar({
      formaPagamento: 'PIX',
      canal: 'IFOOD',
      valorRecebido: null,
      troco: null,
      observacao: null,
    })

    emOrdem(texto, ['Canal', 'iFood', 'Pagamento', 'PIX'])
    expect(screen.queryByText('Recebido')).toBeNull()
    expect(screen.queryByText('Troco')).toBeNull()
    expect(texto).not.toContain('Observação:')
  })

  it('Pedido cancelado só com cancelado verdadeiro, depois do número', () => {
    const texto = desenhar({ cancelado: true, canceladoEm: '2026-12-01T13:00:00-03:00' })

    expect(screen.getByText('Pedido cancelado')).toBeInTheDocument()
    emOrdem(texto, ['Pedido 4', 'Pedido cancelado', 'Cliente: Maria'])
  })

  it('a marca e o lema usam a fonte da marca', () => {
    desenhar()

    expect(screen.getByText('Bendito Fogão')).toHaveClass('cupom-marca')
    expect(screen.getByText('Feito no dia, feito com amor!')).toHaveClass('cupom-rodape')
  })
})
