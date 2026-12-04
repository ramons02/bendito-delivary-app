import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AvisoWhatsApp from '../../src/components/AvisoWhatsApp.jsx'
import Cabecalho from '../../src/components/Cabecalho.jsx'
import CardapioParaEnviar from '../../src/components/CardapioParaEnviar.jsx'
import CupomPedido from '../../src/components/CupomPedido.jsx'
import TelaEspera from '../../src/components/TelaEspera.jsx'
import { MARCA_PADRAO } from '../../src/constants/marca.js'
import { MarcaContexto } from '../../src/contexts/MarcaContexto.jsx'
import LoginPage from '../../src/pages/LoginPage.jsx'
import PaginaInicialPage from '../../src/pages/PaginaInicialPage.jsx'
import { mensagemPedido } from '../../src/utils/whatsapp.js'
import { textoCardapio } from '../../src/utils/textoCardapio.js'
import { pedidoDoCupom, textoDe } from './apoioPedido.js'

vi.mock('../../src/services/sessaoService.js', () => ({
  entrar: vi.fn(),
  confirmar: vi.fn(),
  sair: vi.fn(),
}))

const MARCA = {
  nome: 'Casa da Ana',
  lema: 'Comida de verdade',
  whatsapp1: '62981112222',
  whatsapp2: '9132345678',
  instagram: 'casadaana',
  cor: 'ERVA',
  logoVersao: 7,
}
const LOGO = '/api/v1/marca/logo?v=7'
const ALT = 'Casa da Ana Marmitaria Delivery'

function desenhar(elemento, marca = MARCA) {
  return render(
    <MarcaContexto.Provider value={{ marca, aoMudarMarca: vi.fn() }}>
      {elemento}
    </MarcaContexto.Provider>
  )
}

beforeEach(() => {
  window.scrollTo = vi.fn()
})

