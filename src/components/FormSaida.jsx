import { useRef, useState } from 'react'
import {
  CATEGORIA_SANGRIA,
  CATEGORIAS_SAIDA,
  FALHA_REGISTRO_SAIDA,
  MENSAGENS_SAIDA,
  ORIGEM_GAVETA,
  ORIGENS_RECURSO,
  TEXTO_SANGRIA,
} from '../constants/saida.js'
import { MENSAGENS_DIA, MENSAGENS_VENDA, TAMANHO_MAXIMO_DESCRICAO } from '../constants/venda.js'
import { registrarSaida } from '../services/lancamentoService.js'
import CampoValor from './CampoValor.jsx'
import { analisarValor } from './FormVenda.jsx'
import Opcoes from './Opcoes.jsx'

const CAMPOS_DO_FORMULARIO = ['valor', 'categoria', 'origemRecurso', 'descricao']

/**
 * Confere os campos da saída antes do envio e devolve a mensagem de cada campo
 * com problema, para a tela mostrar todos de uma vez. O valor segue a regra da
 * venda, com a mensagem própria do teto da saída.
 */
export function validarSaida({ valor, categoria, origemRecurso, descricao }) {
  const erros = {}
  const analise = analisarValor(valor)
  if (analise.erro) {
    erros.valor =
      analise.erro === MENSAGENS_VENDA.VALOR_ACIMA_DO_LIMITE
        ? MENSAGENS_SAIDA.VALOR_ACIMA_DO_LIMITE
        : analise.erro
  }
  if (!categoria) erros.categoria = MENSAGENS_SAIDA.CATEGORIA_OBRIGATORIA
  if (categoria !== CATEGORIA_SANGRIA && !origemRecurso) {
    erros.origemRecurso = MENSAGENS_SAIDA.ORIGEM_OBRIGATORIA
  }
  if ((descricao ?? '').trim().length > TAMANHO_MAXIMO_DESCRICAO) {
    erros.descricao = MENSAGENS_SAIDA.DESCRICAO_LONGA
  }
  return erros
}

export default function FormSaida({ diaId, onRegistrar, onAtualizarDia, desabilitado = false }) {
  const [valor, setValor] = useState('')
  const [categoria, setCategoria] = useState('')
  const [origemRecurso, setOrigemRecurso] = useState('')
  const [descricao, setDescricao] = useState('')
  const [erros, setErros] = useState({})
  const [aviso, setAviso] = useState('')
  const [sucesso, setSucesso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  const campoValor = useRef(null)

  const sangria = categoria === CATEGORIA_SANGRIA
  const origemEfetiva = sangria ? ORIGEM_GAVETA : origemRecurso

  const limparErro = (campo) =>
    setErros((atuais) => {
      if (!atuais[campo]) return atuais
      const proximos = { ...atuais }
      delete proximos[campo]
      return proximos
    })

  const escolherCategoria = (codigo) => {
    setCategoria(codigo)
    limparErro('categoria')
    // Na sangria a origem fica fixa na gaveta. Ao trocar depois para outra
    // categoria, a origem continua na gaveta e pode ser mudada.
    if (codigo === CATEGORIA_SANGRIA) {
      setOrigemRecurso(ORIGEM_GAVETA)
      limparErro('origemRecurso')
    }
  }

  const limpar = () => {
    setValor('')
    setCategoria('')
    setOrigemRecurso('')
    setDescricao('')
    setErros({})
  }

  const enviar = async (evento) => {
    evento.preventDefault()
    if (enviandoRef.current || desabilitado) return

    const dados = { valor, categoria, origemRecurso: origemEfetiva, descricao }
    const encontrados = validarSaida(dados)
    setErros(encontrados)
    setAviso('')
    setSucesso('')
    if (Object.keys(encontrados).length > 0) return

    enviandoRef.current = true
    setEnviando(true)
    try {
      const saida = await registrarSaida(diaId, dados)
      limpar()
      setSucesso('Saída registrada.')
      onRegistrar?.(saida)
      campoValor.current?.focus()
    } catch (erro) {
      if (
        (erro.status === 422 && erro.message === MENSAGENS_DIA.DIA_ENCERRADO) ||
        (erro.status === 404 && erro.message === MENSAGENS_DIA.DIA_NAO_ENCONTRADO)
      ) {
        setAviso(erro.message)
        await onAtualizarDia?.(erro)
      } else if (erro.status === 400 && CAMPOS_DO_FORMULARIO.includes(erro.campo)) {
        setErros((atuais) => ({ ...atuais, [erro.campo]: erro.mensagemCampo }))
      } else if (erro.status === 400) {
        setAviso(erro.mensagemCampo)
      } else if (erro.status === 0 || erro.status >= 500) {
        setAviso(FALHA_REGISTRO_SAIDA)
      } else {
        setAviso(erro.message)
      }
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  return (
    <form className="form" onSubmit={enviar} noValidate aria-label="Registrar saída">
      <CampoValor
        id="saida-valor"
        rotulo="Valor da saída"
        valor={valor}
        inputRef={campoValor}
        onChange={(novo) => {
          setValor(novo)
          limparErro('valor')
        }}
        erro={erros.valor}
        desabilitado={desabilitado}
      />

      <Opcoes
        rotulo="Categoria"
        opcoes={CATEGORIAS_SAIDA}
        valor={categoria}
        onChange={escolherCategoria}
        erro={erros.categoria}
        desabilitado={desabilitado}
      />

      <Opcoes
        rotulo="Origem do recurso"
        opcoes={ORIGENS_RECURSO}
        valor={origemEfetiva}
        travadas={
          sangria
            ? ORIGENS_RECURSO.filter((o) => o.codigo !== ORIGEM_GAVETA).map((o) => o.codigo)
            : []
        }
        onChange={(novo) => {
          setOrigemRecurso(novo)
          limparErro('origemRecurso')
        }}
        erro={erros.origemRecurso}
        desabilitado={desabilitado}
      />
      {sangria && <p className="texto-suave">{TEXTO_SANGRIA}</p>}

      <div className={`campo ${erros.descricao ? 'com-erro' : ''}`}>
        <label htmlFor="saida-descricao">Descrição (opcional)</label>
        <input
          id="saida-descricao"
          className="texto"
          maxLength={TAMANHO_MAXIMO_DESCRICAO}
          placeholder="Ex.: botijão de gás"
          value={descricao}
          onChange={(e) => {
            setDescricao(e.target.value)
            limparErro('descricao')
          }}
          disabled={desabilitado}
          aria-invalid={Boolean(erros.descricao)}
          aria-describedby={erros.descricao ? 'saida-descricao-erro' : undefined}
        />
        {erros.descricao && (
          <p className="erro" id="saida-descricao-erro" role="alert">
            {erros.descricao}
          </p>
        )}
      </div>

      {aviso && (
        <p className="aviso-erro" role="alert">
          {aviso}
        </p>
      )}
      {sucesso && (
        <p className="aviso-ok" role="status">
          {sucesso}
        </p>
      )}

      <button
        type="submit"
        className="botao botao-secundario botao-grande"
        disabled={enviando || desabilitado}
      >
        {enviando ? 'Registrando...' : 'Registrar saída'}
      </button>
    </form>
  )
}
