import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ItensVendidosHoje from '../../src/components/ItensVendidosHoje.jsx'
import { obter } from '../../src/services/itensVendidosService.js'
import { adiado, falhaDeRede, recusaApi, relacaoVazia } from './apoioPedido.js'

vi.mock('../../src/services/itensVendidosService.js', () => ({ obter: vi.fn() }))

const CARREGANDO = 'Carregando os itens vendidos.'
const FALHA = 'Não foi possível carregar os itens vendidos.'

function relacao(itens, total, diaId = 17) {
  return { diaId, itens, total }
}

const DO_GUIA = relacao(
  [
    { nome: 'Marmita grande', quantidade: 3, valor: '84.00' },
    { nome: 'Suco natural', quantidade: 1, valor: '8.00' },
  ],
  { quantidade: 4, valor: '92.00' }
)

const COM_MAIS_UM_SUCO = relacao(
  [
    { nome: 'Marmita grande', quantidade: 3, valor: '84.00' },
    { nome: 'Suco natural', quantidade: 2, valor: '16.00' },
  ],
  { quantidade: 5, valor: '100.00' }
)

const normalizar = (texto) => texto.replace(/ /g, ' ')

function secao() {
  return screen.getByRole('region', { name: 'Itens vendidos hoje' })
}

/** Linhas do corpo da tabela, como `[nome, quantidade, valor]`. */
function linhas() {
  return [...secao().querySelectorAll('tbody tr')].map((linha) =>
    [...linha.querySelectorAll('td')].map((celula) => normalizar(celula.textContent))
  )
}