describe('Identidade aplicada', () => {
  it('página inicial: topo, apresentação, rodapé e contatos', () => {
    const { container } = desenhar(<PaginaInicialPage aoEntrar={vi.fn()} />)

    const topo = screen.getByRole('link', { name: 'Casa da Ana, início' })
    expect(topo).toHaveTextContent('Casa da Ana')
    expect(topo.querySelector('img')).toHaveAttribute('src', LOGO)
    expect(screen.getAllByText('Comida de verdade')).toHaveLength(2)
    expect(screen.getByText('Acesse o caixa do Casa da Ana')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: ALT })).toHaveAttribute('src', LOGO)
    const contatos = [...container.querySelectorAll('.ini-contatos span')].map((s) => s.textContent)
    expect(contatos).toEqual(['WhatsApp 62 98111-2222', 'WhatsApp 91 3234-5678', '@casadaana'])
    expect(textoDe(container)).not.toContain('Bendito Fogão')
  })

  it('página inicial sem WhatsApp mostra só o Instagram, e sem contatos não mostra a lista', () => {
    const { container, unmount } = desenhar(<PaginaInicialPage aoEntrar={vi.fn()} />, {
      ...MARCA,
      whatsapp1: null,
      whatsapp2: null,
    })
    expect([...container.querySelectorAll('.ini-contatos span')].map((s) => s.textContent)).toEqual(
      ['@casadaana']
    )
    unmount()

    const semContatos = desenhar(<PaginaInicialPage aoEntrar={vi.fn()} />, {
      ...MARCA,
      whatsapp1: null,
      whatsapp2: null,
      instagram: null,
    })
    expect(semContatos.container.querySelector('.ini-contatos')).toBeNull()
  })

  it('login: logo, lema e nota com o nome', () => {
    desenhar(<LoginPage aoEntrar={vi.fn()} aoVoltar={vi.fn()} />)
    expect(screen.getByRole('img', { name: ALT })).toHaveAttribute('src', LOGO)
    expect(screen.getByText('Comida de verdade')).toBeInTheDocument()
    expect(
      screen.getByText('Acesso exclusivo do administrador do Casa da Ana.')
    ).toBeInTheDocument()
  })

  it('topo do sistema: logo e nome', () => {
    desenhar(<Cabecalho aba="caixa" onAba={vi.fn()} onSair={vi.fn()} />)
    expect(screen.getByRole('img', { name: ALT })).toHaveAttribute('src', LOGO)
    expect(screen.getByText('Casa da Ana')).toHaveClass('marca-nome')
    expect(screen.getByText('Controle de caixa')).toBeInTheDocument()
  })

  it('cupom: nome, uma linha por WhatsApp acima do lema e sem Instagram', () => {
    const { container } = desenhar(<CupomPedido pedido={pedidoDoCupom()} />)
    const texto = textoDe(container)
    expect(container.querySelector('.cupom-marca')).toHaveTextContent('Casa da Ana')
    const linhas = [...container.querySelectorAll('.cupom-contatos li')].map((l) => l.textContent)
    expect(linhas).toEqual(['WhatsApp 62 98111-2222', 'WhatsApp 91 3234-5678'])
    expect(texto.indexOf('WhatsApp 91 3234-5678')).toBeLessThan(texto.indexOf('Comida de verdade'))
    expect(container.querySelector('.cupom-rodape')).toHaveTextContent('Comida de verdade')
    expect(texto).not.toContain('casadaana')
  })

  it('cupom sem WhatsApp não mostra nenhuma linha de contato', () => {
    const { container } = desenhar(<CupomPedido pedido={pedidoDoCupom()} />, {
      ...MARCA,
      whatsapp1: null,
      whatsapp2: null,
    })
    expect(container.querySelector('.cupom-contatos')).toBeNull()
    expect(textoDe(container)).not.toContain('WhatsApp 62')
  })

  it('mensagens do WhatsApp com o nome e o lema', () => {
    const pedido = pedidoDoCupom()
    const recebido = mensagemPedido(pedido, 'recebido', MARCA)
    expect(recebido).toContain('Recebemos o seu pedido 4 no Casa da Ana.')
    expect(recebido.split('\n').at(-1)).toBe('Comida de verdade')
    expect(mensagemPedido(pedido, 'entrega', MARCA)).toBe(
      'Olá, Maria! O seu pedido 4 do Casa da Ana saiu para entrega. Bom apetite!\n\nComida de verdade'
    )
    expect(mensagemPedido(pedido, 'retirada', MARCA)).toBe(
      'Olá, Maria! O seu pedido 4 do Casa da Ana está pronto para retirada no balcão.\n\nComida de verdade'
    )

    const { container } = desenhar(<AvisoWhatsApp pedido={pedido} />)
    expect(container.querySelector('pre').textContent).toBe(recebido)
  })

  it('sem marca, as mensagens e o cardápio usam o padrão', () => {
    expect(mensagemPedido(pedidoDoCupom(), 'entrega')).toContain('do Bendito Fogão')
    expect(textoCardapio([])).toBe('Cardápio do Bendito Fogão')
    expect(mensagemPedido(pedidoDoCupom(), 'entrega', MARCA_PADRAO)).toContain(
      'Feito no dia, feito com amor!'
    )
  })

  it('cardápio para enviar com o nome e o lema', () => {
    const itens = [{ id: 1, nome: 'Marmita grande', preco: '28.00', ativo: true }]
    const { container } = desenhar(<CardapioParaEnviar itens={itens} />)
    const esperado = [
      'Cardápio do Casa da Ana',
      '',
      'Marmita grande: R$ 28,00',
      '',
      'Comida de verdade',
    ]
    expect(container.querySelector('pre').textContent).toBe(esperado.join('\n'))
    expect(textoCardapio(itens, MARCA)).toBe(esperado.join('\n'))
  })

  it('tela de espera continua com a logo padrão', () => {
    const { container } = desenhar(<TelaEspera />)
    expect(container.querySelector('img')).toHaveAttribute('src', '/logo.jpeg')
    expect(within(container).getByRole('status')).toHaveTextContent('Carregando')
  })
})
