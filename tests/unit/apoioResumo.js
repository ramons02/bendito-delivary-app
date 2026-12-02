/**
 * Resumo do dia no formato da API, para os testes da tela do dia. Os valores
 * viajam como texto com duas casas e as cinco formas digitais vêm sempre na
 * mesma ordem.
 */
export function criarResumo(extra = {}) {
  return {
    diaId: 17,
    estado: 'EM_ANDAMENTO',
    dataInicio: '2026-12-02',
    horaInicio: '08:15:00',
    vendasEmDinheiro: '0.00',
    saidasDaGaveta: '0.00',
    dinheiroEmGaveta: '0.00',
    recebimentosDigitais: '0.00',
    porFormaPagamento: [
      { formaPagamento: 'PIX', total: '0.00' },
      { formaPagamento: 'CARTAO_CREDITO', total: '0.00' },
      { formaPagamento: 'CARTAO_DEBITO', total: '0.00' },
      { formaPagamento: 'VOUCHER_VR', total: '0.00' },
      { formaPagamento: 'PAGO_ONLINE_APP', total: '0.00' },
    ],
    totalEntradas: '0.00',
    despesas: '0.00',
    sangrias: '0.00',
    resultado: '0.00',
    dinheiroEmGavetaNegativo: false,
    resultadoNegativo: false,
    ...extra,
  }
}

/** Resumo do dia de exemplo do modelo de dados da funcionalidade. */
export function resumoDoExemplo(extra = {}) {
  return criarResumo({
    dataInicio: '2026-12-01',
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
    ...extra,
  })
}

/**
 * Resumo zerado do dia pedido. O dia 18 é o dia novo dos testes de fechamento,
 * iniciado às 23:48:12.
 */
export function resumoZeradoPorDia(diaId) {
  return criarResumo({
    diaId,
    horaInicio: Number(diaId) === 18 ? '23:48:12' : '08:15:00',
  })
}
