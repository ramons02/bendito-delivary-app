# Changelog

Segue o versionamento semântico `vMAJOR.MINOR.PATCH`, como define o Artigo X da constituição. A tag é criada sobre `main` depois da publicação e a pedido do responsável.

## Não lançado

### Adicionado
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
