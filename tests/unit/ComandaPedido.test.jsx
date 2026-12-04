import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ComandaPedido from '../../src/components/ComandaPedido.jsx'
import { itemDoPedido, pedidoDoCupom, textoDe } from './apoioPedido.js'

function desenhar(extra = {}) {
  const { container } = render(<ComandaPedido pedido={pedidoDoCupom(extra)} />)
  return container.querySelector('.comanda')
}

/** Confere que os trechos aparecem no texto, nesta ordem. */
function emOrdem(texto, trechos) {
  let desde = 0
  for (const trecho of trechos) {
    const posicao = texto.indexOf(trecho, desde)
    expect(posicao, `"${trecho}" depois da posição ${desde} em: ${texto}`).toBeGreaterThanOrEqual(0)
    desde = posicao + trecho.length
  }
}

describe('ComandaPedido', () => {
  it('mostra o conteúdo da cozinha na ordem do contrato', () => {
    const comanda = desenhar()

    emOrdem(textoDe(comanda), [
      'Cozinha',
      'Pedido 4',
      '01/12/2026 às 12:35',
      'WhatsApp/Balcão',
      'Cliente: Maria',
      '2',
      'Marmita grande',
      '1',
      'Suco natural',
      'Observação',
      'sem pimenta',
    ])
    expect(comanda.querySelector('.comanda-numero')).toHaveTextContent('Pedido 4')
    const linhas = [...comanda.querySelectorAll('.comanda-itens li')].map((linha) => [
      linha.querySelector('.comanda-qtd').textContent,
      linha.querySelector('.comanda-nome').textContent,
    ])
    expect(linhas).toEqual([
      ['2', 'Marmita grande'],
      ['1', 'Suco natural'],
    ])
    const quadro = comanda.querySelector('.comanda-obs')
    expect(quadro.querySelector('span')).toHaveTextContent('Observação')
    expect(quadro.querySelector('strong')).toHaveTextContent('sem pimenta')
  })

  it('a data e a hora e o canal ficam na mesma linha', () => {
    const linha = desenhar().querySelector('.comanda-meta')

    expect(textoDe(linha)).toBe('01/12/2026 às 12:35WhatsApp/Balcão')
  })

  it.each([null, ''])('sem o quadro Observação quando a observação é %j', (observacao) => {
    const comanda = desenhar({ observacao })

    expect(comanda.querySelector('.comanda-obs')).toBeNull()
    expect(screen.queryByText('Observação')).toBeNull()
  })

  it('Pedido cancelado só no pedido cancelado', () => {
    expect(textoDe(desenhar())).not.toContain('Pedido cancelado')

    const cancelada = desenhar({ cancelado: true, canceladoEm: '2026-12-01T13:02:00-03:00' })

    emOrdem(textoDe(cancelada), ['Pedido 4', 'Pedido cancelado', '01/12/2026 às 12:35'])
  })

  it('não mostra valor, pagamento, telefone, marca nem lema no pedido em dinheiro com troco', () => {
    const texto = textoDe(desenhar())

    for (const proibido of [
      'R$',
      'Total',
      'Pagamento',
      'Dinheiro',
      'Recebido',
      'Troco',
      '98888',
      '91988887777',
      'Bendito Fogão',
      'Feito no dia, feito com amor!',
    ]) {
      expect(texto).not.toContain(proibido)
    }
  })

  it('mostra a quantidade de dois dígitos', () => {
    const comanda = desenhar({ itens: [itemDoPedido(7, 'Suco natural', '8.00', 12)] })

    expect(comanda.querySelector('.comanda-qtd')).toHaveTextContent('12')
    expect(comanda.querySelector('.comanda-nome')).toHaveTextContent('Suco natural')
  })
})
