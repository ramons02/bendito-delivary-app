import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import JanelaPedido from '../../src/components/JanelaPedido.jsx'
import { buscarPedido } from '../../src/services/pedidoService.js'
import { imprimir } from '../../src/utils/impressao.js'
import { adiado, falhaDeRede, pedidoDoCupom, recusaApi, textoDe } from './apoioPedido.js'

vi.mock('../../src/services/pedidoService.js', () => ({ buscarPedido: vi.fn() }))
vi.mock('../../src/utils/impressao.js', () => ({ imprimir: vi.fn() }))

const aba = (nome) => screen.getByRole('tab', { name: nome })
const botao = (nome) => screen.queryByRole('button', { name: nome })
const area = () => screen.getByRole('tabpanel')
const temCupom = () => area().querySelector('.cupom') !== null
const temComanda = () => area().querySelector('.comanda') !== null

/** Nomes dos botões da janela, na ordem da tela. */
const botoesDaJanela = () =>
  within(screen.getByRole('dialog'))
    .getAllByRole('button')
    .map((elemento) => elemento.textContent)

function abrirPeloRegistro(props = {}) {
  return render(<JanelaPedido pedido={pedidoDoCupom()} onFechar={vi.fn()} {...props} />)
}

function abrirPelaLeitura() {
  return render(<JanelaPedido diaId={17} pedidoId={312} numero={4} onFechar={vi.fn()} />)
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('seletor do modelo na JanelaPedido', () => {
  it('abre com o seletor Modelo de impressão em Cupom e só o cupom na área', () => {
    abrirPeloRegistro()

    const seletor = screen.getByRole('tablist', { name: 'Modelo de impressão' })
    expect(seletor).toHaveClass('nao-imprimir')
    expect(
      within(seletor)
        .getAllByRole('tab')
        .map((elemento) => elemento.textContent)
    ).toEqual(['Cupom', 'Comanda da cozinha'])
    expect(aba('Cupom')).toHaveAttribute('aria-selected', 'true')
    expect(aba('Comanda da cozinha')).toHaveAttribute('aria-selected', 'false')
    expect(aba('Cupom')).toHaveAttribute('aria-controls', area().id)
    expect(aba('Comanda da cozinha')).toHaveAttribute('aria-controls', area().id)
    expect(screen.getByRole('tabpanel', { name: 'Cupom' })).toBe(area())
    expect(temCupom()).toBe(true)
    expect(temComanda()).toBe(false)
  })

  it('o clique em Comanda da cozinha mostra só a comanda, e Cupom volta', async () => {
    const usuario = userEvent.setup()
    abrirPeloRegistro()

    await usuario.click(aba('Comanda da cozinha'))

    expect(aba('Comanda da cozinha')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'Comanda da cozinha' })).toBe(area())
    expect(temCupom()).toBe(false)
    expect(temComanda()).toBe(true)
    expect(textoDe(area())).toContain('Cozinha')
    expect(textoDe(area())).not.toContain('R$')
    expect(aba('Comanda da cozinha')).toHaveFocus()

    await usuario.click(aba('Cupom'))

    expect(temCupom()).toBe(true)
    expect(temComanda()).toBe(false)
  })

  it('setas, Home e End trocam a aba, o foco e o modelo, e só a escolhida tem tabindex 0', async () => {
    const usuario = userEvent.setup()
    abrirPeloRegistro()
    aba('Cupom').focus()
    expect(aba('Cupom')).toHaveAttribute('tabindex', '0')
    expect(aba('Comanda da cozinha')).toHaveAttribute('tabindex', '-1')

    await usuario.keyboard('{ArrowRight}')
    await waitFor(() => expect(aba('Comanda da cozinha')).toHaveFocus())
    expect(temComanda()).toBe(true)
    expect(aba('Comanda da cozinha')).toHaveAttribute('tabindex', '0')
    expect(aba('Cupom')).toHaveAttribute('tabindex', '-1')

    await usuario.keyboard('{ArrowLeft}')
    await waitFor(() => expect(aba('Cupom')).toHaveFocus())
    expect(temCupom()).toBe(true)

    await usuario.keyboard('{ArrowLeft}')
    await waitFor(() => expect(aba('Comanda da cozinha')).toHaveFocus())
    expect(temComanda()).toBe(true)

    await usuario.keyboard('{Home}')
    await waitFor(() => expect(aba('Cupom')).toHaveFocus())
    expect(temCupom()).toBe(true)

    await usuario.keyboard('{End}')
    await waitFor(() => expect(aba('Comanda da cozinha')).toHaveFocus())
    expect(temComanda()).toBe(true)
  })

  it('o foco começa em Imprimir e o Tab fica preso na janela pela aba escolhida e pelos botões', async () => {
    const usuario = userEvent.setup()
    abrirPeloRegistro()
    await waitFor(() => expect(botao('Imprimir')).toHaveFocus())

    await usuario.click(aba('Comanda da cozinha'))
    const ordem = [
      aba('Comanda da cozinha'),
      screen.getByRole('radio', { name: 'Pedido recebido' }),
      screen.getByRole('link', { name: 'Abrir no WhatsApp' }),
      botao('Copiar mensagem'),
      botao('Copiar comanda em texto'),
      botao('Fechar'),
      botao('Imprimir cupom e comanda'),
      botao('Imprimir'),
    ]
    for (let volta = 0; volta < 2; volta += 1) {
      for (let indice = 1; indice <= ordem.length; indice += 1) {
        await usuario.tab()
        expect(ordem[indice % ordem.length]).toHaveFocus()
      }
    }
    await usuario.tab({ shift: true })
    expect(botao('Imprimir')).toHaveFocus()
    await usuario.tab({ shift: true })
    expect(botao('Imprimir cupom e comanda')).toHaveFocus()
  })

  it('com a comanda escolhida, Imprimir chama imprimir(pedido) uma vez e o foco fica nele', async () => {
    const usuario = userEvent.setup()
    abrirPeloRegistro()
    await usuario.click(aba('Comanda da cozinha'))

    await usuario.click(botao('Imprimir'))

    expect(imprimir).toHaveBeenCalledTimes(1)
    expect(imprimir).toHaveBeenCalledWith('pedido')
    expect(botao('Imprimir')).toHaveFocus()
    expect(temComanda()).toBe(true)
    expect(temCupom()).toBe(false)
  })

  it('os botões ficam fora da área do modelo e são iguais nos dois modelos', async () => {
    const usuario = userEvent.setup()
    abrirPeloRegistro()
    const esperado = [
      'Copiar mensagem',
      'Copiar comanda em texto',
      'Fechar',
      'Imprimir cupom e comanda',
      'Imprimir',
    ]

    expect(botoesDaJanela()).toEqual(esperado)
    expect(within(area()).queryAllByRole('button')).toHaveLength(0)
    for (const nome of esperado) expect(botao(nome)).toHaveClass('nao-imprimir')

    await usuario.click(aba('Comanda da cozinha'))

    expect(botoesDaJanela()).toEqual(esperado)
    expect(within(area()).queryAllByRole('button')).toHaveLength(0)
  })

  it('trocar o modelo não chama a API', async () => {
    const usuario = userEvent.setup()
    abrirPeloRegistro()

    for (let vez = 0; vez < 3; vez += 1) {
      await usuario.click(aba('Comanda da cozinha'))
      await usuario.click(aba('Cupom'))
    }
    aba('Cupom').focus()
    await usuario.keyboard('{ArrowRight}{ArrowLeft}{End}{Home}')

    expect(buscarPedido).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(imprimir).not.toHaveBeenCalled()
  })

  it('reaberta depois de escolher a comanda, volta em Cupom', async () => {
    const usuario = userEvent.setup()
    const { unmount } = abrirPeloRegistro()
    await usuario.click(aba('Comanda da cozinha'))
    unmount()

    abrirPeloRegistro()

    expect(aba('Cupom')).toHaveAttribute('aria-selected', 'true')
    expect(temCupom()).toBe(true)
    expect(temComanda()).toBe(false)
  })
})

