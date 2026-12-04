import { useEffect, useRef, useState } from 'react'
import {
  CAMPOS_ITEM,
  MENSAGENS_CARDAPIO,
  TAMANHO_MAXIMO_NOME,
  TEXTOS_CARDAPIO,
} from '../constants/cardapio.js'
import { atualizar } from '../services/cardapioService.js'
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
 * Linha da lista do cardápio: nome, preço, a etiqueta do item inativo e
 * `Editar`, que abre a edição no próprio item. Quando a edição fecha por
 * `Cancelar` ou depois de salvar, o foco volta ao `Editar` do item.
 */
export default function ItemCardapioLinha({
  item,
  itens = [],
  editando = false,
  onEditar,
  onCancelar,
  onSalvo,
  onNaoEncontrado,
}) {
  const botaoEditar = useRef(null)
  const devolverFoco = useRef(false)

  useEffect(() => {
    if (editando || !devolverFoco.current) return
    devolverFoco.current = false
    botaoEditar.current?.focus()
  }, [editando])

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
          </div>
        </>
      )}
    </li>
  )
}
