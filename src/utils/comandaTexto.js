import { montarComanda } from './comanda.js'

/**
 * Comanda da cozinha em texto, para colar no grupo da cozinha ou mandar ao
 * motoboy. Parte do mesmo conteúdo da comanda impressa (`montarComanda`) e só
 * o põe em linhas separadas por `\n`: `COZINHA, PEDIDO N`, a data e a hora do
 * registro com o canal, `Cliente:`, uma linha vazia, cada item como
 * `<quantidade> x <nome>` e, só quando há observação, `OBSERVAÇÃO:` com o
 * texto como foi gravado. Sem preço, total, forma de pagamento, telefone nem
 * lema, sem espaço no fim de linha e sem quebra de linha no fim.
 */
export function textoComanda(pedido) {
  const comanda = montarComanda(pedido)
  const linhas = [
    `COZINHA, PEDIDO ${comanda.numero}`,
    `${comanda.dataHora}, ${comanda.canal}`,
    `Cliente: ${comanda.cliente}`,
    '',
    ...comanda.itens.map((item) => `${item.quantidade} x ${item.nome}`),
  ]
  if (comanda.observacao) linhas.push(`OBSERVAÇÃO: ${comanda.observacao}`)
  return linhas.map((linha) => linha.trimEnd()).join('\n')
}
