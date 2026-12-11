import { useEffect, useRef, useState } from 'react'
import {
  CAMPOS_ITEM,
  MENSAGENS_CARDAPIO,
  TAMANHO_MAXIMO_NOME,
  TEXTOS_CARDAPIO,
} from '../constants/cardapio.js'
import { atualizar, inativar, reativar } from '../services/cardapioService.js'
import { formatarMoedaTexto } from '../utils/formato.js'
import { validarItem } from '../utils/itemCardapio.js'
import CampoValor from './CampoValor.jsx'

/**
 * Edição no próprio item, com `Nome` e `Preço` preenchidos. Confere os campos
 * antes de enviar, sem contar o próprio item como nome repetido, e mostra
 * todas as mensagens de uma vez. Durante o envio, `Salvar` fica indisponível.
 * O que foi digitado vive só aqui: `Cancelar` ou abrir outra edição descarta.
 */
function EdicaoItem({ item, itens, onCancelar, onSalvo, onNaoEncontrado }) {
  const [nome, setNome] = useState(item.nome)
  const [preco, setPreco] = useState(String(item.preco ?? '').replace('.', ','))
  const [erros, setErros] = useState({})
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  const campoNome = useRef(null)
  const idNome = `ed-nome-${item.id}`

  useEffect(() => {
    campoNome.current?.focus()
  }, [])

  const limparErro = (campo) =>
    setErros((atuais) => {
      if (!atuais[campo]) return atuais
      const proximos = { ...atuais }
      delete proximos[campo]
      return proximos
    })

  const salvar = async (evento) => {
    evento.preventDefault()
    if (enviandoRef.current) return

    const encontrados = validarItem({ nome, preco }, itens, item.id)
    setErros(encontrados)
    setAviso('')
    if (Object.keys(encontrados).length > 0) return

    enviandoRef.current = true
    setEnviando(true)
    try {
      const gravado = await atualizar(item.id, { nome, preco })
      onSalvo(gravado)
    } catch (erro) {
      if (erro.status === 404) {
        onNaoEncontrado()
      } else if (erro.status === 400 && CAMPOS_ITEM.includes(erro.campo)) {
        setErros((atuais) => ({ ...atuais, [erro.campo]: erro.mensagemCampo }))
      } else {
        setAviso(TEXTOS_CARDAPIO.FALHA_SALVAR)
      }
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  return (
    <form className="item-edicao" onSubmit={salvar} noValidate>
      <div className={`campo ${erros.nome ? 'com-erro' : ''}`}>
        <label htmlFor={idNome}>{TEXTOS_CARDAPIO.NOME}</label>
        <input
          id={idNome}
          ref={campoNome}
          className="texto"
          maxLength={TAMANHO_MAXIMO_NOME}
          autoComplete="off"
          value={nome}
          onChange={(e) => {
            setNome(e.target.value)
            limparErro('nome')
          }}
          aria-invalid={Boolean(erros.nome)}
          aria-describedby={erros.nome ? `${idNome}-erro` : undefined}
        />
        {erros.nome && (
          <p className="erro" id={`${idNome}-erro`} role="alert">
            {erros.nome}
          </p>
        )}
      </div>
      <CampoValor
        id={`ed-preco-${item.id}`}
        rotulo={TEXTOS_CARDAPIO.PRECO}
        valor={preco}
        onChange={(novo) => {
          setPreco(novo)
          limparErro('preco')
        }}
        erro={erros.preco}
      />
      {aviso && (
        <p className="aviso-erro" role="alert">
          {aviso}
        </p>
      )}
      <div className="acoes">
        <button type="button" className="botao botao-mini botao-contorno" onClick={onCancelar}>
          {TEXTOS_CARDAPIO.CANCELAR}
        </button>
        <button type="submit" className="botao botao-mini botao-principal" disabled={enviando}>
          {TEXTOS_CARDAPIO.SALVAR}
        </button>
      </div>
    </form>
  )
}

/**
 * Linha da lista do cardápio: nome, preço, a etiqueta do item inativo,
 * `Editar`, que abre a edição no próprio item, e `Inativar` ou `Reativar`,
 * sem confirmação. Quando a edição fecha por `Cancelar` ou depois de salvar,
 * o foco volta ao `Editar` do item. Depois de inativar ou reativar, o item vai
 * para a sua posição na lista e o foco fica no botão de situação dele. Na
 * falha, o item fica como estava e a linha avisa até a próxima tentativa.
 */
export default function ItemCardapioLinha({
  item,
  itens = [],
  editando = false,
  onEditar,
  onCancelar,
  onSalvo,
  onSituacaoAlterada,
  onNaoEncontrado,
}) {
  const botaoEditar = useRef(null)
  const botaoSituacao = useRef(null)
  const devolverFoco = useRef(false)
  const focarSituacao = useRef(false)
  const alterandoRef = useRef(false)
  const [alterando, setAlterando] = useState(false)
  const [falhaSituacao, setFalhaSituacao] = useState('')

  useEffect(() => {
    if (editando || !devolverFoco.current) return
    devolverFoco.current = false
    botaoEditar.current?.focus()
  }, [editando])

  // A linha pode ter mudado de lugar na lista: o foco volta ao botão depois da nova ordem.
  useEffect(() => {
    if (!focarSituacao.current) return
    focarSituacao.current = false
    botaoSituacao.current?.focus()
  }, [item.ativo])

  const alterarSituacao = async () => {
    if (alterandoRef.current) return
    alterandoRef.current = true
    setAlterando(true)
    setFalhaSituacao('')
    try {
      const gravado = await (item.ativo ? inativar(item.id) : reativar(item.id))
      if (gravado.ativo !== item.ativo) focarSituacao.current = true
      onSituacaoAlterada?.(gravado)
    } catch (erro) {
      if (erro.status === 404) onNaoEncontrado?.(MENSAGENS_CARDAPIO.ITEM_NAO_ENCONTRADO)
      else setFalhaSituacao(TEXTOS_CARDAPIO.FALHA_SITUACAO)
    } finally {
      alterandoRef.current = false
      setAlterando(false)
    }
  }

  const fecharEdicao = (fechar) => {
    devolverFoco.current = true
    fechar()
  }

  return (
    <li className={`item-cardapio ${item.ativo ? '' : 'inativo'}`}>
      {editando ? (
        <EdicaoItem
          item={item}
          itens={itens}
          onCancelar={() => fecharEdicao(() => onCancelar?.())}
          onSalvo={(gravado) => fecharEdicao(() => onSalvo?.(gravado))}
          onNaoEncontrado={() => onNaoEncontrado?.(MENSAGENS_CARDAPIO.ITEM_NAO_ENCONTRADO)}
        />
      ) : (
        <>
          <div className="item-info">
            <strong>{item.nome}</strong>
            <span>{formatarMoedaTexto(item.preco)}</span>
            {!item.ativo && <span className="etiqueta estorno">{TEXTOS_CARDAPIO.INATIVO}</span>}
          </div>
          <div className="item-acoes">
            <button
              type="button"
              ref={botaoEditar}
              className="botao botao-mini botao-contorno"
              onClick={() => onEditar?.(item.id)}
            >
              {TEXTOS_CARDAPIO.EDITAR}
            </button>
            <button
              type="button"
              ref={botaoSituacao}
              className="botao botao-mini botao-contorno"
              onClick={alterarSituacao}
              disabled={alterando}
            >
              {item.ativo ? TEXTOS_CARDAPIO.INATIVAR : TEXTOS_CARDAPIO.REATIVAR}
            </button>
          </div>
          {falhaSituacao && (
            <p className="aviso-erro" role="alert">
              {falhaSituacao}
            </p>
          )}
        </>
      )}
    </li>
  )
}
