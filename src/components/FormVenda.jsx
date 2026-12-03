import { useRef, useState } from 'react'
import {
  CANAIS_VENDA,
  FORMA_DINHEIRO,
  FORMAS_PAGAMENTO,
  MENSAGENS_DIA,
  TAMANHO_MAXIMO_DESCRICAO,
} from '../constants/venda.js'
import { registrarVenda } from '../services/lancamentoService.js'
import { validarVenda } from '../utils/validacaoVenda.js'
import BlocoTroco from './BlocoTroco.jsx'
import CampoValor from './CampoValor.jsx'
import Opcoes from './Opcoes.jsx'

// Campos que o formulário mostra. Um 400 de outro campo, como `tipo`, vira aviso
// geral, para a recusa nunca ficar escondida.
const CAMPOS_DO_FORMULARIO = ['valor', 'canal', 'formaPagamento', 'valorRecebido', 'descricao']

export default function FormVenda({ diaId, onRegistrar, onAtualizarDia, desabilitado = false }) {
  const [valor, setValor] = useState('')
  const [canal, setCanal] = useState('')
  const [formaPagamento, setFormaPagamento] = useState('')
  const [valorRecebido, setValorRecebido] = useState('')
  const [descricao, setDescricao] = useState('')
  const [erros, setErros] = useState({})
  const [mensagem, setMensagem] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  const campoValor = useRef(null)

  const limpar = () => {
    setValor('')
    setCanal('')
    setFormaPagamento('')
    setValorRecebido('')
    setDescricao('')
    setErros({})
  }

  const limparErro = (campo) =>
    setErros((atuais) => {
      if (!atuais[campo]) return atuais
      const proximos = { ...atuais }
      delete proximos[campo]
      return proximos
    })

  const enviar = async (evento) => {
    evento.preventDefault()
    if (enviandoRef.current || desabilitado) return

    const { erros: encontrados } = validarVenda({
      valor,
      canal,
      formaPagamento,
      valorRecebido,
      descricao,
    })
    setErros(encontrados)
    setMensagem('')
    setSucesso('')
    if (Object.keys(encontrados).length > 0) return

    enviandoRef.current = true
    setEnviando(true)
    try {
      const venda = await registrarVenda(diaId, {
        valor,
        canal,
        formaPagamento,
        valorRecebido,
        descricao,
      })
      limpar()
      setSucesso('Venda registrada.')
      onRegistrar?.(venda)
      campoValor.current?.focus()
    } catch (erro) {
      if (
        (erro.status === 422 && erro.message === MENSAGENS_DIA.DIA_ENCERRADO) ||
        (erro.status === 404 && erro.message === MENSAGENS_DIA.DIA_NAO_ENCONTRADO)
      ) {
        setMensagem(erro.message)
        await onAtualizarDia?.(erro)
      } else if (
        erro.status === 400 &&
        CAMPOS_DO_FORMULARIO.includes(erro.campo) &&
        (erro.campo !== 'valorRecebido' || formaPagamento === FORMA_DINHEIRO)
      ) {
        setErros((atuais) => ({ ...atuais, [erro.campo]: erro.mensagemCampo }))
      } else {
        setMensagem(erro.status === 400 && erro.campo ? erro.mensagemCampo : erro.message)
      }
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  return (
    <form className="form" onSubmit={enviar} noValidate aria-label="Registrar venda">
      <CampoValor
        id="venda-valor"
        rotulo="Valor da venda"
        valor={valor}
        inputRef={campoValor}
        onChange={(novo) => {
          setValor(novo)
          limparErro('valor')
        }}
        erro={erros.valor}
        desabilitado={desabilitado}
        autoFocus
      />

      <Opcoes
        rotulo="Canal de venda"
        opcoes={CANAIS_VENDA}
        valor={canal}
        onChange={(novo) => {
          setCanal(novo)
          limparErro('canal')
        }}
        erro={erros.canal}
        desabilitado={desabilitado}
      />

      <Opcoes
        rotulo="Forma de pagamento"
        opcoes={FORMAS_PAGAMENTO}
        valor={formaPagamento}
        onChange={(novo) => {
          setFormaPagamento(novo)
          limparErro('formaPagamento')
          if (novo !== FORMA_DINHEIRO) {
            setValorRecebido('')
            limparErro('valorRecebido')
          }
        }}
        erro={erros.formaPagamento}
        desabilitado={desabilitado}
      />

      {formaPagamento === FORMA_DINHEIRO && (
        <BlocoTroco
          id="venda-recebido"
          valorVenda={valor}
          recebido={valorRecebido}
          onRecebido={(novo) => {
            setValorRecebido(novo)
            limparErro('valorRecebido')
          }}
          erro={erros.valorRecebido}
          desabilitado={desabilitado}
        />
      )}

      <div className={`campo ${erros.descricao ? 'com-erro' : ''}`}>
        <label htmlFor="venda-descricao">Pedido ou observação (opcional)</label>
        <input
          id="venda-descricao"
          className="texto"
          maxLength={TAMANHO_MAXIMO_DESCRICAO}
          placeholder="Ex.: duas marmitas grandes"
          value={descricao}
          onChange={(e) => {
            setDescricao(e.target.value)
            limparErro('descricao')
          }}
          disabled={desabilitado}
          aria-invalid={Boolean(erros.descricao)}
          aria-describedby={erros.descricao ? 'venda-descricao-erro' : undefined}
        />
        {erros.descricao && (
          <p className="erro" id="venda-descricao-erro" role="alert">
            {erros.descricao}
          </p>
        )}
      </div>

      {mensagem && (
        <p className="aviso-erro" role="alert">
          {mensagem}
        </p>
      )}
      {sucesso && (
        <p className="aviso-ok" role="status">
          {sucesso}
        </p>
      )}

      <button
        type="submit"
        className="botao botao-principal botao-grande"
        disabled={enviando || desabilitado}
      >
        {enviando ? 'Registrando...' : 'Registrar venda'}
      </button>
    </form>
  )
}
