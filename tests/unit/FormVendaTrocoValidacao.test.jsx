import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FormVenda from '../../src/components/FormVenda.jsx'
import { MENSAGENS_DIA, MENSAGENS_VENDA } from '../../src/constants/venda.js'
import { ErroApi } from '../../src/services/api.js'
import { registrarVenda } from '../../src/services/lancamentoService.js'

vi.mock('../../src/services/lancamentoService.js', () => ({
  registrarVenda: vi.fn(),
}))

const ROTULO_RECEBIDO = 'Valor recebido do cliente'

async function preencherDinheiro(user, { valor = '32,50', canal = 'iFood', recebido } = {}) {
  if (valor) await user.type(screen.getByLabelText('Valor da venda'), valor)
  if (canal) await user.click(screen.getByRole('radio', { name: canal, exact: true }))
  await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
  if (recebido) await user.type(screen.getByLabelText(ROTULO_RECEBIDO), recebido)
}

function erroDoRecebido() {
  const campo = screen.getByLabelText(ROTULO_RECEBIDO)
  const id = campo.getAttribute('aria-describedby')
  return id ? document.getElementById(id)?.textContent : null
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FormVenda, validação do valor recebido', () => {
  it('recusa recebido ausente, inválido, com mais de duas casas, acima do teto ou menor', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)
    await preencherDinheiro(user)

    for (const [recebido, mensagem] of [
      ['', MENSAGENS_VENDA.VALOR_RECEBIDO_OBRIGATORIO],
      ['abc', MENSAGENS_VENDA.VALOR_RECEBIDO_INVALIDO],
      ['50,555', MENSAGENS_VENDA.VALOR_RECEBIDO_CASAS_DECIMAIS],
      ['100.000,00', MENSAGENS_VENDA.VALOR_RECEBIDO_ACIMA_DO_LIMITE],
      ['32,49', MENSAGENS_VENDA.VALOR_RECEBIDO_MENOR],
      ['0', MENSAGENS_VENDA.VALOR_RECEBIDO_MENOR],
    ]) {
      const campo = screen.getByLabelText(ROTULO_RECEBIDO)
      await user.clear(campo)
      if (recebido) await user.type(campo, recebido)
      await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

      expect(erroDoRecebido()).toBe(mensagem)
    }
    expect(registrarVenda).not.toHaveBeenCalled()
  })

  it('mostra o recebido junto dos demais campos que faltam', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    await user.click(screen.getByRole('radio', { name: 'Dinheiro', exact: true }))
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(screen.getByText(MENSAGENS_VENDA.VALOR_INVALIDO)).toBeInTheDocument()
    expect(screen.getByText(MENSAGENS_VENDA.CANAL_OBRIGATORIO)).toBeInTheDocument()
    expect(erroDoRecebido()).toBe(MENSAGENS_VENDA.VALOR_RECEBIDO_OBRIGATORIO)
    expect(registrarVenda).not.toHaveBeenCalled()
  })

  it('aceita recebido igual ao valor da venda', async () => {
    const user = userEvent.setup()
    registrarVenda.mockResolvedValue({ id: 4821, diaId: 17 })
    render(<FormVenda diaId={17} />)

    await preencherDinheiro(user, { recebido: '32,50' })
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText('Venda registrada.')).toBeInTheDocument()
    expect(registrarVenda).toHaveBeenCalledTimes(1)
  })

  it('mostra o 400 da API com [valorRecebido] junto do campo e mantém o digitado', async () => {
    const user = userEvent.setup()
    registrarVenda.mockRejectedValue(
      new ErroApi(400, {
        message: '[valorRecebido] O valor recebido é menor que o valor da venda.',
        severity: 'WARNING',
        status: 400,
      })
    )
    render(<FormVenda diaId={17} />)

    await preencherDinheiro(user, { recebido: '50,00' })
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    const bloco = screen.getByLabelText(ROTULO_RECEBIDO).closest('.troco')
    expect(
      await within(bloco).findByText('O valor recebido é menor que o valor da venda.')
    ).toBeInTheDocument()
    expect(screen.getByLabelText(ROTULO_RECEBIDO)).toHaveValue('50,00')
    expect(screen.getByLabelText('Valor da venda')).toHaveValue('32,50')
  })

  it('mantém o recebido depois de uma recusa por outro campo', async () => {
    const user = userEvent.setup()
    render(<FormVenda diaId={17} />)

    await preencherDinheiro(user, { canal: null, recebido: '50,00' })
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(screen.getByText(MENSAGENS_VENDA.CANAL_OBRIGATORIO)).toBeInTheDocument()
    expect(screen.getByLabelText(ROTULO_RECEBIDO)).toHaveValue('50,00')
    expect(registrarVenda).not.toHaveBeenCalled()
  })

  it('mantém o recebido depois de uma recusa por dia encerrado', async () => {
    const user = userEvent.setup()
    const onAtualizarDia = vi.fn().mockResolvedValue(undefined)
    registrarVenda.mockRejectedValue(
      new ErroApi(422, { sucesso: false, mensagem: MENSAGENS_DIA.DIA_ENCERRADO })
    )
    render(<FormVenda diaId={17} onAtualizarDia={onAtualizarDia} />)

    await preencherDinheiro(user, { recebido: '50,00' })
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))

    expect(await screen.findByText(MENSAGENS_DIA.DIA_ENCERRADO)).toBeInTheDocument()
    expect(onAtualizarDia).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText(ROTULO_RECEBIDO)).toHaveValue('50,00')
  })
})
