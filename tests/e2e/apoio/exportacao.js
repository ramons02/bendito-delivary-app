import { readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { CATEGORIAS_SAIDA, ORIGENS_RECURSO } from '../../../src/constants/saida.js'
import { CANAIS_VENDA, FORMAS_PAGAMENTO } from '../../../src/constants/venda.js'
import { criarDia, detalheSimulado, historicoSimulado, listagemSimulada } from '../apoio.js'
import { diaEncerrado } from './historico.js'

/*
 * Exportação em CSV simulada como a API a devolve (HU-011, contrato
 * api-exportacao.md): UTF-8 com marca de ordem de bytes, ponto e vírgula,
 * CRLF, vírgula decimal sem separador de milhar, texto livre entre aspas e
 * protegido contra fórmula, e as recusas em JSON, nunca em CSV.
 */

const MARCA = '﻿'
const FIM_DE_LINHA = '\r\n'

const nomePorCodigo = (lista, codigo) =>
  lista.find((item) => item.codigo === codigo)?.nome ?? codigo ?? ''

/** `1234.50` vira `1234,50`; nulo vira célula vazia. */
function moeda(valor) {
  if (valor === null || valor === undefined || valor === '') return ''
  return Number(valor).toFixed(2).replace('.', ',')
}

function data(texto) {
  const [ano, mes, dia] = String(texto).slice(0, 10).split('-')
  return `${dia}/${mes}/${ano}`
}

/** Hora `hh:mm` recortada do texto, sem fuso do processo. */
function hora(texto) {
  const resto = String(texto).includes('T') ? String(texto).split('T')[1] : String(texto)
  return resto.slice(0, 5)
}

const dataHora = (texto) => `${data(texto)} às ${hora(texto)}`

function textoLivre(texto) {
  const valor = String(texto ?? '')
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor
  return `"${seguro.replace(/"/g, '""')}"`
}

function situacao(diferenca) {
  if (diferenca === null || diferenca === undefined) return 'Sem conferência'
  const valor = Number(diferenca)
  if (valor > 0) return 'Sobra'
  if (valor < 0) return 'Falta'
  return 'Exato'
}

const montar = (linhas) => MARCA + linhas.map((linha) => linha.join(';')).join(FIM_DE_LINHA)

function arquivo(nome, conteudo) {
  return {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=UTF-8',
      'Content-Disposition': `attachment; filename="${nome}"`,
    },
    body: Buffer.from(conteudo, 'utf8'),
  }
}

/** Bloco `Itens vendidos` com a linha vazia depois dele, ou nada com a relação vazia. */
function blocoItensVendidos(itens) {
  if (!itens?.length) return []
  return [
    ['Itens vendidos'],
    ['Item', 'Quantidade', 'Valor'],
    ...itens.map((item) => [textoLivre(item.nome), String(item.quantidade), moeda(item.valor)]),
    [],
  ]
}

/** Valores do fechamento do dia, todos nulos no dia sem conferência. */
function fechamentoDo(registro) {
  const conferido = registro.valorContado !== undefined && registro.valorContado !== null
  return {
    trocoInicial: conferido ? registro.trocoInicial : null,
    valorEsperado: conferido ? registro.valorEsperado : null,
    valorContado: conferido ? registro.valorContado : null,
    diferenca: conferido ? registro.diferenca : null,
  }
}

export const CABECALHO_LISTA =
  'Data;Início;Fechamento;Troco que estava na gaveta;Entradas;Despesas;Sangrias;' +
  'Resultado do dia;Esperado em gaveta;Contado em gaveta;Diferença;Situação'

/**
 * CSV da lista: o filtro e as recusas do histórico da HU-009, a ordem pela
 * data de início, hora de início e identificador decrescentes, e a linha de
 * total no singular com um dia.
 */
