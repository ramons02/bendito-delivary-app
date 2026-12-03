import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FechamentoCaixa from '../../src/components/FechamentoCaixa.jsx'
import { TEXTOS_FECHAMENTO } from '../../src/constants/fechamento.js'
import { conferirCaixa, encerrarDia } from '../../src/services/diaService.js'
import { conferencia, props } from './apoioFechamento.js'

vi.mock('../../src/services/diaService.js', () => ({
  conferirCaixa: vi.fn(),
  encerrarDia: vi.fn(),
}))

const contado = () => screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_CONTADO)
const troco = () => screen.getByLabelText(TEXTOS_FECHAMENTO.ROTULO_TROCO)

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FechamentoCaixa, recontar e cancelar', () => {
  it('Recontar volta à contagem com os valores e o foco no contado, sem pedido', async () => {
    const user = userEvent.setup()
    conferirCaixa
      .mockResolvedValueOnce(conferencia())
      .mockResolvedValueOnce(
        conferencia({ valorContado: '70.00', diferenca: '-5.00', situacao: 'FALTA' })
      )
    render(<FechamentoCaixa {...props()} />)
    await user.type(contado(), '80')
    await user.type(troco(), '20')
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CONFERIR }))
    await user.click(await screen.findByRole('button', { name: TEXTOS_FECHAMENTO.RECONTAR }))

    expect(contado()).toHaveValue('80')
    expect(troco()).toHaveValue('20')
    expect(contado()).toHaveFocus()
    expect(conferirCaixa).toHaveBeenCalledTimes(1)

    await user.clear(contado())
    await user.type(contado(), '70')
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CONFERIR }))
    expect(await screen.findByText(TEXTOS_FECHAMENTO.FALTA)).toBeInTheDocument()
    expect(encerrarDia).not.toHaveBeenCalled()
  })

  it('Cancelar na contagem e no resultado chama onCancelar sem pedido', async () => {
    const user = userEvent.setup()
    const p = props()
    conferirCaixa.mockResolvedValue(conferencia())
    render(<FechamentoCaixa {...p} />)
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CANCELAR }))
    expect(p.onCancelar).toHaveBeenCalledTimes(1)
    expect(conferirCaixa).not.toHaveBeenCalled()

    await user.type(contado(), '80')
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CONFERIR }))
    await screen.findByText(TEXTOS_FECHAMENTO.SOBRA)
    await user.click(screen.getByRole('button', { name: TEXTOS_FECHAMENTO.CANCELAR }))
    expect(p.onCancelar).toHaveBeenCalledTimes(2)
    expect(encerrarDia).not.toHaveBeenCalled()
  })
})
