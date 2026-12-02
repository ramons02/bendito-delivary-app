/**
 * Movimentações no formato da listagem da API, para os testes da listagem e do
 * estorno. Os valores viajam como texto com duas casas, e as datas e horas com o
 * fuso do restaurante.
 */
export function venda(extra = {}) {
  return {
    id: 4822,
    diaId: 17,
    tipo: 'VENDA',
    valor: '32.50',
    canal: 'WHATSAPP_BALCAO',
    formaPagamento: 'DINHEIRO',
    valorRecebido: '50.00',
    troco: '17.50',
    categoria: null,
    origemRecurso: null,
    descricao: 'Marmita grande',
    origem: 'MANUAL',
    registradoEm: '2026-12-01T11:02:09-03:00',
    estornado: false,
    estornadoEm: null,
    ...extra,
  }
}

export function saida(extra = {}) {
  return {
    id: 4824,
    diaId: 17,
    tipo: 'SAIDA',
    valor: '30.00',
    canal: null,
    formaPagamento: null,
    valorRecebido: null,
    troco: null,
    categoria: 'PAGAMENTO_MOTOBOY',
    origemRecurso: 'GAVETA',
    descricao: null,
    origem: 'MANUAL',
    registradoEm: '2026-12-01T12:10:44-03:00',
    estornado: false,
    estornadoEm: null,
    ...extra,
  }
}

/** Listagem do exemplo do modelo de dados: sangria, saída, venda estornada e venda com troco. */
export function listagemDoExemplo(extra = {}) {
  return {
    diaId: 17,
    estado: 'EM_ANDAMENTO',
    itens: [
      saida({
        id: 4825,
        valor: '15.00',
        categoria: 'SANGRIA',
        origemRecurso: 'GAVETA',
        registradoEm: '2026-12-01T12:30:00-03:00',
      }),
      saida(),
      venda({
        id: 4823,
        valor: '40.00',
        canal: 'IFOOD',
        formaPagamento: 'PIX',
        valorRecebido: null,
        troco: null,
        descricao: null,
        registradoEm: '2026-12-01T11:40:02-03:00',
        estornado: true,
        estornadoEm: '2026-12-01T12:41:17-03:00',
      }),
      venda(),
    ],
    ...extra,
  }
}

export function listagemVazia(diaId = 17, estado = 'EM_ANDAMENTO') {
  return { diaId, estado, itens: [] }
}

/** Texto com o espaço não separável trocado por espaço comum. */
export const normalizar = (texto) => texto.replace(/ /g, ' ')