export function exportacaoListaSimulada(estado, filtro) {
  const historico = historicoSimulado(estado, filtro)
  if (historico.status !== 200) return historico
  const { itens, totais } = JSON.parse(historico.body)
  const porId = new Map(estado.encerrados.map((dia) => [Number(dia.id), dia]))
  const ordenados = [...itens].sort(
    (a, b) =>
      b.dataInicio.localeCompare(a.dataInicio) ||
      b.horaInicio.localeCompare(a.horaInicio) ||
      Number(b.id) - Number(a.id)
  )
  const linhas = ordenados.map((item) => {
    const fechamento = fechamentoDo(porId.get(Number(item.id)))
    return [
      data(item.dataInicio),
      hora(item.horaInicio),
      hora(item.encerradoEm),
      moeda(fechamento.trocoInicial),
      moeda(item.totalEntradas),
      moeda(item.totalDespesas),
      moeda(item.totalSangrias),
      moeda(item.resultado),
      moeda(fechamento.valorEsperado),
      moeda(fechamento.valorContado),
      moeda(fechamento.diferenca),
      situacao(fechamento.diferenca),
    ]
  })
  const dias = totais.quantidadeDias === 1 ? '1 dia' : `${totais.quantidadeDias} dias`
  const total = [
    `Total do período (${dias})`,
    '',
    '',
    '',
    moeda(totais.totalEntradas),
    moeda(totais.totalDespesas),
    moeda(totais.totalSangrias),
    moeda(totais.resultado),
    '',
    '',
    '',
    '',
  ]
  return arquivo('caixas-bendito-fogao.csv', montar([CABECALHO_LISTA.split(';'), ...linhas, total]))
}

/**
 * CSV do detalhe: as recusas do detalhe da HU-010 (404 e 422), o resumo, o
 * bloco `Itens vendidos` com a relação da HU-018, só quando ela tem itens, e
 * as movimentações na ordem da listagem, com as estornadas identificadas.
 */
export function exportacaoDetalheSimulada(estado, diaIdTexto) {
  const resposta = detalheSimulado(estado, diaIdTexto)
  if (resposta.status !== 200) return resposta
  const detalhe = JSON.parse(resposta.body)
  const registro = estado.encerrados.find((dia) => Number(dia.id) === detalhe.diaId)
  const fechamento = fechamentoDo(registro)
  const { resumo } = detalhe
  const { itens } = JSON.parse(listagemSimulada(estado, detalhe.diaId).body)
  const linhas = [
    ['Resumo do dia'],
    ['Data', data(detalhe.dataInicio)],
    ['Início', hora(detalhe.horaInicio)],
    ['Fechamento', hora(detalhe.encerradoEm)],
    ['Troco que estava na gaveta', moeda(fechamento.trocoInicial)],
    ['Entradas', moeda(resumo.totalEntradas)],
    ['Despesas', moeda(resumo.despesas)],
    ['Sangrias', moeda(resumo.sangrias)],
    ['Resultado do dia', moeda(resumo.resultado)],
    ['Esperado em gaveta', moeda(fechamento.valorEsperado)],
    ['Contado em gaveta', moeda(fechamento.valorContado)],
    ['Diferença', moeda(fechamento.diferenca)],
    ['Situação', situacao(fechamento.diferenca)],
    [],
    ...blocoItensVendidos(detalhe.itensVendidos),
    [
      'Horário',
      'Tipo',
      'Descrição',
      'Canal ou categoria',
      'Pagamento ou origem',
      'Valor',
      'Situação',
      'Estornada em',
    ],
    ...itens.map((item) => {
      const venda = item.tipo === 'VENDA'
      return [
        hora(item.registradoEm),
        venda ? 'Venda' : 'Saída',
        textoLivre(item.descricao),
        venda
          ? nomePorCodigo(CANAIS_VENDA, item.canal)
          : nomePorCodigo(CATEGORIAS_SAIDA, item.categoria),
        venda
          ? nomePorCodigo(FORMAS_PAGAMENTO, item.formaPagamento)
          : nomePorCodigo(ORIGENS_RECURSO, item.origemRecurso),
        moeda(item.valor),
        item.estornadoEm ? 'Estornada' : 'Válida',
        item.estornadoEm ? dataHora(item.estornadoEm) : '',
      ]
    }),
  ]
  const [ano, mes, dia] = detalhe.dataInicio.split('-')
  return arquivo(`caixa-${dia}-${mes}-${ano}.csv`, montar(linhas))
}

/*
 * Massa do exemplo do contrato: 10/03 exato e 11/03 com falta, como no
 * exemplo da lista, 12/03 sem conferência e 27/02, fora do mês, para o atalho
 * `Este mês` deixar um dia de fora. O 11/03 tem as movimentações do exemplo do
 * detalhe, com a venda em PIX estornada às 14:25.
 */
