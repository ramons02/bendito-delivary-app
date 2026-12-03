import { venda, saida } from './apoioMovimentos.js'

/**
 * Detalhe de um dia encerrado no formato da API (HU-010): o dia do modelo de
 * dados da HU-006, encerrado com R$ 50,00 de troco que estava na gaveta e
 * R$ 110,00 contados, com sobra de R$ 5,00. Os valores viajam como texto com
 * duas casas, e as datas e horas com o fuso do restaurante.
 */
export function detalheDoExemplo(extra = {}) {
  return {
    diaId: 17,
    estado: 'ENCERRADO',
    dataInicio: '2026-12-01',
    horaInicio: '08:15:00',
    encerradoEm: '2026-12-01T22:40:12-03:00',
    resumo: {
      diaId: 17,
      estado: 'ENCERRADO',
      dataInicio: '2026-12-01',
      horaInicio: '08:15:00',
      vendasEmDinheiro: '100.00',
      saidasDaGaveta: '45.00',
      dinheiroEmGaveta: '55.00',
      recebimentosDigitais: '150.00',
      porFormaPagamento: [
        { formaPagamento: 'PIX', total: '50.00' },
        { formaPagamento: 'CARTAO_CREDITO', total: '30.00' },
        { formaPagamento: 'CARTAO_DEBITO', total: '20.00' },
        { formaPagamento: 'VOUCHER_VR', total: '10.00' },
        { formaPagamento: 'PAGO_ONLINE_APP', total: '40.00' },
      ],
      totalEntradas: '250.00',
      despesas: '50.00',
      sangrias: '15.00',
      resultado: '200.00',
      dinheiroEmGavetaNegativo: false,
      resultadoNegativo: false,
    },
    fechamento: {
      trocoInicial: '50.00',
      valorEsperado: '105.00',
      valorContado: '110.00',
      diferenca: '5.00',
      situacao: 'SOBRA',
    },
    movimentacoes: [
      saida({
        id: 4830,
        valor: '15.00',
        categoria: 'SANGRIA',
        origemRecurso: 'GAVETA',
        registradoEm: '2026-12-01T21:05:40-03:00',
      }),
    ],
    itensVendidos: [],
    itensVendidosTotal: { quantidade: 0, valor: '0.00' },
    pedidos: [],
    ...extra,
  }
}

/** Fechamento com outra diferença, mantendo o resto do exemplo. */
export function comFechamento(fechamento) {
  const base = detalheDoExemplo()
  return { ...base, fechamento: { ...base.fechamento, ...fechamento } }
}

/** Dia encerrado antes da conferência cega: os cinco valores do fechamento nulos. */
export const FECHAMENTO_NULO = {
  trocoInicial: null,
  valorEsperado: null,
  valorContado: null,
  diferenca: null,
  situacao: null,
}

/**
 * Movimentações do cenário 9 do guia rápido: venda em dinheiro de R$ 80,00
 * recebida com R$ 100,00, venda em PIX estornada depois da meia-noite e saída
 * da gaveta, da mais recente para a mais antiga.
 */
export const MOVIMENTACOES_COM_ESTORNO = [
  saida({
    id: 4903,
    valor: '15.00',
    categoria: 'PAGAMENTO_MOTOBOY',
    origemRecurso: 'GAVETA',
    registradoEm: '2026-12-01T20:10:00-03:00',
  }),
  venda({
    id: 4902,
    valor: '40.00',
    canal: 'IFOOD',
    formaPagamento: 'PIX',
    valorRecebido: null,
    troco: null,
    descricao: null,
    registradoEm: '2026-12-01T19:30:00-03:00',
    estornado: true,
    estornadoEm: '2026-12-02T00:15:30-03:00',
  }),
  venda({
    id: 4901,
    valor: '80.00',
    canal: 'WHATSAPP_BALCAO',
    formaPagamento: 'DINHEIRO',
    valorRecebido: '100.00',
    troco: '20.00',
    descricao: 'Marmita grande',
    registradoEm: '2026-12-01T12:05:00-03:00',
  }),
]

/** Promessa controlada pelo teste, para simular pedidos em andamento. */
export function adiado() {
  let resolver
  let rejeitar
  const promessa = new Promise((res, rej) => {
    resolver = res
    rejeitar = rej
  })
  return { promessa, resolver, rejeitar }
}

/** Texto com o espaço não separável trocado por espaço comum. */
export function normalizar(texto) {
  return String(texto ?? '').replace(/ /g, ' ')
}
