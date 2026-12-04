import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import BotaoExportarCsv from '../../src/components/BotaoExportarCsv.jsx'

const FALHA = 'Não foi possível exportar o CSV.'

/** Promessa liberada pelo teste, para segurar o pedido em andamento. */
function pedidoSegurado() {
  let concluir
  let recusar
  const promessa = new Promise((resolver, rejeitar) => {
    concluir = resolver
    recusar = rejeitar
  })
  return { promessa, concluir, recusar }
}

function botao() {
  return screen.getByRole('button', { name: 'Exportar CSV' })
}

describe('BotaoExportarCsv', () => {
  it('mostra Exportar CSV habilitado e sem aviso', () => {
    render(<BotaoExportarCsv aoExportar={vi.fn()} />)

    expect(botao()).toHaveTextContent('Exportar CSV')
    expect(botao()).toBeEnabled()
    expect(botao()).not.toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('fica desabilitado pela propriedade de período vazio e não pede nada', async () => {
    const aoExportar = vi.fn()
    render(<BotaoExportarCsv indisponivel aoExportar={aoExportar} />)

    expect(botao()).toBeDisabled()
    fireEvent.click(botao())
    expect(aoExportar).not.toHaveBeenCalled()
  })

  it('fica desabilitado com aria-busy durante o pedido e volta depois do sucesso', async () => {
    const usuario = userEvent.setup()
    const pedido = pedidoSegurado()
    const aoExportar = vi.fn(() => pedido.promessa)
    render(<BotaoExportarCsv aoExportar={aoExportar} />)

    await usuario.click(botao())

    expect(aoExportar).toHaveBeenCalledTimes(1)
    expect(botao()).toBeDisabled()
    expect(botao()).toHaveAttribute('aria-busy', 'true')

    await act(async () => pedido.concluir())

    expect(botao()).toBeEnabled()
    expect(botao()).not.toHaveAttribute('aria-busy', 'true')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('faz um único pedido no clique duplo', async () => {
    const pedido = pedidoSegurado()
    const aoExportar = vi.fn(() => pedido.promessa)
    render(<BotaoExportarCsv aoExportar={aoExportar} />)

    // Dois toques antes de a tela redesenhar o botão desabilitado.
    act(() => {
      botao().click()
      botao().click()
    })
    fireEvent.click(botao())

    expect(aoExportar).toHaveBeenCalledTimes(1)
    await act(async () => pedido.concluir())
    expect(aoExportar).toHaveBeenCalledTimes(1)
  })

  it('na falha avisa com role alert, sem mover o foco, e volta a ficar habilitado', async () => {
    const usuario = userEvent.setup()
    const pedido = pedidoSegurado()
    render(<BotaoExportarCsv aoExportar={() => pedido.promessa} />)

    await usuario.click(botao())
    expect(botao()).toHaveFocus()
    await act(async () => pedido.recusar(new Error('500')))

    const aviso = screen.getByRole('alert')
    expect(aviso).toHaveTextContent(FALHA)
    expect(botao()).toBeEnabled()
    expect(botao()).not.toHaveAttribute('aria-busy', 'true')
    expect(botao()).toHaveFocus()
    expect(aviso).not.toHaveFocus()
  })

  it('remove o aviso no próximo pedido e o mantém fora depois do sucesso', async () => {
    const usuario = userEvent.setup()
    const primeiro = pedidoSegurado()
    const segundo = pedidoSegurado()
    const aoExportar = vi
      .fn()
      .mockImplementationOnce(() => primeiro.promessa)
      .mockImplementationOnce(() => segundo.promessa)
    render(<BotaoExportarCsv aoExportar={aoExportar} />)

    await usuario.click(botao())
    await act(async () => primeiro.recusar(new Error('rede')))
    expect(screen.getByRole('alert')).toHaveTextContent(FALHA)

    await usuario.click(botao())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(aoExportar).toHaveBeenCalledTimes(2)

    await act(async () => segundo.concluir())
    expect(screen.queryByRole('alert')).toBeNull()
    expect(botao()).toBeEnabled()
  })

  it('não avisa nem atualiza depois de desmontado', async () => {
    const usuario = userEvent.setup()
    const pedido = pedidoSegurado()
    const erros = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = render(<BotaoExportarCsv aoExportar={() => pedido.promessa} />)

    await usuario.click(botao())
    unmount()
    await act(async () => pedido.recusar(new Error('500')))

    expect(screen.queryByRole('alert')).toBeNull()
    expect(erros).not.toHaveBeenCalled()
    erros.mockRestore()
  })
})
