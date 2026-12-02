# Bendito Fogão, App

Front-end do sistema de controle de caixa da marmitaria delivery Bendito Fogão. É a interface usada no balcão para registrar vendas e pedidos, controlar as saídas e fechar o caixa do dia.

O repositório já tem a tela do dia em andamento, o registro de venda, o fechamento do caixa e o histórico mínimo. As demais telas entram conforme as histórias de usuário são implementadas. O protótipo navegável que serve de base continua no repositório de documentação, em `prototipo/`.

## Tecnologia

| Item | Escolha |
|---|---|
| Biblioteca | React |
| Ferramenta de build | Vite |
| Testes unitários | Vitest |
| Testes de tela | Playwright |

## Telas

* Apresentação e login do administrador
* Vendas do dia, com painel, nova venda, nova saída e fechamento do caixa
* Pedidos, com montagem do pedido, cupom, comanda da cozinha e mensagens de WhatsApp
* Cardápio de itens
* Histórico de dias encerrados, com totais por período e exportação

## Regras de interface

* Tema claro, com a identidade da logo: laranja de chama, vermelho, dourado e marrom escuro.
* Responsivo para computador, tablet e celular, usando a largura disponível.
* Textos em português do Brasil, sem emoji e sem travessão.
* Nenhum código de história de usuário aparece na interface.

## Testes

Toda implementação ou correção entra com testes, como define o Artigo XI da constituição: unitários, de regressão e de tela com Playwright, em computador e em largura de celular. A API é testada de ponta a ponta no repositório do back-end.

## Rodando

Requer Node.js 20 ou superior.

```bash
npm install
npm run dev          # tela em desenvolvimento, com a API em http://localhost:8080
npm test             # testes unitários com Vitest
npx playwright install chromium   # uma vez, antes dos testes de tela
npm run test:e2e     # testes de tela, em computador e em celular
```

Os testes de tela substituem a API por respostas controladas e não precisam do back-end ligado. Cada fluxo fica em `tests/e2e/fluxos/` e é chamado por um arquivo de computador e outro de celular, terminado em `-celular` ou `-mobile`. A esteira em `.github/workflows/testes-app.yml` roda tudo a cada pedido de merge.

## Configuração

O endereço da API e demais parâmetros vêm de variáveis de ambiente. Os nomes e os modelos por ambiente ficam no repositório `bendito-delivary-infra`.

## Fluxo de trabalho

* `main` é a produção e `dev` é a homologação.
* Todo trabalho nasce em um ramo próprio a partir de `dev` e chega por pull request. O merge é feito somente pelo responsável do projeto.
* Versões no padrão semântico `vMAJOR.MINOR.PATCH`, com tag sobre `main` e entrada no `CHANGELOG.md`.

## Repositórios do projeto

* [bendito-delivary-documentacao](https://github.com/ramons02/bendito-delivary-documentacao): constituição, histórias de usuário e protótipo
* [bendito-delivary-api](https://github.com/ramons02/bendito-delivary-api): back-end em Java
* [bendito-delivary-app](https://github.com/ramons02/bendito-delivary-app): este repositório
* [bendito-delivary-infra](https://github.com/ramons02/bendito-delivary-infra): variáveis de ambiente e configuração dos ambientes
