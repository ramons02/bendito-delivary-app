import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormSaida from '../../src/components/FormSaida.jsx'
import { registrarSaida } from '../../src/services/lancamentoService.js'
import { confirmar } from './apoioFormSaida.jsx'

vi.mock('../../src/services/lancamentoService.js', () => ({
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

const radio = (nome) => screen.getByRole('radio', { name: nome, exact: true })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormSaida, sangria', () => {
  it('fixa a origem na gaveta, deixa Conta/PIX indisponível e mostra o texto', async () => {
    const user = userEvent.setup()
    render(<FormSaida diaId={17} />)

    await user.click(radio('Conta/PIX'))
    await user.click(radio('Sangria'))

    expect(radio('Dinheiro da gaveta')).toHaveAttribute('aria-checked', 'true')
    expect(radio('Conta/PIX')).toBeDisabled()
    expect(screen.getByText('Sangria sempre sai do dinheiro da gaveta.')).toBeInTheDocument()
  })

  it('ao trocar para outra categoria a origem continua na gaveta e pode ser mudada', async () => {
    const user = userEvent.setup()
    render(<FormSaida diaId={17} />)

    await user.click(radio('Sangria'))
    await user.click(radio('Compra Emergencial'))

    expect(radio('Dinheiro da gaveta')).toHaveAttribute('aria-checked', 'true')
    expect(radio('Conta/PIX')).toBeEnabled()
    expect(screen.queryByText('Sangria sempre sai do dinheiro da gaveta.')).not.toBeInTheDocument()

    await user.click(radio('Conta/PIX'))
    expect(radio('Conta/PIX')).toHaveAttribute('aria-checked', 'true')
  })

  it('o envio da sangria leva a gaveta', async () => {
    const user = userEvent.setup()
    registrarSaida.mockResolvedValue({ id: 4824 })
    render(<FormSaida diaId={17} />)

    await user.type(screen.getByLabelText('Valor da saída'), '100,00')
    await user.click(radio('Sangria'))
    await confirmar(user)

    expect(registrarSaida).toHaveBeenCalledWith(17, {
      valor: '100,00',
      categoria: 'SANGRIA',
      origemRecurso: 'GAVETA',
      descricao: '',
    })
  })
})
