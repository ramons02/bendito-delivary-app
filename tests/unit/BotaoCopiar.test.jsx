import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BotaoCopiar from '../../src/components/BotaoCopiar.jsx'
import { copiarTexto } from '../../src/utils/copiar.js'

vi.mock('../../src/utils/copiar.js', () => ({ copiarTexto: vi.fn() }))

const ROTULO = 'Copiar mensagem'

const botao = () => screen.getByRole('button')
const aviso = () => screen.getByRole('status')

/** Toca no botão e espera a cópia simulada terminar. */
async function tocar() {
  botao().focus()
  fireEvent.click(botao())
  await act(async () => {})
}

const passar = (ms) => act(() => vi.advanceTimersByTime(ms))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  copiarTexto.mockResolvedValue(true)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('BotaoCopiar', () => {
  it('mostra o rótulo, fora do papel e nunca desabilitado', () => {
    render(<BotaoCopiar texto="Olá" rotulo={ROTULO} />)

    expect(botao()).toHaveTextContent(ROTULO)
    expect(botao()).toHaveAttribute('type', 'button')
    expect(botao()).toHaveClass('nao-imprimir', 'botao-mini')
    expect(botao()).toBeEnabled()
    expect(aviso()).toHaveTextContent('')
  })

  it('com sucesso mostra Copiado por 2000 ms, anuncia e mantém o foco no botão', async () => {
    render(<BotaoCopiar texto="Olá" rotulo={ROTULO} />)

    await tocar()

    expect(copiarTexto).toHaveBeenCalledWith('Olá', undefined)
    expect(botao()).toHaveTextContent('Copiado')
    expect(aviso()).toHaveTextContent('Copiado')
    expect(botao()).toHaveFocus()
    expect(botao()).toBeEnabled()
    await passar(1999)
    expect(botao()).toHaveTextContent('Copiado')
    await passar(1)
    expect(botao()).toHaveTextContent(ROTULO)
    expect(aviso()).toHaveTextContent('')
  })

  it('com falha mostra Não foi possível copiar pelo mesmo tempo', async () => {
    copiarTexto.mockResolvedValue(false)
    render(<BotaoCopiar texto="Olá" rotulo={ROTULO} />)

    await tocar()

    expect(botao()).toHaveTextContent('Não foi possível copiar')
    expect(aviso()).toHaveTextContent('Não foi possível copiar')
    await passar(2000)
    expect(botao()).toHaveTextContent(ROTULO)
  })

  it('um segundo toque aos 1000 ms copia de novo e recomeça a contagem', async () => {
    render(<BotaoCopiar texto="Olá" rotulo={ROTULO} />)

    await tocar()
    await passar(1000)
    await tocar()

    expect(copiarTexto).toHaveBeenCalledTimes(2)
    await passar(1999)
    expect(botao()).toHaveTextContent('Copiado')
    await passar(1)
    expect(botao()).toHaveTextContent(ROTULO)
  })

  it('mudar o texto volta ao rótulo na hora', async () => {
    const { rerender } = render(<BotaoCopiar texto="Olá" rotulo={ROTULO} />)
    await tocar()
    expect(botao()).toHaveTextContent('Copiado')

    rerender(<BotaoCopiar texto="Saiu" rotulo={ROTULO} />)

    expect(botao()).toHaveTextContent(ROTULO)
    expect(aviso()).toHaveTextContent('')
    await passar(2000)
    expect(botao()).toHaveTextContent(ROTULO)
  })

  it('desmontar durante a contagem não gera erro', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<BotaoCopiar texto="Olá" rotulo={ROTULO} />)
    await tocar()

    unmount()
    await passar(2000)

    expect(vi.getTimerCount()).toBe(0)
    expect(erro).not.toHaveBeenCalled()
    erro.mockRestore()
  })

  it('dentro de uma janela, passa a janela como recipiente', async () => {
    render(
      <div role="dialog" aria-label="Pedido 4">
        <BotaoCopiar texto="Olá" rotulo={ROTULO} />
      </div>
    )

    await tocar()

    expect(copiarTexto).toHaveBeenCalledWith('Olá', screen.getByRole('dialog'))
  })
})
