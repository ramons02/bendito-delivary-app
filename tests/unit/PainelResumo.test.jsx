import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PainelResumo from '../../src/components/PainelResumo.jsx'
import { formatarMoedaTexto } from '../../src/utils/formato.js'
import { criarResumo, resumoDoExemplo } from './apoioResumo.js'

// O texto de moeda é comparado com o espaço não separável normalizado.
const normalizar = (texto) => texto.replace(/ /g, ' ')

function cartao(rotulo) {
  return screen.getByText(rotulo, { exact: true }).closest('.kpi')
}

function valorDo(rotulo) {
  return normalizar(cartao(rotulo).querySelector('.kpi-valor').textContent)
}

describe('PainelResumo, totais do dia', () => {
  it('mostra os seis totais em reais, como o servidor calculou', () => {
    render(<PainelResumo resumo={resumoDoExemplo()} />)

    expect(valorDo('Dinheiro em gaveta')).toBe('R$ 55,00')
    expect(valorDo('Recebimentos digitais')).toBe('R$ 150,00')
    expect(valorDo('Total de entradas')).toBe('R$ 250,00')
    expect(valorDo('Despesas')).toBe('R$ 50,00')
    expect(valorDo('Sangrias')).toBe('R$ 15,00')
    expect(valorDo('Resultado do dia')).toBe('R$ 200,00')
  })

  it('mostra os negativos com o sinal antes do símbolo', () => {
    render(
      <PainelResumo
        resumo={criarResumo({
          dinheiroEmGaveta: '-50.00',
          resultado: '-1234.56',
          dinheiroEmGavetaNegativo: true,
          resultadoNegativo: true,
        })}
      />
    )

    expect(valorDo('Dinheiro em gaveta')).toBe('-R$ 50,00')
    expect(valorDo('Resultado do dia')).toBe('-R$ 1.234,56')
  })

  it('mostra o início do dia em dd/mm/aaaa hh:mm, montado do texto recebido', () => {
    const fusoOriginal = process.env.TZ
    process.env.TZ = 'Pacific/Kiritimati'
    try {
      render(
        <PainelResumo resumo={criarResumo({ dataInicio: '2026-12-01', horaInicio: '23:59:59' })} />
      )
      expect(screen.getByText('Dia em andamento desde 01/12/2026 23:59')).toBeInTheDocument()
    } finally {
      process.env.TZ = fusoOriginal
    }
  })

  it('não mostra o início do dia quando o dia está encerrado', () => {
    render(<PainelResumo resumo={criarResumo({ estado: 'ENCERRADO' })} />)

    expect(screen.queryByText(/Dia em andamento desde/)).not.toBeInTheDocument()
  })

  it('mostra as notas de cada cartão', () => {
    render(<PainelResumo resumo={resumoDoExemplo()} />)

    expect(normalizar(cartao('Dinheiro em gaveta').textContent)).toContain(
      'Vendas em dinheiro R$ 100,00 menos saídas da gaveta, com sangrias, R$ 45,00'
    )
    expect(
      within(cartao('Resultado do dia')).getByText('Entradas menos despesas')
    ).toBeInTheDocument()
    expect(
      within(cartao('Despesas')).getByText('Motoboy, insumos e outros gastos')
    ).toBeInTheDocument()
    expect(
      within(cartao('Sangrias')).getByText('Retirada de dinheiro, não entra no resultado')
    ).toBeInTheDocument()
  })

  it('mostra todos os totais zerados num dia sem lançamentos', () => {
    render(<PainelResumo resumo={criarResumo()} />)

    for (const rotulo of [
      'Dinheiro em gaveta',
      'Recebimentos digitais',
      'Total de entradas',
      'Despesas',
      'Sangrias',
      'Resultado do dia',
    ]) {
      expect(valorDo(rotulo)).toBe('R$ 0,00')
    }
    expect(screen.getByText('Nada recebido ainda')).toBeInTheDocument()
    expect(screen.queryByText(/Atenção/)).not.toBeInTheDocument()
  })

  it('enquanto o resumo não chegou mostra o carregamento e nenhum zero', () => {
    render(<PainelResumo resumo={null} />)

    expect(screen.getByRole('status')).toHaveTextContent('Carregando os totais do dia.')
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument()
    expect(screen.queryByText('Dinheiro em gaveta')).not.toBeInTheDocument()
  })
})

describe('formatarMoedaTexto', () => {
  it('formata o texto decimal sem somar nem arredondar', () => {
    expect(formatarMoedaTexto('0.00')).toBe('R$ 0,00')
    expect(formatarMoedaTexto('55.00')).toBe('R$ 55,00')
    expect(formatarMoedaTexto('-50.00')).toBe('-R$ 50,00')
    expect(formatarMoedaTexto('1234567.89')).toBe('R$ 1.234.567,89')
    expect(formatarMoedaTexto('99999999999999.99')).toBe('R$ 99.999.999.999.999,99')
    expect(formatarMoedaTexto('-0.00')).toBe('R$ 0,00')
  })
})
