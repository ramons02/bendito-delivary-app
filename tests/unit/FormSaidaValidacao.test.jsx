import { render, screen } from '@testing-library/react'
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

const DIA_ENCERRADO =
  'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.'

function erroDeCampo(campo, mensagem) {
  return new ErroApi(400, { message: `[${campo}] ${mensagem}`, status: 400 })
}

function conferirDigitadoMantido() {
  expect(screen.getByLabelText('Valor da saída')).toHaveValue('60,00')
  expect(screen.getByRole('radio', { name: 'Pagamento de Motoboy', exact: true })).toHaveAttribute(
    'aria-checked',
    'true'
  )
  expect(screen.getByRole('radio', { name: 'Conta/PIX', exact: true })).toHaveAttribute(
    'aria-checked',
    'true'
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormSaida, validação e recusas', () => {
  it('mostra todos os campos que faltam de uma vez e não chama a API', async () => {
    const user = userEvent.setup()
    render(<FormSaida diaId={17} />)

    await confirmar(user)

    expect(screen.getByText('Informe um valor válido, em reais.')).toBeInTheDocument()
    expect(screen.getByText('Escolha a categoria da saída.')).toBeInTheDocument()
    expect(screen.getByText('Escolha de onde saiu o dinheiro.')).toBeInTheDocument()
    expect(registrarSaida).not.toHaveBeenCalled()
  })

  it('recusa mais de duas casas decimais e valor acima do teto sem chamar a API', async () => {
    const user = userEvent.setup()
    render(<FormSaida diaId={17} />)
    const campo = screen.getByLabelText('Valor da saída')

    await preencherSaida(user, { valor: '10,555' })
    await confirmar(user)
    expect(screen.getByText('Use no máximo duas casas decimais.')).toBeInTheDocument()

    await user.clear(campo)
    await user.type(campo, '99999.999')
    await confirmar(user)
    expect(screen.getByText('Use no máximo duas casas decimais.')).toBeInTheDocument()

    await user.clear(campo)
    await user.type(campo, '100000')
    await confirmar(user)
    expect(
      screen.getByText('O valor da saída deve ser de no máximo R$ 99.999,99.')
    ).toBeInTheDocument()
    expect(registrarSaida).not.toHaveBeenCalled()
  })

  it('o 400 de origem mostra a mensagem junto da origem e mantém o digitado', async () => {
    const user = userEvent.setup()
    registrarSaida.mockRejectedValue(
      erroDeCampo('origemRecurso', 'Origem do recurso inválida.')
    )
    render(<FormSaida diaId={17} />)

    await preencherSaida(user)
    await confirmar(user)

    const grupo = screen.getByRole('radiogroup', { name: 'Origem do recurso' })
    expect(grupo.parentElement).toHaveTextContent('Origem do recurso inválida.')
    conferirDigitadoMantido()
  })

  it('o 400 de um campo que o formulário não tem aparece como aviso geral', async () => {
    const user = userEvent.setup()
    registrarSaida.mockRejectedValue(erroDeCampo('tipo', 'Informe o tipo do lançamento.'))
    render(<FormSaida diaId={17} />)

    await preencherSaida(user)
    await confirmar(user)

    expect(screen.getByRole('alert')).toHaveTextContent('Informe o tipo do lançamento.')
    expect(screen.queryByText('[tipo] Informe o tipo do lançamento.')).not.toBeInTheDocument()
    conferirDigitadoMantido()
  })

  it('a recusa por dia encerrado recarrega o dia e mantém o formulário', async () => {
    const user = userEvent.setup()
    const onAtualizarDia = vi.fn()
    registrarSaida.mockRejectedValue(new ErroApi(422, { sucesso: false, mensagem: DIA_ENCERRADO }))
    render(<FormSaida diaId={17} onAtualizarDia={onAtualizarDia} />)

    await preencherSaida(user)
    await confirmar(user)

    expect(screen.getByText(DIA_ENCERRADO)).toBeInTheDocument()
    expect(onAtualizarDia).toHaveBeenCalledTimes(1)
    conferirDigitadoMantido()
  })

  it('o 404 de dia não encontrado recarrega o dia e mantém o formulário', async () => {
    const user = userEvent.setup()
    const onAtualizarDia = vi.fn()
    registrarSaida.mockRejectedValue(
      new ErroApi(404, { sucesso: false, mensagem: 'Dia não encontrado.' })
    )
    render(<FormSaida diaId={17} onAtualizarDia={onAtualizarDia} />)

    await preencherSaida(user)
    await confirmar(user)

    expect(screen.getByText('Dia não encontrado.')).toBeInTheDocument()
    expect(onAtualizarDia).toHaveBeenCalledTimes(1)
    conferirDigitadoMantido()
  })

  it('uma falha inesperada avisa e mantém o digitado', async () => {
    const user = userEvent.setup()
    registrarSaida
      .mockRejectedValueOnce(new ErroApi(500, { message: 'Erro interno.' }))
      .mockRejectedValueOnce(new ErroApi(0, { mensagem: 'Sem conexão.' }))
    render(<FormSaida diaId={17} />)

    await preencherSaida(user)
    await confirmar(user)
    expect(
      screen.getByText('Não foi possível registrar a saída. Tente de novo.')
    ).toBeInTheDocument()
    conferirDigitadoMantido()

    await confirmar(user)
    expect(
      screen.getByText('Não foi possível registrar a saída. Tente de novo.')
    ).toBeInTheDocument()
    conferirDigitadoMantido()
  })

  it('passa a enviar o dia novo depois que a tela troca de dia', async () => {
    const user = userEvent.setup()
    registrarSaida.mockResolvedValue({ id: 1 })
    const { rerender } = render(<FormSaida diaId={17} />)

    await preencherSaida(user)
    rerender(<FormSaida diaId={18} />)
    await confirmar(user)

    expect(registrarSaida).toHaveBeenCalledWith(18, expect.objectContaining({ valor: '60,00' }))
  })
})
