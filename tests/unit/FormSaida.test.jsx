import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormSaida from '../../src/components/FormSaida.jsx'
import { registrarSaida } from '../../src/services/lancamentoService.js'
import { confirmar, preencherSaida } from './apoioFormSaida.jsx'

vi.mock('../../src/services/lancamentoService.js', () => ({
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormSaida', () => {
  it('envia valor, categoria e origem com os códigos, a descrição e o dia exibido', async () => {
    const user = userEvent.setup()
    const onRegistrar = vi.fn()
    registrarSaida.mockResolvedValue({ id: 4822, tipo: 'SAIDA' })
    render(<FormSaida diaId={17} onRegistrar={onRegistrar} />)

    await preencherSaida(user, { descricao: '  Diária  ' })
    await confirmar(user)

    expect(registrarSaida).toHaveBeenCalledWith(17, {
      valor: '60,00',
      categoria: 'PAGAMENTO_MOTOBOY',
      origemRecurso: 'CONTA_PIX',
      descricao: '  Diária  ',
    })
    expect(onRegistrar).toHaveBeenCalledWith({ id: 4822, tipo: 'SAIDA' })
    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()
  })

  it('a descrição é opcional', async () => {
    const user = userEvent.setup()
    registrarSaida.mockResolvedValue({ id: 4823 })
    render(<FormSaida diaId={17} />)

    await preencherSaida(user, { categoria: 'Compra de Insumos', origem: 'Dinheiro da gaveta' })
    await confirmar(user)

    expect(registrarSaida).toHaveBeenCalledWith(17, {
      valor: '60,00',
      categoria: 'COMPRA_INSUMOS',
      origemRecurso: 'GAVETA',
      descricao: '',
    })
  })

  it('mostra os nomes das categorias e das origens', () => {
    render(<FormSaida diaId={17} />)

    for (const nome of [
      'Pagamento de Motoboy',
      'Compra de Insumos',
      'Compra Emergencial',
      'Outras Despesas',
      'Sangria',
      'Dinheiro da gaveta',
      'Conta/PIX',
    ]) {
      expect(screen.getByRole('radio', { name: nome, exact: true })).toBeInTheDocument()
    }
    expect(screen.getByLabelText('Valor da saída')).toHaveAttribute('inputmode', 'decimal')
  })
})
