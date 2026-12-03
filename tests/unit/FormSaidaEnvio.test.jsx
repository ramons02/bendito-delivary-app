import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormSaida from '../../src/components/FormSaida.jsx'
import { ErroApi } from '../../src/services/api.js'
import { registrarSaida } from '../../src/services/lancamentoService.js'
import { confirmar, preencherSaida } from './apoioFormSaida.jsx'

vi.mock('../../src/services/lancamentoService.js', () => ({
  registrarVenda: vi.fn(),
  registrarSaida: vi.fn(),
}))

function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((ok, falha) => {
    resolver = ok
    rejeitar = falha
  })
  return { promessa, resolver, rejeitar }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormSaida, envio', () => {
  it('limpa o formulário, inclusive a origem, e devolve o foco ao valor', async () => {
    const user = userEvent.setup()
    registrarSaida.mockResolvedValue({ id: 4822 })
    render(<FormSaida diaId={17} />)

    await preencherSaida(user, { descricao: 'Diária' })
    await confirmar(user)

    expect(await screen.findByText('Saída registrada.')).toBeInTheDocument()
    expect(screen.getByLabelText('Valor da saída')).toHaveValue('')
    expect(screen.getByLabelText('Descrição (opcional)')).toHaveValue('')
    expect(
      screen.getByRole('radio', { name: 'Pagamento de Motoboy', exact: true })
    ).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('radio', { name: 'Conta/PIX', exact: true })).toHaveAttribute(
      'aria-checked',
      'false'
    )
    expect(screen.getByLabelText('Valor da saída')).toHaveFocus()
  })

  it('desabilita a confirmação durante o envio e ignora o segundo toque', async () => {
    const user = userEvent.setup()
    const envio = adiado()
    registrarSaida.mockReturnValue(envio.promessa)
    render(<FormSaida diaId={17} />)

    await preencherSaida(user)
    const formulario = screen.getByRole('form', { name: 'Registrar saída' })
    fireEvent.submit(formulario)
    fireEvent.submit(formulario)

    expect(await screen.findByRole('button', { name: 'Registrando...' })).toBeDisabled()
    expect(registrarSaida).toHaveBeenCalledTimes(1)

    envio.resolver({ id: 1 })
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Registrar saída' })).toBeEnabled()
    )
  })

  it('reabilita a confirmação depois de uma recusa e de uma falha', async () => {
    const user = userEvent.setup()
    registrarSaida
      .mockRejectedValueOnce(
        new ErroApi(400, { message: '[categoria] Categoria da saída inválida.' })
      )
      .mockRejectedValueOnce(new ErroApi(0, { mensagem: 'Sem conexão.' }))
    render(<FormSaida diaId={17} />)

    await preencherSaida(user)
    await confirmar(user)
    expect(await screen.findByText('Categoria da saída inválida.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar saída' })).toBeEnabled()

    await confirmar(user)
    expect(
      await screen.findByText('Não foi possível registrar a saída. Tente de novo.')
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar saída' })).toBeEnabled()
    expect(registrarSaida).toHaveBeenCalledTimes(2)
  })
})