function rodape() {
  const linha = secao().querySelector('tfoot tr')
  return [...linha.querySelectorAll('th')].map((celula) => normalizar(celula.textContent))
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('ItensVendidosHoje', () => {
  it('tem o título Itens vendidos hoje e pede a relação do dia ao montar', async () => {
    obter.mockResolvedValue(DO_GUIA)
    render(<ItensVendidosHoje diaId={17} recarga={0} />)

    expect(screen.getByRole('heading', { name: 'Itens vendidos hoje' })).toBeInTheDocument()
    expect(obter).toHaveBeenCalledTimes(1)
    expect(obter).toHaveBeenCalledWith(17)
    await screen.findByRole('table')
    expect(linhas()).toEqual([
      ['Marmita grande', '3', 'R$ 84,00'],
      ['Suco natural', '1', 'R$ 8,00'],
    ])
    expect(rodape()).toEqual(['Total de itens', '4', 'R$ 92,00'])
  })

  it('mostra o carregamento em status no primeiro pedido, sem tabela e sem zeros', async () => {
    const pedido = adiado()
    obter.mockReturnValue(pedido.promessa)
    render(<ItensVendidosHoje diaId={17} recarga={0} />)

    expect(within(secao()).getByRole('status')).toHaveTextContent(CARREGANDO)
    expect(screen.queryByRole('table')).toBeNull()
    expect(secao().textContent).not.toMatch(/R\$|0,00/)
    expect(screen.queryByText('Ainda não há itens vendidos.')).toBeNull()

    await act(async () => pedido.resolver(DO_GUIA))
    expect(screen.queryByText(CARREGANDO)).toBeNull()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it('mostra Ainda não há itens vendidos. com a relação vazia', async () => {
    obter.mockResolvedValue(relacaoVazia())
    render(<ItensVendidosHoje diaId={17} recarga={0} />)

    expect(await screen.findByText('Ainda não há itens vendidos.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('pede de novo quando a recarga muda, mantendo a tabela anterior até a resposta', async () => {
    obter.mockResolvedValueOnce(DO_GUIA)
    const { rerender } = render(<ItensVendidosHoje diaId={17} recarga={0} />)
    await screen.findByRole('table')

    const nova = adiado()
    obter.mockReturnValueOnce(nova.promessa)
    rerender(<ItensVendidosHoje diaId={17} recarga={1} />)

    expect(obter).toHaveBeenCalledTimes(2)
    expect(obter).toHaveBeenLastCalledWith(17)
    expect(screen.queryByText(CARREGANDO)).toBeNull()
    expect(linhas()).toEqual([
      ['Marmita grande', '3', 'R$ 84,00'],
      ['Suco natural', '1', 'R$ 8,00'],
    ])

    await act(async () => nova.resolver(COM_MAIS_UM_SUCO))
    expect(linhas()).toEqual([
      ['Marmita grande', '3', 'R$ 84,00'],
      ['Suco natural', '2', 'R$ 16,00'],
    ])
    expect(rodape()).toEqual(['Total de itens', '5', 'R$ 100,00'])
  })

  it('pede a relação do dia novo quando o diaId muda, começando pelo carregamento', async () => {
    obter.mockResolvedValueOnce(DO_GUIA)
    const { rerender } = render(<ItensVendidosHoje diaId={17} recarga={0} />)
    await screen.findByRole('table')

    const nova = adiado()
    obter.mockReturnValueOnce(nova.promessa)
    rerender(<ItensVendidosHoje diaId={18} recarga={0} />)

    expect(obter).toHaveBeenLastCalledWith(18)
    expect(screen.getByRole('status')).toHaveTextContent(CARREGANDO)
    expect(screen.queryByRole('table')).toBeNull()

    await act(async () => nova.resolver(relacaoVazia(18)))
    expect(screen.getByText('Ainda não há itens vendidos.')).toBeInTheDocument()
  })

  it('não pede nada sem dia', () => {
    render(<ItensVendidosHoje diaId={null} recarga={0} />)
    expect(obter).not.toHaveBeenCalled()
  })

  it('aplica só a resposta mais recente com duas recargas sobrepostas', async () => {
    obter.mockResolvedValueOnce(relacaoVazia())
    const { rerender } = render(<ItensVendidosHoje diaId={17} recarga={0} />)
    await screen.findByText('Ainda não há itens vendidos.')

    const primeira = adiado()
    const segunda = adiado()
    obter.mockReturnValueOnce(primeira.promessa).mockReturnValueOnce(segunda.promessa)
    rerender(<ItensVendidosHoje diaId={17} recarga={1} />)
    rerender(<ItensVendidosHoje diaId={17} recarga={2} />)
    expect(obter).toHaveBeenCalledTimes(3)

    await act(async () => segunda.resolver(COM_MAIS_UM_SUCO))
    await act(async () => primeira.resolver(DO_GUIA))
    expect(rodape()).toEqual(['Total de itens', '5', 'R$ 100,00'])
  })

  it('a falha que chega atrasada não apaga a resposta mais recente', async () => {
    obter.mockResolvedValueOnce(relacaoVazia())
    const { rerender } = render(<ItensVendidosHoje diaId={17} recarga={0} />)
    await screen.findByText('Ainda não há itens vendidos.')

    const primeira = adiado()
    obter.mockReturnValueOnce(primeira.promessa).mockResolvedValueOnce(DO_GUIA)
    rerender(<ItensVendidosHoje diaId={17} recarga={1} />)
    rerender(<ItensVendidosHoje diaId={17} recarga={2} />)
    await screen.findByRole('table')

    await act(async () => primeira.rejeitar(falhaDeRede()))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(rodape()).toEqual(['Total de itens', '4', 'R$ 92,00'])
  })

  it.each([
    ['404', () => recusaApi(404, 'Dia não encontrado.')],
    ['500', () => recusaApi(500, 'Erro interno.')],
    ['falha de rede', falhaDeRede],
  ])(
    'na falha (%s) mostra o aviso em alert com Tentar de novo, sem tabela e sem mover o foco',
    async (_nome, falha) => {
      obter.mockRejectedValue(falha())
      render(
        <>
          <button type="button">Antes</button>
          <ItensVendidosHoje diaId={17} recarga={0} />
        </>
      )
      const antes = screen.getByRole('button', { name: 'Antes' })
      antes.focus()

      expect(await within(secao()).findByRole('alert')).toHaveTextContent(FALHA)
      expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled()
      expect(screen.queryByRole('table')).toBeNull()
      expect(screen.queryByText(CARREGANDO)).toBeNull()
      expect(screen.queryByText('Ainda não há itens vendidos.')).toBeNull()
      expect(antes).toHaveFocus()
    }
  )

  it('na recarga que falha esconde a tabela e mostra o aviso', async () => {
    obter.mockResolvedValueOnce(DO_GUIA)
    const { rerender } = render(<ItensVendidosHoje diaId={17} recarga={0} />)
    await screen.findByRole('table')

    obter.mockRejectedValueOnce(recusaApi(500, 'Erro interno.'))
    rerender(<ItensVendidosHoje diaId={17} recarga={1} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(FALHA)
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('Tentar de novo fica indisponível durante o pedido e a tabela volta no sucesso', async () => {
    const usuario = userEvent.setup()
    obter.mockRejectedValueOnce(falhaDeRede())
    render(<ItensVendidosHoje diaId={17} recarga={0} />)
    const tentar = await screen.findByRole('button', { name: 'Tentar de novo' })

    const nova = adiado()
    obter.mockReturnValueOnce(nova.promessa)
    await usuario.click(tentar)

    expect(obter).toHaveBeenCalledTimes(2)
    expect(obter).toHaveBeenLastCalledWith(17)
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent(FALHA)

    await act(async () => nova.resolver(DO_GUIA))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
    expect(rodape()).toEqual(['Total de itens', '4', 'R$ 92,00'])
  })

  it('Tentar de novo que falha de novo mantém o aviso e libera o botão', async () => {
    const usuario = userEvent.setup()
    obter.mockRejectedValue(falhaDeRede())
    render(<ItensVendidosHoje diaId={17} recarga={0} />)

    await usuario.click(await screen.findByRole('button', { name: 'Tentar de novo' }))

    await vi.waitFor(() =>
      expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeEnabled()
    )
    expect(obter).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('alert')).toHaveTextContent(FALHA)
  })
})
