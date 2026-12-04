import { requisitar } from './api.js'

/**
 * Relação de itens vendidos do dia: `{ diaId, itens, total }`, com os itens
 * já somados, filtrados e ordenados pelo servidor e o total pronto. Vale para
 * o dia em andamento e para o encerrado. Só leitura. A falha chega como
 * ErroApi, com o status e a mensagem do corpo (zero na falha de rede).
 */
export function obter(diaId) {
  return requisitar(`/api/v1/dias/${encodeURIComponent(String(diaId))}/itens-vendidos`)
}
