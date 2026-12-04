import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DetalheFechamento from '../../src/components/DetalheFechamento.jsx'
import { ErroApi } from '../../src/services/api.js'
import { obterDetalhe } from '../../src/services/detalheDiaService.js'
import {
  FECHAMENTO_NULO,
  adiado,
  comFechamento,
  detalheDoExemplo,
  normalizar,
} from './apoioDetalhe.js'

vi.mock('../../src/services/detalheDiaService.js', () => ({
  obterDetalhe: vi.fn(),
}))

const ROTULOS = [
  'Troco que estava na gaveta',
  'Vendas em dinheiro',
  'Recebimentos digitais',
  'Total de entradas',
  'Despesas',
  'Sangrias',
  'Resultado do dia',
  'Esperado em gaveta',
  'Contado em gaveta',
]

const FALHA = 'Não foi possível carregar o detalhe do dia.'

function abrir(props = {}) {
  const onFechar = vi.fn()
  const resultado = render(<DetalheFechamento diaId={17} onFechar={onFechar} {...props} />)
  return { onFechar, ...resultado }
}

/** Pares de rótulo e valor da lista de valores, na ordem da tela. */
function valoresDaJanela() {
  const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
  const lista = janela.querySelector('dl')
  return [...lista.querySelectorAll(':scope > div')].map((bloco) => [
    bloco.querySelector('dt').textContent,
    normalizar(bloco.querySelector('dd').textContent),
  ])
}

