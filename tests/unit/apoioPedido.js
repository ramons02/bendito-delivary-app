import { screen, within } from '@testing-library/react'
import { expect } from 'vitest'
import { ErroApi } from '../../src/services/api.js'

/**
 * Apoio dos testes da aba Pedidos. Cada arquivo de teste simula os serviços
 * com `vi.mock`; aqui ficam os dados de exemplo e os atalhos de tela.
 */

export const item = (id, nome, preco, ativo = true) => ({ id, nome, preco, ativo })

export const MARMITA = item(3, 'Marmita grande', '28.00')
export const PEQUENA = item(4, 'Marmita pequena', '20.00')
export const SUCO = item(7, 'Suco natural', '8.00')
export const REFRI = item(9, 'Refrigerante lata', '6.00')
export const FEIJAO = item(11, 'Feijão tropeiro', '15.00')

export const CARDAPIO = [MARMITA, PEQUENA, SUCO, REFRI, FEIJAO]

export const dia = (id = 17) => ({ id, estado: 'EM_ANDAMENTO', dataInicio: '2026-12-02' })

/** Pedido gravado como a API devolve, com o número pedido. */
export function pedidoGravado(numero, extra = {}) {
  return {
    id: 300 + numero,
    diaId: 17,
    numero,
    registradoEm: '2026-12-02T12:35:09-03:00',
    cliente: 'Maria',
    telefone: null,
    observacao: null,
    canal: 'IFOOD',
    formaPagamento: 'PIX',
    total: '56.00',
    valorRecebido: null,
    troco: null,
    lancamentoId: 4800 + numero,
    itens: [],
    ...extra,
  }
}

export const recusaDeCampo = (campo, mensagem) =>
  new ErroApi(400, { message: `[${campo}] ${mensagem}`, status: 400 })

export const recusaApi = (status, mensagem) =>
  new ErroApi(status, { sucesso: false, mensagem, dados: null, erros: [mensagem] })

export const falhaDeRede = () =>
  new ErroApi(0, {
    mensagem: 'Não foi possível falar com o servidor. Verifique a conexão e tente de novo.',
  })

export const MENSAGENS = {
  PRECO_ALTERADO: 'O preço de algum item mudou. Confira o total e registre de novo.',
  ITEM_INDISPONIVEL: 'Um item escolhido não está mais disponível no cardápio.',
  DIA_ENCERRADO:
    'Este dia está encerrado e não aceita lançamentos. A tela foi atualizada para o dia em andamento.',
  DIA_NAO_ENCONTRADO: 'Dia não encontrado.',
  FALHA_ENVIO: 'Não foi possível registrar o pedido. Tente de novo.',
}

/** Promessa controlada pelo teste. */
export function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((sim, nao) => {
    resolver = sim
    rejeitar = nao
  })
  return { promessa, resolver, rejeitar }
}

/** Texto do elemento com o espaço não separável trocado pelo comum. */
export const textoDe = (elemento) => elemento.textContent.replace(/ /g, ' ')

/** Lista de escolha dos itens do cardápio, depois da carga. */
export function cardapioNaTela() {
  return screen.findByRole('list', { name: 'Itens do cardápio' })
}

/** Botão do item na lista de escolha. */
export function botaoDoItem(nome) {
  return within(screen.getByRole('list', { name: 'Itens do cardápio' })).getByRole('button', {
    name: new RegExp(`^${nome}`),
  })
}

export async function escolher(usuario, nome, vezes = 1) {
  for (let vez = 0; vez < vezes; vez += 1) await usuario.click(botaoDoItem(nome))
}

/** Lista das linhas do pedido atual. */
export function linhasDoPedido() {
  return screen.getByRole('list', { name: 'Itens' })
}

export function linhaDoPedido(nome) {
  return within(linhasDoPedido())
    .getAllByRole('listitem')
    .find((linha) => linha.querySelector('strong').textContent === nome)
}

export function nomesDoPedido() {
  const lista = screen.queryByRole('list', { name: 'Itens' })
  if (!lista) return []
  return within(lista)
    .getAllByRole('listitem')
    .map((linha) => linha.querySelector('strong').textContent)
}

/** Valor do `Total do pedido` na tela. */
export function totalNaTela() {
  return textoDe(document.querySelector('.total-pedido strong'))
}

export function quantidadeDe(nome) {
  return screen.getByLabelText(`Quantidade de ${nome}`).textContent
}

/** Preenche os campos obrigatórios com valores válidos. */
export async function preencher(
  usuario,
  { cliente = 'Maria', canal = 'iFood', forma = 'PIX', recebido } = {}
) {
  if (cliente) await usuario.type(screen.getByLabelText('Nome do cliente'), cliente)
  if (canal) await usuario.click(screen.getByRole('radio', { name: canal }))
  if (forma) await usuario.click(screen.getByRole('radio', { name: forma }))
  if (recebido) await usuario.type(screen.getByLabelText('Valor recebido do cliente'), recebido)
}

export function botaoRegistrar() {
  return screen.getByRole('button', { name: 'Registrar pedido' })
}

/** Pedido do contrato da leitura, como a API devolve, para o cupom. */
export function pedidoDoCupom(extra = {}) {
  return {
    id: 312,
    diaId: 17,
    numero: 4,
    registradoEm: '2026-12-01T12:35:09-03:00',
    cliente: 'Maria',
    telefone: '91988887777',
    observacao: 'sem pimenta',
    canal: 'WHATSAPP_BALCAO',
    formaPagamento: 'DINHEIRO',
    total: '64.00',
    valorRecebido: '100.00',
    troco: '36.00',
    lancamentoId: 4821,
    cancelado: false,
    canceladoEm: null,
    itens: [
      {
        itemCardapioId: 3,
        nome: 'Marmita grande',
        precoUnitario: '28.00',
        quantidade: 2,
        subtotal: '56.00',
      },
      {
        itemCardapioId: 7,
        nome: 'Suco natural',
        precoUnitario: '8.00',
        quantidade: 1,
        subtotal: '8.00',
      },
    ],
    ...extra,
  }
}

/** Janela do pedido aberta, pelo nome `Pedido N`. */
export function janelaDoPedido(numero) {
  return screen.getByRole('dialog', { name: `Pedido ${numero}` })
}

/** Espera a janela `Pedido N` aberta pelo registro e a fecha por `Fechar`. */
export async function fecharJanelaDoPedido(usuario, numero) {
  const janela = await screen.findByRole('dialog', { name: `Pedido ${numero}` })
  await usuario.click(within(janela).getByRole('button', { name: 'Fechar' }))
  expect(screen.queryByRole('dialog')).toBeNull()
}
