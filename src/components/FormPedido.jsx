import { useRef, useState } from 'react'
import {
  CAMPOS_PEDIDO,
  MENSAGENS_PEDIDO,
  QUANTIDADE_MAXIMA,
  TAMANHO_MAXIMO_CLIENTE,
  TAMANHO_MAXIMO_OBSERVACAO,
  TEXTOS_PEDIDO,
  TOTAL_MAXIMO_CENTAVOS,
} from '../constants/pedido.js'
import {
  CANAIS_VENDA,
  FORMA_DINHEIRO,
  FORMAS_PAGAMENTO,
  MENSAGENS_DIA,
} from '../constants/venda.js'
import { registrarPedido } from '../services/pedidoService.js'
import { formatarMoedaTexto } from '../utils/formato.js'
import {
  centavosParaTexto,
  subtotalEmCentavos,
  totalEmCentavos,
  validarPedido,
} from '../utils/pedido.js'
import { centavosParaCampo } from '../utils/troco.js'
import BlocoTroco from './BlocoTroco.jsx'
import Opcoes from './Opcoes.jsx'

function ErroDoCampo({ id, texto }) {
  if (!texto) return null
  return (
    <p className="erro" id={id} role="alert">
      {texto}
    </p>
  )
}

/**
 * Pedido atual: os campos do cliente, as linhas com as quantidades, o total, o
 * canal, a forma de pagamento, a calculadora de troco em dinheiro e a
 * observação. O estado do pedido vive na `PedidosPage`, que o recebe de volta
 * por `despachar`; aqui ficam a validação antes do envio, o envio com o dia
 * exibido e o tratamento de cada resposta. Nenhuma mensagem move o foco, e o
 * segundo toque durante o envio é ignorado.
 *
 * No sucesso, o pedido, os campos, as mensagens e a busca são limpos e
 * `Registrar pedido` volta a ficar disponível; só então `aoRegistrarPedido`
 * recebe o pedido gravado e o botão `Registrar pedido`, para quem abriu a
 * janela do pedido devolver o foco a ele.
 */
