# Changelog

Segue o versionamento semântico `vMAJOR.MINOR.PATCH`, como define o Artigo X da constituição. A tag é criada sobre `main` depois da publicação e a pedido do responsável.

## Não lançado

### Adicionado
* Esqueleto do front-end em React com Vite, com Vitest para os testes unitários e Playwright para os testes de tela, em computador e em largura de celular.
* Tela do dia em andamento, sem abertura de caixa: abre direto no dia, mostra a data e a hora reais de início, os totais do dia e o aviso quando o dia começou em data anterior, sem bloquear o registro.
* Registro de venda com valor, canal, forma de pagamento e descrição opcional, com validação de todos os campos antes do envio, as mesmas mensagens da API, limpeza do formulário depois do sucesso e proteção contra o toque duplo.
* Fechamento do caixa com confirmação: o dia é encerrado, a tela relê o novo dia do servidor e mostra os totais zerados.
* Recusa de lançamento em dia encerrado ou não encontrado: a tela mostra a mensagem, passa para o dia em andamento e mantém o que foi digitado.
* Histórico mínimo dos dias encerrados, somente leitura, com início, encerramento, quantidade de lançamentos e valores.
* Esteira do GitHub Actions com os testes unitários, a versão de produção e os testes de tela a cada pedido de merge.
