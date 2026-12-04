import { useId, useState } from 'react'
import { ETAPA_INICIAL, TEXTOS_WHATSAPP as T } from '../constants/whatsapp.js'
import { useMarca } from '../contexts/MarcaContexto.jsx'
import {
  ETAPAS_WHATSAPP,
  formatarTelefone,
  linkWhatsApp,
  mensagemPedido,
} from '../utils/whatsapp.js'
import { textoComanda } from '../utils/comandaTexto.js'
import BotaoCopiar from './BotaoCopiar.jsx'

/**
 * Seção `WhatsApp` da janela do pedido: as três mensagens prontas num grupo
 * de botões de opção nativos (sempre `Pedido recebido` ao montar), a prévia
 * do texto escolhido, o telefone mascarado ou o aviso de pedido sem telefone,
 * o link `Abrir no WhatsApp`, só com telefone, `Copiar mensagem` e
 * `Copiar comanda em texto`, que copia a comanda da cozinha sem preços. Não
 * chama nenhum serviço e não grava nada: a mensagem e a comanda são montadas
 * a partir do pedido que a janela já tem, com o nome e o lema da marca em uso.
 * Fica fora do papel na impressão.
 */
export default function AvisoWhatsApp({ pedido }) {
  const [etapa, setEtapa] = useState(ETAPA_INICIAL)
  const { marca } = useMarca()
  const idBase = useId()
  const idTitulo = `${idBase}-titulo`
  const texto = mensagemPedido(pedido, etapa, marca)
  const telefone = pedido?.telefone

  return (
    <section className="whats nao-imprimir" aria-labelledby={idTitulo}>
      <h3 className="whats-titulo" id={idTitulo}>
        {T.TITULO}
      </h3>
      <fieldset className="whats-etapas">
        <legend className="visualmente-oculto">{T.MENSAGEM_PARA_O_CLIENTE}</legend>
        {ETAPAS_WHATSAPP.map((opcao) => {
          const escolhida = etapa === opcao.chave
          return (
            <label key={opcao.chave} className={`opcao whats-opcao ${escolhida ? 'marcada' : ''}`}>
              <input
                type="radio"
                name={`${idBase}-etapa`}
                value={opcao.chave}
                checked={escolhida}
                onChange={() => setEtapa(opcao.chave)}
              />
              {opcao.rotulo}
            </label>
          )
        })}
      </fieldset>
      <pre className="whats-previa">{texto}</pre>
      <p className="texto-suave whats-fone">
        {telefone ? `${T.CLIENTE} ${formatarTelefone(telefone)}` : T.SEM_TELEFONE}
      </p>
      <div className="whats-acoes">
        {telefone && (
          <a
            className="botao botao-mini botao-principal"
            href={linkWhatsApp(telefone, texto)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {T.ABRIR_NO_WHATSAPP}
          </a>
        )}
        <BotaoCopiar texto={texto} rotulo={T.COPIAR_MENSAGEM} />
        <BotaoCopiar texto={textoComanda(pedido)} rotulo={T.COPIAR_COMANDA} />
      </div>
    </section>
  )
}