describe('seletor na JanelaPedido aberta pela leitura', () => {
  /** Sem seletor, comanda nem `Imprimir cupom e comanda`. */
  function semNadaDaComanda() {
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('tabpanel')).toBeNull()
    expect(document.querySelector('.comanda')).toBeNull()
    expect(botao('Imprimir cupom e comanda')).toBeNull()
  }

  it('enquanto carrega não há seletor, e depois do 200 ele aparece em Cupom', async () => {
    const leitura = adiado()
    buscarPedido.mockReturnValue(leitura.promessa)
    abrirPelaLeitura()

    semNadaDaComanda()

    await act(async () => leitura.resolver(pedidoDoCupom()))

    expect(screen.getByRole('tablist', { name: 'Modelo de impressão' })).toBeInTheDocument()
    expect(aba('Cupom')).toHaveAttribute('aria-selected', 'true')
    expect(temCupom()).toBe(true)
    expect(temComanda()).toBe(false)
    expect(botao('Imprimir cupom e comanda')).toBeInTheDocument()
  })

  it.each([
    ['500', () => recusaApi(500, 'Erro interno. Tente novamente em instantes.')],
    ['falha de rede', falhaDeRede],
    ['404', () => recusaApi(404, 'Pedido não encontrado.')],
  ])('em %s não há seletor, comanda nem Imprimir cupom e comanda', async (_nome, erro) => {
    buscarPedido.mockRejectedValue(erro())
    abrirPelaLeitura()

    await screen.findByRole('alert')

    semNadaDaComanda()
  })
})
