# Changelog

Segue o versionamento semântico `vMAJOR.MINOR.PATCH`, como define o Artigo X da constituição. A tag é criada sobre `main` depois da publicação e a pedido do responsável.

## Não lançado

### Adicionado
* Fechamento do caixa com conferência cega: o botão Fechar o caixa do dia, junto do painel, abre a janela de contagem com o dinheiro contado na gaveta e o troco que já estava na gaveta (opcional), sem mostrar o valor esperado. Depois de Conferir, a janela mostra Sobra de caixa, Falta de caixa ou Caixa batendo certinho, o esperado e o contado vindos do servidor, com Recontar, Cancelar e Confirmar fechamento.
* A confirmação envia os valores da última conferência. Se os lançamentos mudaram no meio, a janela volta à contagem com os valores e a mensagem; as recusas de dia fecham a janela e levam ao dia em andamento; as falhas de rede avisam sem fechar a janela, e os botões ficam desabilitados durante o pedido.
* O botão de fechar fica indisponível, com Não há lançamentos para fechar., até a primeira movimentação do dia, sabida pelo dia atual, pelo lançamento registrado ou pela listagem. Abrir a janela fecha a confirmação de estorno que estiver aberta, sem estornar.
* Movimentações do dia na tela do dia, ao lado dos formulários de venda e de saída: todas as vendas e saídas, da mais recente para a mais antiga, com o horário do registro, o tipo, o canal e a forma de pagamento ou a categoria e a origem do recurso, a descrição, o valor (Saiu na saída) e, na venda em dinheiro com troco, o valor recebido e o troco. A movimentação estornada continua na lista, marcada como Estornada, com a data e a hora do estorno.
* Estorno de uma movimentação lançada por engano, pelo botão Estornar da própria linha, só nas não estornadas e com o dia em andamento: a confirmação aparece na linha, com Confirmar estorno e Cancelar, uma linha por vez, e Cancelar não envia nada. Depois do estorno a linha fica marcada com a data e a hora e a listagem e o painel são pedidos de novo, sem recarregar a página.
* Recusas do estorno: dia encerrado ou não encontrado relê o dia em andamento uma única vez, junto com o painel e a listagem; movimentação não encontrada ou já estornada avisa, fecha a confirmação e atualiza a listagem; falha de rede ou do servidor avisa que não foi possível estornar e mantém a confirmação aberta para tentar de novo. O toque duplo em Confirmar estorno envia um único pedido.
* A listagem é pedida ao abrir o dia, depois de cada venda ou saída registrada e sempre que a aba Vendas do dia volta a ser exibida, sem atualização periódica, e só a resposta do pedido mais recente vale. Mostra o carregamento até a primeira resposta, a mensagem própria do dia sem lançamentos e, na falha, o aviso com Tentar de novo mantendo as últimas linhas. Quando o dia exibido não existe mais, o dia em andamento é relido uma única vez, junto com o painel.
* Painel de resumo do dia, lido do servidor pela rota do resumo: dinheiro em gaveta (vendas em dinheiro menos saídas da gaveta, com sangrias), recebimentos digitais com o detalhe por forma de pagamento, total de entradas, despesas sem a sangria, sangrias e resultado do dia, com o início do dia em dd/mm/aaaa hh:mm. O troco inicial, o valor recebido e o troco não entram em nenhum total.
* O painel é pedido de novo depois de cada venda ou saída registrada e sempre que a aba Vendas do dia volta a ser exibida, sem recarregar a página e sem atualização periódica, e só a resposta do pedido mais recente vale.
* Avisos de atenção quando o dinheiro em gaveta ou o resultado do dia ficam negativos, em texto e em cor, sem bloquear nenhum lançamento.
* Falhas do painel: carregamento sem zeros até o primeiro resumo, aviso de que os totais não foram atualizados mantendo os últimos valores, botão Tentar de novo, e recarga do dia em andamento quando o dia exibido não existe mais.
* Registro de saída de caixa, na aba Nova saída da tela do dia, ao lado da Nova venda: valor, categoria (Pagamento de Motoboy, Compra de Insumos, Compra Emergencial, Outras Despesas ou Sangria), origem do recurso (Dinheiro da gaveta ou Conta/PIX) e descrição opcional, com as mesmas mensagens da API, validação de todos os campos antes do envio, limpeza do formulário depois do sucesso e proteção contra o toque duplo.
* Na sangria, a origem fica fixa em Dinheiro da gaveta, Conta/PIX fica indisponível e a tela avisa que a sangria sempre sai do dinheiro da gaveta.
* Recusas da saída: mensagem junto do campo indicado, aviso geral para campo que o formulário não tem, recarga do dia em andamento quando o dia foi encerrado ou não existe, e aviso de falha mantendo o que foi digitado.
* Esqueleto do front-end em React com Vite, com Vitest para os testes unitários e Playwright para os testes de tela, em computador e em largura de celular.
* Tela do dia em andamento, sem abertura de caixa: abre direto no dia, mostra a data e a hora reais de início, os totais do dia e o aviso quando o dia começou em data anterior, sem bloquear o registro.
* Registro de venda com valor, canal, forma de pagamento e descrição opcional, com validação de todos os campos antes do envio, as mesmas mensagens da API, limpeza do formulário depois do sucesso e proteção contra o toque duplo.
* Fechamento do caixa com confirmação: o dia é encerrado, a tela relê o novo dia do servidor e mostra os totais zerados.
* Recusa de lançamento em dia encerrado ou não encontrado: a tela mostra a mensagem, passa para o dia em andamento e mantém o que foi digitado.
* Histórico mínimo dos dias encerrados, somente leitura, com início, encerramento, quantidade de lançamentos e valores.
* Esteira do GitHub Actions com os testes unitários, a versão de produção e os testes de tela a cada pedido de merge.
* Calculadora de troco na venda em dinheiro: campo de valor recebido, atalhos de valor exato e de notas de R$ 10, R$ 20, R$ 50, R$ 100 e R$ 200, e o troco em destaque enquanto o operador digita, ou quanto falta para cobrir a venda. O troco mostrado é só uma prévia em centavos exatos, e o que vale é o calculado pelo servidor.
* O valor recebido é validado antes do envio, com as mesmas mensagens da API, vai para a API só na venda em dinheiro e é descartado ao trocar a forma de pagamento e depois de uma venda registrada. O troco nunca é enviado.
* Histórico de dias encerrados com a diferença do caixa de cada dia (sobra, falta, exato ou sem conferência), as colunas de início, fechamento, lançamentos, entradas, despesas, sangrias e resultado, e os totais do histórico ou do período escolhido.
* Filtro `De` e `Até` pela data de início do dia, com `Limpar filtro`, e atalhos `Últimos 7 dias`, `Este mês` e `Tudo` calculados sobre a data de hoje do restaurante, sem depender do fuso do aparelho.
* Estados de carregamento, falha com `Tentar de novo`, histórico vazio e período sem dias; só a resposta do pedido mais recente é aplicada.

### Alterado
* A confirmação simples de encerramento do caixa dá lugar à janela de conferência cega, e `encerrarDia` passa a receber os valores da conferência. A conversão da vírgula dos valores fica em `utils/valor.js`.
* O início do dia passa a ser mostrado como dd/mm/aaaa hh:mm junto dos totais, e a quantidade de lançamentos do dia passa para o topo da tela.
* A tela de histórico mínima dá lugar à nova tela, e a mensagem de histórico vazio passa a ser "O histórico ainda está vazio.".