export default function FormPedido({
  diaId,
  pronto = false,
  linhas,
  campos,
  erros,
  mensagem,
  despachar,
  onRecarregarCardapio,
  onRecarregarDia,
  aoRegistrarPedido,
}) {
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  const botaoRegistrar = useRef(null)

  const total = totalEmCentavos(linhas)
  const erroTotal =
    erros.total || (total > TOTAL_MAXIMO_CENTAVOS ? MENSAGENS_PEDIDO.TOTAL_ACIMA_DO_LIMITE : '')
  const emDinheiro = campos.formaPagamento === FORMA_DINHEIRO
  const mudarCampo = (nome) => (valor) => despachar({ tipo: 'campo', nome, valor })

  const tratarRecusa = async (erro) => {
    if (erro.status === 422 && erro.message === MENSAGENS_PEDIDO.PRECO_ALTERADO) {
      despachar({ tipo: 'recusado', mensagem: erro.message })
      await onRecarregarCardapio?.()
      return
    }
    if (
      (erro.status === 422 && erro.message === MENSAGENS_DIA.DIA_ENCERRADO) ||
      (erro.status === 404 && erro.message === MENSAGENS_DIA.DIA_NAO_ENCONTRADO)
    ) {
      despachar({ tipo: 'recusado', mensagem: erro.message })
      await onRecarregarDia?.()
      return
    }
    if (erro.status === 400 && erro.campo) {
      const doFormulario =
        CAMPOS_PEDIDO.includes(erro.campo) && (erro.campo !== 'valorRecebido' || emDinheiro)
      if (doFormulario) {
        despachar({ tipo: 'recusado', erros: { [erro.campo]: erro.mensagemCampo } })
        if (erro.campo === 'itens' && erro.mensagemCampo === MENSAGENS_PEDIDO.ITEM_INDISPONIVEL) {
          await onRecarregarCardapio?.()
        }
      } else {
        despachar({ tipo: 'recusado', mensagem: erro.mensagemCampo })
      }
      return
    }
    const falhaGeral = erro.status === 0 || erro.status >= 500 || !erro.corpo
    despachar({
      tipo: 'recusado',
      mensagem: falhaGeral ? MENSAGENS_PEDIDO.FALHA_ENVIO : erro.message,
    })
  }

  const enviar = async (evento) => {
    evento.preventDefault()
    if (enviandoRef.current || !pronto) return

    const encontrados = validarPedido({ ...campos, linhas })
    despachar({ tipo: 'validado', erros: encontrados })
    if (Object.keys(encontrados).length > 0) return

    enviandoRef.current = true
    setEnviando(true)
    let registrado = null
    try {
      registrado = await registrarPedido(diaId, { ...campos, linhas })
      despachar({ tipo: 'registrado' })
    } catch (erro) {
      await tratarRecusa(erro)
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
    if (registrado) aoRegistrarPedido?.(registrado, botaoRegistrar.current)
  }

  return (
    <form
      className="cartao form"
      onSubmit={enviar}
      noValidate
      aria-labelledby="pedido-atual-titulo"
    >
      <h2 className="titulo-secao" id="pedido-atual-titulo">
        {TEXTOS_PEDIDO.PEDIDO_ATUAL}
      </h2>

      <div className={`campo ${erros.cliente ? 'com-erro' : ''}`}>
        <label htmlFor="pedido-cliente">{TEXTOS_PEDIDO.NOME_DO_CLIENTE}</label>
        <input
          id="pedido-cliente"
          className="texto"
          autoComplete="off"
          maxLength={TAMANHO_MAXIMO_CLIENTE}
          placeholder={TEXTOS_PEDIDO.EXEMPLO_CLIENTE}
          value={campos.cliente}
          onChange={(evento) => mudarCampo('cliente')(evento.target.value)}
          aria-invalid={Boolean(erros.cliente)}
          aria-describedby={erros.cliente ? 'pedido-cliente-erro' : undefined}
        />
        <ErroDoCampo id="pedido-cliente-erro" texto={erros.cliente} />
      </div>

      <div className={`campo ${erros.telefone ? 'com-erro' : ''}`}>
        <label htmlFor="pedido-telefone">{TEXTOS_PEDIDO.TELEFONE}</label>
        <input
          id="pedido-telefone"
          className="texto"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          maxLength={16}
          placeholder={TEXTOS_PEDIDO.EXEMPLO_TELEFONE}
          value={campos.telefone}
          onChange={(evento) => mudarCampo('telefone')(evento.target.value)}
          aria-invalid={Boolean(erros.telefone)}
          aria-describedby={erros.telefone ? 'pedido-telefone-erro' : undefined}
        />
        <ErroDoCampo id="pedido-telefone-erro" texto={erros.telefone} />
      </div>

      <div className={`campo ${erros.itens ? 'com-erro' : ''}`}>
        <span className="rotulo" id="pedido-itens-rotulo">
          {TEXTOS_PEDIDO.ITENS}
        </span>
        {linhas.length === 0 ? (
          <p className="texto-suave vazio-linha">{TEXTOS_PEDIDO.ITENS_VAZIO}</p>
        ) : (
          <ul className="linhas-pedido" aria-labelledby="pedido-itens-rotulo">
            {linhas.map((linha) => (
              <li key={linha.itemCardapioId} className="linha-pedido">
                <div className="linha-nome">
                  <strong>{linha.nome}</strong>
                  <span>{formatarMoedaTexto(linha.preco)} cada</span>
                </div>
                <div className="qtd">
                  <button
                    type="button"
                    aria-label={`Diminuir ${linha.nome}`}
                    onClick={() =>
                      despachar({ tipo: 'quantidade', id: linha.itemCardapioId, variacao: -1 })
                    }
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 12h12" />
                    </svg>
                  </button>
                  <span aria-label={`Quantidade de ${linha.nome}`}>{linha.quantidade}</span>
                  <button
                    type="button"
                    aria-label={`Aumentar ${linha.nome}`}
                    disabled={linha.quantidade >= QUANTIDADE_MAXIMA}
                    onClick={() =>
                      despachar({ tipo: 'quantidade', id: linha.itemCardapioId, variacao: 1 })
                    }
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M6 12h12M12 6v12" />
                    </svg>
                  </button>
                </div>
                <div className="linha-subtotal">
                  {formatarMoedaTexto(centavosParaTexto(subtotalEmCentavos(linha)))}
                </div>
                <button
                  type="button"
                  className="remover"
                  aria-label={`${TEXTOS_PEDIDO.REMOVER} ${linha.nome}`}
                  onClick={() => despachar({ tipo: 'remover', id: linha.itemCardapioId })}
                >
                  {TEXTOS_PEDIDO.REMOVER}
                </button>
              </li>
            ))}
          </ul>
        )}
        <ErroDoCampo id="pedido-itens-erro" texto={erros.itens} />
      </div>

      <div className="campo">
        <div className="total-pedido">
          <span>{TEXTOS_PEDIDO.TOTAL}</span>
          <strong>{formatarMoedaTexto(centavosParaTexto(total))}</strong>
        </div>
        <ErroDoCampo id="pedido-total-erro" texto={erroTotal} />
      </div>

      <Opcoes
        rotulo="Canal de venda"
        opcoes={CANAIS_VENDA}
        valor={campos.canal}
        onChange={mudarCampo('canal')}
        erro={erros.canal}
      />

      <Opcoes
        rotulo="Forma de pagamento"
        opcoes={FORMAS_PAGAMENTO}
        valor={campos.formaPagamento}
        onChange={mudarCampo('formaPagamento')}
        erro={erros.formaPagamento}
      />

      {emDinheiro && (
        <BlocoTroco
          id="pedido-recebido"
          valorVenda={total > 0 ? centavosParaCampo(total) : ''}
          recebido={campos.valorRecebido}
          onRecebido={mudarCampo('valorRecebido')}
          erro={erros.valorRecebido}
        />
      )}

      <div className={`campo ${erros.observacao ? 'com-erro' : ''}`}>
        <label htmlFor="pedido-observacao">{TEXTOS_PEDIDO.OBSERVACAO}</label>
        <input
          id="pedido-observacao"
          className="texto"
          autoComplete="off"
          maxLength={TAMANHO_MAXIMO_OBSERVACAO}
          placeholder={TEXTOS_PEDIDO.EXEMPLO_OBSERVACAO}
          value={campos.observacao}
          onChange={(evento) => mudarCampo('observacao')(evento.target.value)}
          aria-invalid={Boolean(erros.observacao)}
          aria-describedby={erros.observacao ? 'pedido-observacao-erro' : undefined}
        />
        <ErroDoCampo id="pedido-observacao-erro" texto={erros.observacao} />
      </div>

      {mensagem && (
        <p className="aviso-erro" role="alert">
          {mensagem}
        </p>
      )}

      <div className="acoes acoes-pedido">
        <button
          type="button"
          className="botao botao-contorno"
          onClick={() => despachar({ tipo: 'limpar' })}
          disabled={enviando}
        >
          {TEXTOS_PEDIDO.LIMPAR}
        </button>
        <button
          type="submit"
          ref={botaoRegistrar}
          className="botao botao-principal"
          disabled={!pronto || enviando}
        >
          {TEXTOS_PEDIDO.REGISTRAR}
        </button>
      </div>
    </form>
  )
}
