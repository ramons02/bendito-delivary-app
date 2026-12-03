import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormVenda from '../../src/components/FormVenda.jsx'
import { registrarVenda } from '../../src/services/lancamentoService.js'

vi.mock('../../src/services/lancamentoService.js', () => ({
  registrarVenda: vi.fn(),
}))

const ROTULO_RECEBIDO = 'Valor recebido do cliente'

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormVenda, calculadora de troco', () => {
  it('mostra a calculadora só quando a forma é Dinheiro', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    expect(screen.queryByLabelText(ROTULO_RECEBIDO)).not.toBeInTheDocument()

    for (const forma of [
      'PIX',
      'Cartão de Crédito',
      'Cartão de Débito',
      'Voucher/VR',
      'Pago Online no App',
    ]) {
      await user.click(screen.getByRole('radio', { name: forma, exact: true }))
      expect(screen.queryByLabelText(ROTULO_RECEBIDO)).not.toBeInTheDocument()
    }

    await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
    expect(screen.getByLabelText(ROTULO_RECEBIDO)).toBeInTheDocument()
  })

  it('mostra o troco na hora, sem confirmar a venda', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    await user.type(screen.getByLabelText('Valor da venda'), '32,50')
    await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
    await user.type(screen.getByLabelText(ROTULO_RECEBIDO), '50,00')

    expect(screen.getByText('R$ 17,50')).toBeInTheDocument()
    expect(registrarVenda).not.toHaveBeenCalled()
  })

  it('trocar a forma descarta o valor recebido', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
    await user.type(screen.getByLabelText(ROTULO_RECEBIDO), '50,00')
    await user.click(screen.getByRole('radio', { name: 'Cartão de Débito', exact: true }))
    expect(screen.queryByLabelText(ROTULO_RECEBIDO)).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
    expect(screen.getByLabelText(ROTULO_RECEBIDO)).toHaveValue('')
  })

  it('limpa o valor recebido depois de uma venda registrada', async () => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4821, diaId: 17 })
    render(<FormVenda diaId={17} />)

    await user.type(screen.getByLabelText('Valor da venda'), '32,50')
    await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
    await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
    await user.type(screen.getByLabelText(ROTULO_RECEBIDO), '50,00')
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText('Venda registrada.')).toBeInTheDocument()
    expect(registrarVenda).toHaveBeenCalledWith(17, {
      valor: '32,50',
      canal: 'IFOOD',
      formaPagamento: 'DINHEIRO',
      valorRecebido: '50,00',
      descricao: '',
    })
    expect(screen.queryByLabelText(ROTULO_RECEBIDO)).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
    expect(screen.getByLabelText(ROTULO_RECEBIDO)).toHaveValue('')
  })
})
