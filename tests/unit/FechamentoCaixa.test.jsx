import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FechamentoCaixa from '../../src/components/FechamentoCaixa.jsx'
import { MENSAGENS_FECHAMENTO, TEXTOS_FECHAMENTO } from '../../src/constants/fechamento.js'
import { MENSAGENS_DIA } from '../../src/constants/venda.js'
import { ErroApi } from '../../src/services/api.js'
import { conferirCaixa, encerrarDia } from '../../src/services/diaService.js'
import { adiada, conferencia, props, semNbsp } from './apoioFechamento.js'

vi.mock('../../src/services/diaService.js', () => ({
  conferirCaixa: vi.fn(),
  encerrarDia: vi.fn(),
}))

const contado = () => screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_CONTADO)
const troco = () => screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_TROCO)
const botao = (nome) => screen.getByRole('button', { name: nome })

async function conferirCom(user, valor, valorTroco) {
  if (valor) await user.type(contado(), valor)
  if (valorTroco) await user.type(troco(), valorTroco)
  await user.click(botao(TEXTOS_FECHAMENTO.CONFERIR))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FechamentoCaixa, fluxo principal', () => {
  it('abre como janela modal, com o foco no contado e sem o valor esperado', () => {
    render(<FechamentoCaixa {...props()} />)
    const janela = screen.getByRole('dialog', { name: TEXTOS_FECHAMENTO.TITULO })
    expect(janela).toHaveAttribute('aria-modal', 'true')
    expect(contado()).toHaveFocus()
    expect(contado()).toHaveAttribute('inputMode', 'decimal')
    expect(troco()).toHaveAttribute('inputMode', 'decimal')
    expect(screen.getByText(TEXTOS_FECHAMENTO.INSTRUCAO)).toBeInTheDocument()
    expect(screen.queryByText(TEXTOS_FECHAMENTO.ESPERADO)).not.toBeInTheDocument()
  })

  it.each([
    ['', '', MENSAGENS_FECHAMENTO.CONTADO_INVALIDO, 'contado'],
    ['abc', '', MENSAGENS_FECHAMENTO.CONTADO_INVALIDO, 'contado'],
    ['-5', '', MENSAGENS_FECHAMENTO.CONTADO_INVALIDO, 'contado'],
    ['10,555', '', MENSAGENS_FECHAMENTO.CASAS, 'contado'],
    ['1.000.000,00', '', MENSAGENS_FECHAMENTO.CONTADO_TETO, 'contado'],
    ['10', 'abc', MENSAGENS_FECHAMENTO.TROCO_INVALIDO, 'troco'],
    ['10', '-1', MENSAGENS_FECHAMENTO.TROCO_INVALIDO, 'troco'],
    ['10', '1,555', MENSAGENS_FECHAMENTO.CASAS, 'troco'],
    ['10', '1000000', MENSAGENS_FECHAMENTO.TROCO_TETO, 'troco'],
  ])(
    'valida na tela o contado %s e o troco %s sem pedir ao servidor',
    async (valor, valorTroco, mensagem, campo) => {
      const user = userEvent.setup()
      render(<FechamentoCaixa {...props()} />)
      await conferirCom(user, valor, valorTroco)
      expect(await screen.findByText(mensagem)).toBeInTheDocument()
      const alvo = campo === 'contado' ? contado() : troco()
      expect(alvo).toHaveAttribute('aria-invalid', 'true')
      expect(contado()).toHaveValue(valor)
      expect(conferirCaixa).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['SOBRA', '5.00', TEXTOS_FECHAMENTO.SOBRA, 'R$ 5,00'],
    ['FALTA', '-5.00', TEXTOS_FECHAMENTO.FALTA, 'R$ 5,00'],
  ])('mostra %s com o valor absoluto da diferença', async (situacao, diferenca, rotulo, valor) => {
    const user = userEvent.setup()
    conferirCaixa.mockResolvedValue(conferencia({ situacao, diferenca }))
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '80', '20')
    expect(await screen.findByText(rotulo)).toBeInTheDocument()
    const destaque = document.querySelector('.resultado-valor')
    expect(semNbsp(destaque.textContent)).toBe(valor)
    expect(semNbsp(screen.getByText(TEXTOS_FECHAMENTO.ESPERADO).nextSibling.textContent)).toBe(
      'R$ 75,00'
    )
    expect(semNbsp(screen.getByText(TEXTOS_FECHAMENTO.CONTADO).nextSibling.textContent)).toBe(
      'R$ 80,00'
    )
    expect(conferirCaixa).toHaveBeenCalledWith(17, { valorContado: '80', trocoInicial: '20' })
  })

  it('mostra o exato sem valor e o esperado negativo', async () => {
    const user = userEvent.setup()
    conferirCaixa.mockResolvedValue(
      conferencia({
        situacao: 'EXATO',
        diferenca: '0.00',
        valorEsperado: '-45.00',
        valorContado: '0.00',
      })
    )
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '0')
    expect(await screen.findByText(TEXTOS_FECHAMENTO.EXATO)).toBeInTheDocument()
    expect(document.querySelector('.resultado-valor')).toBeNull()
    expect(semNbsp(screen.getByText(TEXTOS_FECHAMENTO.ESPERADO).nextSibling.textContent)).toBe(
      '-R$ 45,00'
    )
    expect(screen.getByText(TEXTOS_FECHAMENTO.AVISO_CONFIRMACAO)).toBeInTheDocument()
  })

  it('confirma com os valores da última conferência e avisa a página', async () => {
    const user = userEvent.setup()
    const p = props()
    const resposta = { diaEncerrado: { id: 17 }, diaEmAndamento: { id: 18 } }
    conferirCaixa.mockResolvedValue(conferencia())
    encerrarDia.mockResolvedValue(resposta)
    render(<FechamentoCaixa {...p} />)
    await conferirCom(user, '80', '20')
    await user.click(await screen.findByRole('button', { name: TEXTOS_FECHAMENTO.CONFIRMAR }))
    expect(encerrarDia).toHaveBeenCalledWith(17, {
      valorContado: '80.00',
      trocoInicial: '20.00',
      valorEsperado: '75.00',
    })
    await waitFor(() => expect(p.onEncerrado).toHaveBeenCalledWith(resposta))
  })

  it('400 do servidor aparece no campo indicado', async () => {
    const user = userEvent.setup()
    conferirCaixa.mockRejectedValue(
      new ErroApi(400, { message: '[trocoInicial] Use no máximo duas casas decimais.' })
    )
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '80', '20')
    expect(await screen.findByText(MENSAGENS_FECHAMENTO.CASAS)).toBeInTheDocument()
    expect(troco()).toHaveAttribute('aria-invalid', 'true')
  })

  it('400 de valorEsperado volta à contagem com a mensagem', async () => {
    const user = userEvent.setup()
    conferirCaixa.mockResolvedValue(conferencia())
    encerrarDia.mockRejectedValue(
      new ErroApi(400, {
        message: '[valorEsperado] Confira o caixa antes de confirmar o fechamento.',
      })
    )
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '80', '20')
    await user.click(await screen.findByRole('button', { name: TEXTOS_FECHAMENTO.CONFIRMAR }))
    expect(
      await screen.findByText('Confira o caixa antes de confirmar o fechamento.')
    ).toBeInTheDocument()
    expect(contado()).toHaveValue('80')
  })

  it('desabilita Conferir durante o pedido e reabilita na falha', async () => {
    const user = userEvent.setup()
    const pedido = adiada()
    conferirCaixa.mockReturnValue(pedido.promessa)
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '80')
    expect(botao(TEXTOS_FECHAMENTO.CONFERIR)).toBeDisabled()
    pedido.rejeitar(new ErroApi(0, { mensagem: 'sem rede' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTOS_FECHAMENTO.FALHA_CONFERIR)
    expect(botao(TEXTOS_FECHAMENTO.CONFERIR)).toBeEnabled()
    expect(contado()).toHaveValue('80')
  })

  it('desabilita Confirmar durante o pedido e, no 500, avisa no resultado sem mover o foco', async () => {
    const user = userEvent.setup()
    const pedido = adiada()
    conferirCaixa.mockResolvedValue(conferencia())
    encerrarDia.mockReturnValue(pedido.promessa)
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '80', '20')
    const confirmar = await screen.findByRole('button', { name: TEXTOS_FECHAMENTO.CONFIRMAR })
    await user.click(confirmar)
    expect(confirmar).toBeDisabled()
    pedido.rejeitar(new ErroApi(500, { mensagem: 'Erro interno. Tente novamente em instantes.' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTOS_FECHAMENTO.FALHA_FECHAR)
    expect(confirmar).toBeEnabled()
    expect(confirmar).toHaveFocus()
    expect(screen.getByText(TEXTOS_FECHAMENTO.SOBRA)).toBeInTheDocument()
  })

  it('clique duplo na confirmação gera um único pedido', async () => {
    const user = userEvent.setup()
    const pedido = adiada()
    conferirCaixa.mockResolvedValue(conferencia())
    encerrarDia.mockReturnValue(pedido.promessa)
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '80', '20')
    await user.dblClick(await screen.findByRole('button', { name: TEXTOS_FECHAMENTO.CONFIRMAR }))
    expect(encerrarDia).toHaveBeenCalledTimes(1)
  })

  it('conferência desatualizada volta à contagem com os valores e a mensagem', async () => {
    const user = userEvent.setup()
    conferirCaixa.mockResolvedValue(conferencia())
    encerrarDia.mockRejectedValue(
      new ErroApi(422, { mensagem: MENSAGENS_FECHAMENTO.CONFERENCIA_DESATUALIZADA })
    )
    render(<FechamentoCaixa {...props()} />)
    await conferirCom(user, '80', '20')
    await user.click(await screen.findByRole('button', { name: TEXTOS_FECHAMENTO.CONFIRMAR }))
    expect(
      await screen.findByText(MENSAGENS_FECHAMENTO.CONFERENCIA_DESATUALIZADA)
    ).toBeInTheDocument()
    expect(contado()).toHaveValue('80')
    expect(troco()).toHaveValue('20')
  })

  it.each([
    [422, MENSAGENS_DIA.DIA_JA_ENCERRADO],
    [422, MENSAGENS_DIA.DIA_SEM_MOVIMENTACOES],
    [404, MENSAGENS_DIA.DIA_NAO_ENCONTRADO],
    [404, MENSAGENS_DIA.SEM_DIA_EM_ANDAMENTO],
  ])('recusa de dia %i avisa a página com a mensagem', async (status, mensagem) => {
    const user = userEvent.setup()
    const p = props()
    conferirCaixa.mockRejectedValue(new ErroApi(status, { mensagem }))
    render(<FechamentoCaixa {...p} />)
    await conferirCom(user, '80')
    await waitFor(() => expect(p.onDiaTrocado).toHaveBeenCalledWith(mensagem))
  })
})
