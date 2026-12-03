import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormVenda from '../../src/components/FormVenda.jsx'
import { MENSAGENS_DIA, MENSAGENS_VENDA } from '../../src/constants/venda.js'
import { ErroApi } from '../../src/services/api.js'
import { registrarVenda } from '../../src/services/lancamentoService.js'

vi.mock('../../src/services/lancamentoService.js', () => ({
  registrarVenda: vi.fn(),
}))

async function preencher(
  user,
  { valor = '32,50', canal = 'iFood', formaPagamento = 'PIX', descricao } = {}
) {
  if (valor) await user.type(screen.getByLabelText('Valor da venda'), valor)
  if (canal) await user.click(screen.getByRole('radio', { name: canal, exact: true }))
  if (formaPagamento) {
    await user.click(screen.getByRole('radio', { name: formaPagamento, exact: true }))
  }
  if (descricao) {
    await user.type(screen.getByLabelText('Pedido ou observação (opcional)'), descricao)
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormVenda, validação', () => {
  it('mostra todos os campos que faltam de uma vez e não chama a API', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(screen.getByText(MENSAGENS_VENDA.VALOR_INVALIDO)).toBeInTheDocument()
    expect(screen.getByText(MENSAGENS_VENDA.CANAL_OBRIGATORIO)).toBeInTheDocument()
    expect(screen.getByText(MENSAGENS_VENDA.FORMA_PAGAMENTO_OBRIGATORIA)).toBeInTheDocument()
    expect(registrarVenda).not.toHaveBeenCalled()
  })

  it('com só o valor preenchido, aponta o canal e a forma de pagamento', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    await user.type(screen.getByLabelText('Valor da venda'), '32,50')
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(screen.queryByText(MENSAGENS_VENDA.VALOR_INVALIDO)).not.toBeInTheDocument()
    expect(screen.getByText(MENSAGENS_VENDA.CANAL_OBRIGATORIO)).toBeInTheDocument()
    expect(screen.getByText(MENSAGENS_VENDA.FORMA_PAGAMENTO_OBRIGATORIA)).toBeInTheDocument()
    expect(registrarVenda).not.toHaveBeenCalled()
  })

  it('recusa valor zero, negativo, com mais de duas casas e acima do teto', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    for (const [valor, mensagem] of [
      ['0', MENSAGENS_VENDA.VALOR_MAIOR_QUE_ZERO],
      ['-5,00', MENSAGENS_VENDA.VALOR_MAIOR_QUE_ZERO],
      ['10,555', MENSAGENS_VENDA.VALOR_CASAS_DECIMAIS],
      ['100000,00', MENSAGENS_VENDA.VALOR_ACIMA_DO_LIMITE],
    ]) {
      const campo = screen.getByLabelText('Valor da venda')
      await user.clear(campo)
      await user.type(campo, valor)
      await user.click(screen.getByRole('radio', { name: 'iFood', exact: true }))
      await user.click(screen.getByRole('radio', { name: 'PIX', exact: true }))
      await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

      expect(screen.getByText(mensagem)).toBeInTheDocument()
      expect(registrarVenda).not.toHaveBeenCalled()
    }
  })

  it('mostra como aviso geral o 400 de um campo que o formulário não tem', async () => {
    const user = userEvent.setup()
    registrarVenda.mockRejectedValue(
      new ErroApi(400, {
        message: '[tipo] Informe o tipo do lançamento.',
        severity: 'WARNING',
        status: 400,
      })
    )
    render(<FormVenda diaId={17} />)

    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText('Informe o tipo do lançamento.')).toBeInTheDocument()
    expect(screen.getByLabelText('Valor da venda')).toHaveValue('32,50')
  })

  it('mantém o que foi digitado quando o servidor recusa um campo', async () => {
    const user = userEvent.setup()
    registrarVenda.mockRejectedValue(
      new ErroApi(400, {
        message: '[descricao] A descrição deve ter no máximo 80 caracteres.',
        severity: 'WARNING',
        status: 400,
      })
    )
    render(<FormVenda diaId={17} />)

    await preencher(user, { descricao: 'a'.repeat(80) })
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(
      await screen.findByText('A descrição deve ter no máximo 80 caracteres.')
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Valor da venda')).toHaveValue('32,50')
    expect(screen.getByRole('radio', { name: 'iFood', exact: true })).toHaveAttribute(
      'aria-checked',
      'true'
    )
    expect(screen.getByLabelText('Pedido ou observação (opcional)')).toHaveValue('a'.repeat(80))
  })

  it('recusa por dia encerrado, recarrega o dia e mantém o formulário', async () => {
    const user = userEvent.setup()
    const onAtualizarDia = vi.fn().mockResolvedValue(undefined)
    registrarVenda.mockRejectedValue(
      new ErroApi(422, { sucesso: false, mensagem: MENSAGENS_DIA.DIA_ENCERRADO })
    )
    render(<FormVenda diaId={17} onAtualizarDia={onAtualizarDia} />)

    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText(MENSAGENS_DIA.DIA_ENCERRADO)).toBeInTheDocument()
    expect(onAtualizarDia).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Valor da venda')).toHaveValue('32,50')
    expect(screen.getByRole('radio', { name: 'iFood', exact: true })).toHaveAttribute(
      'aria-checked',
      'true'
    )
  })

  it('recusa por dia não encontrado, recarrega o dia e mantém o formulário', async () => {
    const user = userEvent.setup()
    const onAtualizarDia = vi.fn().mockResolvedValue(undefined)
    registrarVenda.mockRejectedValue(
      new ErroApi(404, { sucesso: false, mensagem: MENSAGENS_DIA.DIA_NAO_ENCONTRADO })
    )
    render(<FormVenda diaId={999999} onAtualizarDia={onAtualizarDia} />)

    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText(MENSAGENS_DIA.DIA_NAO_ENCONTRADO)).toBeInTheDocument()
    expect(onAtualizarDia).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Valor da venda')).toHaveValue('32,50')
  })
})