const DIA_27_02 = diaEncerrado({
  id: 20,
  dataInicio: '2026-02-27',
  horaInicio: '08:00:00',
  encerradoEm: '2026-02-27T21:00:00-03:00',
  totalLancamentos: 1,
  totalEntradas: '40.00',
  totalDespesas: '0.00',
  totalSangrias: '0.00',
  resultado: '40.00',
  trocoInicial: '10.00',
  valorEsperado: '50.00',
  valorContado: '52.00',
  diferenca: '2.00',
  situacao: 'SOBRA',
})

const DIA_10_03 = diaEncerrado({
  id: 21,
  dataInicio: '2026-03-10',
  horaInicio: '08:05:00',
  encerradoEm: '2026-03-10T21:45:00-03:00',
  totalLancamentos: 2,
  totalEntradas: '150.00',
  totalDespesas: '56.00',
  totalSangrias: '0.00',
  resultado: '94.00',
  trocoInicial: '0.00',
  valorEsperado: '94.00',
  valorContado: '94.00',
  diferenca: '0.00',
  situacao: 'EXATO',
})

const DIA_11_03 = diaEncerrado({
  id: 22,
  dataInicio: '2026-03-11',
  horaInicio: '08:00:00',
  encerradoEm: '2026-03-11T22:10:00-03:00',
  totalLancamentos: 5,
  totalEntradas: '320.00',
  totalDespesas: '40.00',
  totalSangrias: '30.00',
  resultado: '280.00',
  trocoInicial: '50.00',
  valorEsperado: '236.00',
  valorContado: '231.00',
  diferenca: '-5.00',
  situacao: 'FALTA',
})

const DIA_12_03 = diaEncerrado({
  id: 23,
  dataInicio: '2026-03-12',
  horaInicio: '08:00:00',
  encerradoEm: '2026-03-12T20:30:00-03:00',
  totalLancamentos: 1,
  totalEntradas: '100.00',
  totalDespesas: '0.00',
  totalSangrias: '0.00',
  resultado: '100.00',
  diferenca: null,
  situacao: null,
})

export const DIAS_DA_EXPORTACAO = [DIA_12_03, DIA_11_03, DIA_10_03, DIA_27_02]

function venda(id, diaId, data, registro, valor, canal, formaPagamento, descricao, extra = {}) {
  return {
    id,
    diaId,
    tipo: 'VENDA',
    valor,
    canal,
    formaPagamento,
    valorRecebido: null,
    troco: null,
    descricao,
    registradoEm: `${data}T${registro}:00-03:00`,
    ...extra,
  }
}

function saida(id, diaId, data, registro, valor, categoria, origemRecurso, descricao) {
  return {
    id,
    diaId,
    tipo: 'SAIDA',
    valor,
    categoria,
    origemRecurso,
    descricao,
    registradoEm: `${data}T${registro}:00-03:00`,
  }
}

const VENDAS = [
  venda(2001, 20, '2026-02-27', '12:00', '40.00', 'WHATSAPP_BALCAO', 'DINHEIRO', null),
  venda(2101, 21, '2026-03-10', '12:00', '150.00', 'WHATSAPP_BALCAO', 'DINHEIRO', null, {
    valorRecebido: '200.00',
    troco: '50.00',
  }),
  venda(
    2201,
    22,
    '2026-03-11',
    '12:00',
    '64.00',
    'IFOOD',
    'PAGO_ONLINE_APP',
    'Pedido 1, Ana; sem cebola'
  ),
  venda(2202, 22, '2026-03-11', '14:10', '20.00', 'WHATSAPP_BALCAO', 'PIX', '=SOMA(A1)', {
    estornadoEm: '2026-03-11T14:25:00-03:00',
  }),
  venda(
    2203,
    22,
    '2026-03-11',
    '18:00',
    '256.00',
    'WHATSAPP_BALCAO',
    'DINHEIRO',
    'Venda do balcão',
    {
      valorRecebido: '300.00',
      troco: '44.00',
    }
  ),
  venda(2301, 23, '2026-03-12', '12:00', '100.00', 'WHATSAPP_BALCAO', 'PIX', null),
]

