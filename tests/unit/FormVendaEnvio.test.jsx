import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormVenda from '../../src/components/FormVenda.jsx'
import { registrarVenda } from '../../src/services/lancamentoService.js'

vi.mock('../../src/services/lancamentoService.js', () => ({
  registrarVenda: vi.fn(),
}))

async function preencher(user) {
  await user.type(screen.getByLabelText('Valor da venda'), '32,50')
  await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
  await user.click(screen.getByRole('radio', { name: 'PIX', exact: true }))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormVenda, envio', () => {
  it('limpa o formulário, avisa o sucesso e devolve o foco ao valor', async () => {
    const user = userEvent.setup()
    const onRegistrar = vi.fn()
    registrarVenda.mockResolvedValue({ id: 4821, diaId: 17 })
    render(<FormVenda diaId={17} onRegistrar={onRegistrar} />)

    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText('Venda registrada.')).toBeInTheDocument()
    expect(screen.getByLabelText('Valor da venda')).toHaveValue('')
    expect(screen.getByLabelText('Valor da venda')).toHaveFocus()
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument()
    expect(onRegistrar).toHaveBeenCalledWith({ id: 4821, diaId: 17 })
    expect(registrarVenda).toHaveBeenCalledWith(17, {
      valor: '32,50',
      canal: 'IFOOD',
      formaPagamento: 'PIX',
      valorRecebido: '',
      descricao: '',
    })
  })

  it('desabilita a confirmação durante o envio e ignora o segundo toque', async () => {
    const user = userEvent.setup()
    let concluir
    registrarVenda.mockImplementation(
      () =>
        new Promise((resolve) => {
          concluir = resolve
        })
    )
    render(<FormVenda diaId={17} />)

    await preencher(user)
    const formulario = screen.getByRole('form', { name: 'Registrar venda' })

    fireEvent.submit(formulario)
    fireEvent.submit(formulario)

    expect(registrarVenda).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Registrando...' })).toBeDisabled()

    concluir({ id: 4821 })

    expect(await screen.findByText('Venda registrada.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar venda' })).toBeEnabled()
  })
})
