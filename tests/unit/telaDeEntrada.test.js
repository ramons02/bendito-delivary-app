import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRAZO_CONFERENCIA_SESSAO_MS } from '../../src/constants/paginaInicial.js'
import { conferirSessaoComPrazo, decidirTelaDeEntrada } from '../../src/utils/telaDeEntrada.js'

const SESSAO = { usuario: 'admin', segundosRestantes: 28800 }

describe('decidirTelaDeEntrada', () => {
  it('devolve sistema só com a sessão', () => {
    expect(decidirTelaDeEntrada(SESSAO)).toBe('sistema')
  })

  it.each([null, undefined, {}, { segundosRestantes: 'sim' }])(
    'devolve inicio para %j',
    (resultado) => {
      expect(decidirTelaDeEntrada(resultado)).toBe('inicio')
    }
  )
})

describe('conferirSessaoComPrazo', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('usa o prazo de 10 segundos', () => {
    expect(PRAZO_CONFERENCIA_SESSAO_MS).toBe(10000)
  })

  it('resolve a sessão como veio', async () => {
    await expect(conferirSessaoComPrazo(async () => SESSAO)).resolves.toBe(SESSAO)
  })

  it('resolve null quando a conferência devolve null', async () => {
    await expect(conferirSessaoComPrazo(async () => null)).resolves.toBeNull()
  })

  it.each([undefined, {}, 'sessao', { segundosRestantes: 'sim' }])(
    'resolve null para outro valor (%j)',
    async (valor) => {
      await expect(conferirSessaoComPrazo(async () => valor)).resolves.toBeNull()
    }
  )

  it('resolve null quando a conferência rejeita', async () => {
    await expect(
      conferirSessaoComPrazo(async () => {
        throw new Error('rede')
      })
    ).resolves.toBeNull()
  })

  it('resolve null quando a conferência lança antes de devolver a promessa', async () => {
    await expect(
      conferirSessaoComPrazo(() => {
        throw new Error('rede')
      })
    ).resolves.toBeNull()
  })

  it('resolve null aos 10000 milissegundos e descarta a resposta atrasada', async () => {
    let responder
    const conferir = () => new Promise((resolver) => (responder = resolver))
    const resultado = vi.fn()

    conferirSessaoComPrazo(conferir).then(resultado)
    await vi.advanceTimersByTimeAsync(9999)
    expect(resultado).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1)
    expect(resultado).toHaveBeenCalledWith(null)

    responder(SESSAO)
    await vi.runAllTimersAsync()
    expect(resultado).toHaveBeenCalledTimes(1)
    expect(resultado).toHaveBeenLastCalledWith(null)
  })

  it('nunca rejeita, nem com rejeição depois do prazo', async () => {
    let rejeitar
    const promessa = conferirSessaoComPrazo(() => new Promise((_, recusar) => (rejeitar = recusar)))
    await vi.advanceTimersByTimeAsync(PRAZO_CONFERENCIA_SESSAO_MS)
    rejeitar(new Error('tarde'))
    await expect(promessa).resolves.toBeNull()
  })
})
