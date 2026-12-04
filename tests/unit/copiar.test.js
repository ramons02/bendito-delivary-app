import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copiarTexto } from '../../src/utils/copiar.js'

const TEXTO = 'Olá, Maria!\nFeito no dia, feito com amor!'

/** Troca `navigator.clipboard` pelo valor dado durante o teste. */
function usarAreaDeTransferencia(valor) {
  Object.defineProperty(navigator, 'clipboard', { value: valor, configurable: true })
}

/** Simula `execCommand` registrando a área de texto no momento da cópia. */
function simularExecCommand(resultado) {
  const vistas = []
  document.execCommand = vi.fn(() => {
    const area = document.querySelector('textarea')
    vistas.push({
      area,
      pai: area?.parentElement,
      valor: area?.value,
      somenteLeitura: area?.readOnly,
      inicio: area?.selectionStart,
      fim: area?.selectionEnd,
    })
    if (resultado instanceof Error) throw resultado
    return resultado
  })
  return vistas
}

let anterior

beforeEach(() => {
  anterior = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
})

afterEach(() => {
  if (anterior) Object.defineProperty(navigator, 'clipboard', anterior)
  else delete navigator.clipboard
  delete document.execCommand
  document.body.innerHTML = ''
})

describe('copiarTexto', () => {
  it('devolve true quando a área de transferência aceita, sem a alternativa', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    usarAreaDeTransferencia({ writeText })
    const vistas = simularExecCommand(true)

    expect(await copiarTexto(TEXTO)).toBe(true)
    expect(writeText).toHaveBeenCalledWith(TEXTO)
    expect(vistas).toHaveLength(0)
  })

  it('quando a área de transferência recusa, usa a alternativa e devolve o resultado dela', async () => {
    usarAreaDeTransferencia({ writeText: vi.fn().mockRejectedValue(new Error('negado')) })
    simularExecCommand(true)
    expect(await copiarTexto(TEXTO)).toBe(true)

    simularExecCommand(false)
    expect(await copiarTexto(TEXTO)).toBe(false)
  })

  it('sem a área de transferência, usa a alternativa', async () => {
    usarAreaDeTransferencia(undefined)
    const vistas = simularExecCommand(true)

    expect(await copiarTexto(TEXTO)).toBe(true)
    expect(vistas).toHaveLength(1)
  })

  it('devolve false sem lançar quando as duas falham', async () => {
    usarAreaDeTransferencia({ writeText: vi.fn(() => Promise.reject(new Error('negado'))) })
    simularExecCommand(new Error('sem suporte'))

    await expect(copiarTexto(TEXTO)).resolves.toBe(false)
  })

  it('a área temporária é somente leitura, fica no recipiente com o texto inteiro selecionado e sai depois', async () => {
    usarAreaDeTransferencia(undefined)
    const vistas = simularExecCommand(true)
    const janela = document.createElement('div')
    janela.setAttribute('role', 'dialog')
    const botao = document.createElement('button')
    janela.appendChild(botao)
    document.body.appendChild(janela)
    botao.focus()

    await copiarTexto(TEXTO, janela)

    const [vista] = vistas
    expect(vista.pai).toBe(janela)
    expect(vista.valor).toBe(TEXTO)
    expect(vista.somenteLeitura).toBe(true)
    expect(vista.inicio).toBe(0)
    expect(vista.fim).toBe(TEXTO.length)
    expect(vista.area.isConnected).toBe(false)
    expect(janela.querySelector('textarea')).toBeNull()
    expect(botao).toHaveFocus()
  })

  it('sem recipiente, usa o body, e remove a área também na falha', async () => {
    usarAreaDeTransferencia(undefined)
    const vistas = simularExecCommand(new Error('sem suporte'))
    const botao = document.createElement('button')
    document.body.appendChild(botao)
    botao.focus()

    expect(await copiarTexto(TEXTO)).toBe(false)
    expect(vistas[0].pai).toBe(document.body)
    expect(document.querySelector('textarea')).toBeNull()
    expect(botao).toHaveFocus()
  })
})
