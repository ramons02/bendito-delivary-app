import { useRef, useState } from 'react'
import { CAMPOS_ITEM, TAMANHO_MAXIMO_NOME, TEXTOS_CARDAPIO } from '../constants/cardapio.js'
import { criar } from '../services/cardapioService.js'
import { validarItem } from '../utils/itemCardapio.js'
import CampoValor from './CampoValor.jsx'

/**
 * Formulário do item novo. Confere o nome e o preço antes de enviar, com o
 * nome repetido conferido contra a lista exibida (`itens`), e mostra todas as
 * mensagens de uma vez. Durante o envio o botão fica indisponível e um novo
 * toque é ignorado. No sucesso, limpa os campos, devolve o foco ao nome e
 * entrega o item gravado à página.
 */
export default function FormItemCardapio({ itens = [], onCriar }) {
  const [nome, setNome] = useState('')
  const [preco, setPreco] = useState('')
  const [erros, setErros] = useState({})
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  const campoNome = useRef(null)

  const limparErro = (campo) =>
    setErros((atuais) => {
      if (!atuais[campo]) return atuais
      const proximos = { ...atuais }
      delete proximos[campo]
      return proximos
    })

  const enviar = async (evento) => {
    evento.preventDefault()
    if (enviandoRef.current) return

    const encontrados = validarItem({ nome, preco }, itens)
    setErros(encontrados)
    setAviso('')
    if (Object.keys(encontrados).length > 0) return

    enviandoRef.current = true
    setEnviando(true)
    try {
      const item = await criar({ nome, preco })
      setNome('')
      setPreco('')
      setErros({})
      onCriar?.(item)
      campoNome.current?.focus()
    } catch (erro) {
      if (erro.status === 400 && CAMPOS_ITEM.includes(erro.campo)) {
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
    <form
      className="cartao form"
      onSubmit={enviar}
      noValidate
      aria-labelledby="cardapio-novo-titulo"
    >
      <h2 className="titulo-secao" id="cardapio-novo-titulo">
        {TEXTOS_CARDAPIO.NOVO_ITEM}
      </h2>
      <div className={`campo ${erros.nome ? 'com-erro' : ''}`}>
        <label htmlFor="item-nome">{TEXTOS_CARDAPIO.NOME_DO_ITEM}</label>
        <input
          id="item-nome"
          ref={campoNome}
          className="texto"
          maxLength={TAMANHO_MAXIMO_NOME}
          autoComplete="off"
          placeholder={TEXTOS_CARDAPIO.EXEMPLO_NOME}
          value={nome}
          onChange={(e) => {
            setNome(e.target.value)
            limparErro('nome')
          }}
          aria-invalid={Boolean(erros.nome)}
          aria-describedby={erros.nome ? 'item-nome-erro' : undefined}
        />
        {erros.nome && (
          <p className="erro" id="item-nome-erro" role="alert">
            {erros.nome}
          </p>
        )}
      </div>
      <CampoValor
        id="item-preco"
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
      <button type="submit" className="botao botao-principal botao-grande" disabled={enviando}>
        {TEXTOS_CARDAPIO.ADICIONAR}
      </button>
    </form>
  )
}