const SAIDAS = [
  saida(2102, 21, '2026-03-10', '15:00', '56.00', 'COMPRA_INSUMOS', 'GAVETA', null),
  saida(
    2204,
    22,
    '2026-03-11',
    '21:30',
    '40.00',
    'PAGAMENTO_MOTOBOY',
    'GAVETA',
    'Troco para o motoboy'
  ),
  saida(2205, 22, '2026-03-11', '22:00', '30.00', 'SANGRIA', 'GAVETA', null),
]

/** Opções de `prepararApi` com a massa da exportação, o dia em andamento e o hoje de 12/03. */
export function massaDaExportacao(extra = {}) {
  return {
    dia: criarDia({ id: 24, dataInicio: '2026-03-13' }),
    encerrados: DIAS_DA_EXPORTACAO,
    vendas: VENDAS,
    saidas: SAIDAS,
    hoje: '2026-03-12',
    ...extra,
  }
}

/** Linhas da lista do exemplo do contrato, sem o fim de linha. */
export const LINHA_11_03 =
  '11/03/2026;08:00;22:10;50,00;320,00;40,00;30,00;280,00;236,00;231,00;-5,00;Falta'
export const LINHA_10_03 =
  '10/03/2026;08:05;21:45;0,00;150,00;56,00;0,00;94,00;94,00;94,00;0,00;Exato'
export const LINHA_12_03 = '12/03/2026;08:00;20:30;;100,00;0,00;0,00;100,00;;;;Sem conferência'
export const LINHA_27_02 =
  '27/02/2026;08:00;21:00;10,00;40,00;0,00;0,00;40,00;50,00;52,00;2,00;Sobra'

/** Corpo do detalhe de 11/03, igual ao exemplo do contrato sem o bloco de itens vendidos. */
export const DETALHE_11_03 = [
  'Resumo do dia',
  'Data;11/03/2026',
  'Início;08:00',
  'Fechamento;22:10',
  'Troco que estava na gaveta;50,00',
  'Entradas;320,00',
  'Despesas;40,00',
  'Sangrias;30,00',
  'Resultado do dia;280,00',
  'Esperado em gaveta;236,00',
  'Contado em gaveta;231,00',
  'Diferença;-5,00',
  'Situação;Falta',
  '',
  'Horário;Tipo;Descrição;Canal ou categoria;Pagamento ou origem;Valor;Situação;Estornada em',
  '22:00;Saída;"";Sangria;Dinheiro da gaveta;30,00;Válida;',
  '21:30;Saída;"Troco para o motoboy";Pagamento de Motoboy;Dinheiro da gaveta;40,00;Válida;',
  '18:00;Venda;"Venda do balcão";WhatsApp/Balcão;Dinheiro;256,00;Válida;',
  `14:10;Venda;"'=SOMA(A1)";WhatsApp/Balcão;PIX;20,00;Estornada;11/03/2026 às 14:25`,
  '12:00;Venda;"Pedido 1, Ana; sem cebola";iFood;Pago Online no App;64,00;Válida;',
]

/** Lê o arquivo baixado como texto, com a marca de ordem de bytes preservada. */
export async function lerDownload(download) {
  return readFile(await download.path(), 'utf8')
}

/** Confere a marca de ordem de bytes e o CRLF e devolve as linhas, sem a marca. */
export function linhasDoCsv(texto) {
  expect(texto.charCodeAt(0)).toBe(0xfeff)
  const corpo = texto.slice(1)
  expect(corpo.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  return corpo.split('\r\n')
}

/** Toca no botão e espera o download, devolvendo o nome sugerido e as linhas do arquivo. */
export async function baixarPeloBotao(page, botao) {
  const [download] = await Promise.all([page.waitForEvent('download'), botao.click()])
  return {
    nome: download.suggestedFilename(),
    linhas: linhasDoCsv(await lerDownload(download)),
  }
}

/** Conta os downloads da página a partir de agora. */
export function contarDownloads(page) {
  const contagem = { total: 0 }
  page.on('download', () => {
    contagem.total += 1
  })
  return contagem
}

/** Falha do servidor no formato do GlobalExceptionHandler, em JSON. */
export function falhaDoServidor(status = 500) {
  return {
    status,
    contentType: 'application/json',
    body: JSON.stringify({ message: 'Erro interno.', status }),
  }
}
