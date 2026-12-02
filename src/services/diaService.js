import { requisitar } from './api.js'

/**
 * Leitura do dia em andamento. A rota cria o dia quando ainda não existe, então
 * a tela não tem etapa de abertura de caixa.
 */
export function buscarDiaAtual() {
  return requisitar('/api/v1/dias/atual')
}

/**
 * Encerra o dia que a tela exibe. O servidor cria o dia novo na mesma transação
 * e devolve os dois: o encerrado e o que está em andamento.
 */
export function encerrarDia(diaId) {
  return requisitar('/api/v1/dias/atual/encerrar', {
    metodo: 'POST',
    corpo: { diaId: String(diaId) },
  })
}

/**
 * Histórico mínimo, do encerramento mais recente para o mais antigo.
 */
export function listarEncerrados() {
  return requisitar('/api/v1/dias/encerrados')
}
