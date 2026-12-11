import { TEXTOS_CARDAPIO_PARA_ENVIAR as T } from '../constants/cardapio.js'
import { useMarca } from '../contexts/MarcaContexto.jsx'
import { textoCardapio } from '../utils/textoCardapio.js'
import { linkWhatsApp } from '../utils/whatsapp.js'
import BotaoCopiar from './BotaoCopiar.jsx'

/**
 * Seção `Cardápio para enviar`: a prévia do texto com os itens ativos de
 * `itens`, o link `Abrir no WhatsApp` sem número, para o atendente escolher o
 * contato, e o botão de copiar. Sem estado próprio e sem pedido ao servidor:
 * o texto é refeito a cada renderização a partir da lista gravada e da marca
 * em uso. Sem item
 * ativo, o link fica sem endereço, fora da tabulação e anunciado como
 * indisponível, e a cópia continua disponível.
 */
export default function CardapioParaEnviar({ itens }) {
  const { marca } = useMarca()
  const texto = textoCardapio(itens, marca)
  const temAtivo = (itens ?? []).some((item) => item.ativo)

  return (
    <section className="cartao whats-cardapio" aria-labelledby="cardapio-envio-titulo">
      <h2 className="titulo-secao" id="cardapio-envio-titulo">
        {T.TITULO}
      </h2>
      <p className="texto-suave">{T.AJUDA}</p>
      <pre className="whats-previa">{texto}</pre>
      <div className="whats-acoes">
        {temAtivo ? (
          <a
            className="botao botao-mini botao-principal"
            href={linkWhatsApp(null, texto)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {T.ABRIR_NO_WHATSAPP}
          </a>
        ) : (
          <a
            className="botao botao-mini botao-principal desativado"
            role="link"
            aria-disabled="true"
          >
            {T.ABRIR_NO_WHATSAPP}
          </a>
        )}
        <BotaoCopiar texto={texto} rotulo={T.COPIAR} />
      </div>
    </section>
  )
}