async function abrirComDetalhe(detalhe) {
  obterDetalhe.mockResolvedValue(detalhe)
  const abertura = abrir()
  await screen.findByRole('heading', { name: /^Vendas de/ })
  return abertura
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('DetalheFechamento', () => {
  it('é uma janela modal com o nome Detalhe do caixa e pede o detalhe do dia', async () => {
    await abrirComDetalhe(detalheDoExemplo())

    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    expect(janela).toHaveAttribute('aria-modal', 'true')
    expect(obterDetalhe).toHaveBeenCalledTimes(1)
    expect(obterDetalhe).toHaveBeenCalledWith(17)
  })

  it('mostra o título e o início e o fechamento recortados do texto', async () => {
    await abrirComDetalhe(detalheDoExemplo())

    expect(screen.getByRole('heading', { name: 'Vendas de 01/12/2026' })).toBeInTheDocument()
    expect(screen.getByText('Dia iniciado às 08:15 e fechado às 22:40')).toBeInTheDocument()
  })

  describe('com o dispositivo em outro fuso', () => {
    let fusoOriginal

    beforeEach(() => {
      fusoOriginal = process.env.TZ
      process.env.TZ = 'Pacific/Kiritimati'
    })

    afterEach(() => {
      if (fusoOriginal === undefined) delete process.env.TZ
      else process.env.TZ = fusoOriginal
    })

    it('não converte a data nem as horas pelo fuso do dispositivo', async () => {
      await abrirComDetalhe(
        detalheDoExemplo({
          dataInicio: '2026-11-28',
          horaInicio: '19:40:00',
          encerradoEm: '2026-11-29T00:30:00-03:00',
        })
      )

      expect(screen.getByRole('heading', { name: 'Vendas de 28/11/2026' })).toBeInTheDocument()
      expect(screen.getByText('Dia iniciado às 19:40 e fechado às 00:30')).toBeInTheDocument()
    })
  })

  it('mostra os nove valores na ordem e com os rótulos da tela', async () => {
    await abrirComDetalhe(detalheDoExemplo())

    expect(valoresDaJanela()).toEqual([
      [ROTULOS[0], 'R$ 50,00'],
      [ROTULOS[1], 'R$ 100,00'],
      [ROTULOS[2], 'R$ 150,00'],
      [ROTULOS[3], 'R$ 250,00'],
      [ROTULOS[4], 'R$ 50,00'],
      [ROTULOS[5], 'R$ 15,00'],
      [ROTULOS[6], 'R$ 200,00'],
      [ROTULOS[7], 'R$ 105,00'],
      [ROTULOS[8], 'R$ 110,00'],
    ])
  })

  it('formata o negativo com o sinal antes do símbolo, sem recalcular', async () => {
    const base = detalheDoExemplo()
    await abrirComDetalhe({
      ...base,
      resumo: { ...base.resumo, resultado: '-5.00', despesas: '1234.56' },
      fechamento: { ...base.fechamento, valorEsperado: '-5.00' },
    })

    const valores = Object.fromEntries(valoresDaJanela())
    expect(valores['Resultado do dia']).toBe('-R$ 5,00')
    expect(valores['Esperado em gaveta']).toBe('-R$ 5,00')
    expect(valores['Despesas']).toBe('R$ 1.234,56')
  })

  it.each([
    ['SOBRA', '5.00', 'Sobra de R$ 5,00'],
    ['FALTA', '-5.00', 'Falta de R$ 5,00'],
    ['EXATO', '0.00', 'Exato'],
  ])('com a situação %s mostra a etiqueta %s', async (situacao, diferenca, texto) => {
    await abrirComDetalhe(comFechamento({ situacao, diferenca }))

    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    expect(within(janela).getByText(texto)).toBeInTheDocument()
  })

  it('sem conferência mostra Não registrado e a etiqueta Sem conferência', async () => {
    await abrirComDetalhe(detalheDoExemplo({ fechamento: FECHAMENTO_NULO }))

    const valores = Object.fromEntries(valoresDaJanela())
    expect(valores['Troco que estava na gaveta']).toBe('Não registrado')
    expect(valores['Esperado em gaveta']).toBe('Não registrado')
    expect(valores['Contado em gaveta']).toBe('Não registrado')
    expect(valores['Vendas em dinheiro']).toBe('R$ 100,00')
    expect(valores['Resultado do dia']).toBe('R$ 200,00')
    expect(screen.getByText('Sem conferência')).toBeInTheDocument()
  })

  it('mostra o troco deixado em branco como R$ 0,00', async () => {
    await abrirComDetalhe(comFechamento({ trocoInicial: '0.00' }))

    expect(Object.fromEntries(valoresDaJanela())['Troco que estava na gaveta']).toBe('R$ 0,00')
  })

  it('não oferece nenhuma ação de escrita, só Voltar ao histórico, a exportação e a impressão', async () => {
    await abrirComDetalhe(detalheDoExemplo())

    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    const botoes = within(janela).getAllByRole('button')
    expect(botoes.map((botao) => botao.textContent)).toEqual([
      'Voltar ao histórico',
      'Exportar CSV',
      'Imprimir',
    ])
    for (const nome of [/Estornar/, /Cancelar/, /Reabrir/, /Reimprimir/, /WhatsApp/]) {
      expect(within(janela).queryByRole('button', { name: nome })).toBeNull()
    }
    expect(janela.querySelector('form, input, select, textarea')).toBeNull()
  })

  it('mostra o carregamento em role status, sem valores nem zeros', async () => {
    const pedido = adiado()
    obterDetalhe.mockReturnValue(pedido.promessa)
    abrir()

    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    expect(within(janela).getByRole('status')).toHaveTextContent('Carregando o detalhe do dia.')
    expect(janela).not.toHaveTextContent(/R\$|0,00/)
    expect(janela.querySelector('dl')).toBeNull()
    expect(within(janela).getByRole('button', { name: 'Voltar ao histórico' })).toBeEnabled()

    await act(async () => pedido.resolver(detalheDoExemplo()))
    expect(within(janela).queryByRole('status')).toBeNull()
    expect(janela.querySelector('dl')).not.toBeNull()
  })

  it.each([
    ['500', new ErroApi(500, { message: 'Erro interno.', status: 500 })],
    ['falha de rede', new ErroApi(0, { mensagem: 'Não foi possível falar com o servidor.' })],
  ])('no %s avisa em role alert, sem valores, com Tentar de novo', async (_, erro) => {
    obterDetalhe.mockRejectedValue(erro)
    abrir()

    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    expect(await within(janela).findByRole('alert')).toHaveTextContent(FALHA)
    expect(janela).not.toHaveTextContent(/R\$|Erro interno|servidor/)
    expect(within(janela).getByRole('button', { name: 'Tentar de novo' })).toBeEnabled()
    expect(within(janela).getByRole('button', { name: 'Voltar ao histórico' })).toBeEnabled()
  })

  it('não move o foco ao mostrar a falha', async () => {
    const pedido = adiado()
    obterDetalhe.mockReturnValue(pedido.promessa)
    abrir()
    const voltar = screen.getByRole('button', { name: 'Voltar ao histórico' })
    voltar.focus()

    await act(async () => pedido.rejeitar(new ErroApi(500, {})))

    expect(screen.getByRole('alert')).toHaveTextContent(FALHA)
    expect(voltar).toHaveFocus()
  })

  it('Tentar de novo fica desabilitado durante o pedido e volta se falhar', async () => {
    const usuario = userEvent.setup()
    obterDetalhe.mockRejectedValueOnce(new ErroApi(500, {}))
    abrir()
    const tentar = await screen.findByRole('button', { name: 'Tentar de novo' })

    const segundo = adiado()
    obterDetalhe.mockReturnValueOnce(segundo.promessa)
    await usuario.click(tentar)
    expect(tentar).toBeDisabled()
    expect(obterDetalhe).toHaveBeenCalledTimes(2)
    expect(obterDetalhe).toHaveBeenLastCalledWith(17)

    await act(async () => segundo.rejeitar(new ErroApi(0, {})))
    expect(tentar).toBeEnabled()
    expect(screen.getByRole('alert')).toHaveTextContent(FALHA)

    obterDetalhe.mockResolvedValueOnce(detalheDoExemplo())
    await usuario.click(tentar)
    expect(await screen.findByRole('heading', { name: 'Vendas de 01/12/2026' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
  })

  it.each([
    [404, 'Dia não encontrado.'],
    [422, 'Este dia ainda não foi encerrado.'],
  ])('no %s mostra a mensagem recebida e só Voltar ao histórico', async (status, mensagem) => {
    obterDetalhe.mockRejectedValue(new ErroApi(status, { sucesso: false, mensagem }))
    abrir()

    const janela = screen.getByRole('dialog', { name: 'Detalhe do caixa' })
    expect(await within(janela).findByRole('alert')).toHaveTextContent(mensagem)
    expect(
      within(janela)
        .getAllByRole('button')
        .map((botao) => botao.textContent)
    ).toEqual(['Voltar ao histórico'])
    expect(janela).not.toHaveTextContent(FALHA)
    expect(janela).not.toHaveTextContent(/R\$/)
  })

  it('Voltar ao histórico e a tecla Esc pedem para fechar', async () => {
    const usuario = userEvent.setup()
    const { onFechar } = await abrirComDetalhe(detalheDoExemplo())

    await usuario.click(screen.getByRole('button', { name: 'Voltar ao histórico' }))
    expect(onFechar).toHaveBeenCalledTimes(1)

    await usuario.keyboard('{Escape}')
    expect(onFechar).toHaveBeenCalledTimes(2)
  })

  it('não tem emoji, travessão nem código de história no texto', async () => {
    await abrirComDetalhe(detalheDoExemplo())

    const texto = screen.getByRole('dialog', { name: 'Detalhe do caixa' }).textContent
    expect(texto).not.toMatch(/[‒-―]/)
    expect(texto).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(texto).not.toMatch(/HU-\d+/)
  })
})
