import { requisitar } from './api.js'

/**
 * Resumo do dia exibido: dinheiro em gaveta, recebimentos digitais por forma,
 * entradas, despesas, sangrias e resultado, todos calculados pelo servidor. A
 * falha chega como ErroApi, com o status preservado para a tela decidir entre
 * recarregar o dia (404) e avisar que os totais não foram atualizados.
 */
export function obterResumo(diaId) {
  return requisitar(`/api/v1/dias/${encodeURIComponent(String(diaId))}/resumo`)
}
