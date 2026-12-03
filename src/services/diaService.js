import { requisitar } from './api.js'
import { valorParaApi } from '../utils/valor.js'

/**
 * Leitura do dia em andamento. A rota cria o dia quando ainda não existe, então
 * a tela não tem etapa de abertura de caixa.
 */
export function buscarDiaAtual() {
  return requisitar('/api/v1/dias/atual')
}

/** Corpo comum da conferência e do encerramento: o troco em branco não vai. */
function corpoFechamento(diaId, { valorContado, trocoInicial }) {
  const corpo = { diaId: String(diaId), valorContado: valorParaApi(valorContado) }
  const troco = valorParaApi(trocoInicial)
  if (troco) corpo.trocoInicial = troco
  return corpo
}

/**
 * Confere o caixa às cegas: o servidor calcula o esperado e a diferença a partir
 * do valor contado e do troco, sem gravar nada. A tela nunca calcula o esperado.
 */
export function conferirCaixa(diaId, valores) {
  return requisitar('/api/v1/dias/atual/conferir', {
    metodo: 'POST',
    corpo: corpoFechamento(diaId, valores),
  })
}

/**
 * Encerra o dia que a tela exibe com os valores da última conferência, inclusive
 * o esperado mostrado. O servidor recusa se os lançamentos mudaram, e cria o dia
 * novo na mesma transação, devolvendo o encerrado e o que está em andamento.
 */
export function encerrarDia(diaId, { valorContado, trocoInicial, valorEsperado }) {
  return requisitar('/api/v1/dias/atual/encerrar', {
    metodo: 'POST',
    corpo: { ...corpoFechamento(diaId, { valorContado, trocoInicial }), valorEsperado },
  })
}

/**
 * Histórico de dias encerrados, do encerramento mais recente para o mais
 * antigo, com os totais do período, a data de hoje do restaurante e o
 * indicador de histórico vazio. Só as datas preenchidas viram parâmetros; sem
 * filtro, a rota devolve todos os dias encerrados. A falha preserva o status.
 */
export function listarEncerrados({ dataInicial, dataFinal } = {}) {
  const parametros = new URLSearchParams()
  if (dataInicial) parametros.set('dataInicial', dataInicial)
  if (dataFinal) parametros.set('dataFinal', dataFinal)
  const consulta = parametros.toString()
  return requisitar(`/api/v1/dias/encerrados${consulta ? `?${consulta}` : ''}`)
}
