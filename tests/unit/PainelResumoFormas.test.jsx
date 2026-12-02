import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PainelResumo from '../../src/components/PainelResumo.jsx'
import { criarResumo, resumoDoExemplo } from './apoioResumo.js'

const normalizar = (texto) => texto.replace(/ /g, ' ')

function linhas() {
  const lista = screen.getByRole('list', { name: 'Recebimentos por forma de pagamento' })
  return within(lista)
    .getAllByRole('listitem')
    .map((item) => normalizar(item.textContent))
}

const centavos = (texto) => Number(texto.replace(/[^\d]/g, ''))

describe('PainelResumo, recebimentos por forma de pagamento', () => {
  it('lista as cinco formas com venda, na ordem recebida e com o nome mostrado', () => {
    render(<PainelResumo resumo={resumoDoExemplo()} />)

    expect(linhas()).toEqual([
      'PIXR$ 50,00',
      'Cartão de CréditoR$ 30,00',
      'Cartão de DébitoR$ 20,00',
      'Voucher/VRR$ 10,00',
      'Pago Online no AppR$ 40,00',
    ])
  })

  it('deixa fora da lista a forma sem venda', () => {
    render(
      <PainelResumo
        resumo={criarResumo({
          recebimentosDigitais: '60.00',
          porFormaPagamento: [
            { formaPagamento: 'PIX', total: '50.00' },
            { formaPagamento: 'CARTAO_CREDITO', total: '0.00' },
            { formaPagamento: 'CARTAO_DEBITO', total: '0.00' },
            { formaPagamento: 'VOUCHER_VR', total: '10.00' },
            { formaPagamento: 'PAGO_ONLINE_APP', total: '0.00' },
          ],
        })}
      />
    )

    expect(linhas()).toEqual(['PIXR$ 50,00', 'Voucher/VRR$ 10,00'])
    expect(screen.queryByText('Cartão de Crédito')).not.toBeInTheDocument()
    expect(screen.queryByText('Nada recebido ainda')).not.toBeInTheDocument()
  })

  it('mostra Nada recebido ainda quando nenhuma forma tem total', () => {
    render(<PainelResumo resumo={criarResumo()} />)

    expect(linhas()).toEqual(['Nada recebido ainda'])
  })

  it('a soma dos totais mostrados é igual aos recebimentos digitais', () => {
    const resumo = resumoDoExemplo()
    render(<PainelResumo resumo={resumo} />)

    const lista = screen.getByRole('list', { name: 'Recebimentos por forma de pagamento' })
    const soma = within(lista)
      .getAllByRole('listitem')
      .map((item) => centavos(item.lastChild.textContent))
      .reduce((total, valor) => total + valor, 0)
    expect(soma).toBe(centavos('R$ 150,00'))
    expect(soma).toBe(Math.round(Number(resumo.recebimentosDigitais) * 100))
  })
})
