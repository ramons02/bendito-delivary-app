import { useEffect, useRef, useState } from 'react'
import { TEXTOS_CONFIGURACAO } from '../constants/configuracao.js'
import { CORES, TEXTOS_IDENTIDADE as T, TIPOS_DE_IMAGEM } from '../constants/marca.js'
import { useMarca } from '../contexts/MarcaContexto.jsx'
import { restaurar, salvar } from '../services/marcaService.js'
import { primeiroRecusado, useFocoPendente } from '../utils/focoPendente.js'
import { urlLogo } from '../utils/marca.js'
import { conferirImagem, imagemEmBase64, validarMarca } from '../utils/validacaoMarca.js'
import { AlertaConfiguracao, AvisoSucesso, CampoConfiguracao } from './CamposConfiguracao.jsx'

const IDS = {
  nome: 'marca-nome',
  lema: 'marca-lema',
  whatsapp1: 'marca-whatsapp1',
  whatsapp2: 'marca-whatsapp2',
  instagram: 'marca-instagram',
  cor: 'marca-cor-LARANJA',
}
const ID_ERRO_LOGO = 'marca-logo-erro'
const ID_ERRO_COR = 'marca-cor-erro'
const ID_BOTAO_LOGO = 'marca-escolher-imagem'
const ID_RESTAURAR = 'marca-restaurar-padrao'
const ID_CANCELAR_RESTAURAR = 'marca-restaurar-cancelar'

/** Campos do formulário a partir de uma identidade gravada. */
function camposDaMarca(marca) {
  return {
    nome: marca.nome ?? '',
    lema: marca.lema ?? '',
    whatsapp1: marca.whatsapp1 ?? '',
    whatsapp2: marca.whatsapp2 ?? '',
    instagram: marca.instagram ?? '',
    cor: marca.cor ?? CORES[0].codigo,
  }
}

/**
 * Seção Identidade da marca da configuração: a logo atual, a escolha de uma
 * imagem nova com a prévia (conferida antes pelo tipo do conteúdo e pelo
 * tamanho), os campos, a cor principal e os botões `Salvar identidade` e
 * `Restaurar padrão`, este com confirmação. Confere os campos antes de enviar,
 * mostra as recusas do servidor no campo do prefixo e a falha de rede sem
 * perder o que foi digitado. Salvo ou restaurado, entrega a identidade gravada
 * a `aoMudarMarca`, que a aplica em todas as telas na hora.
 */
export default function IdentidadeMarca() {
  const { marca, aoMudarMarca } = useMarca()
  const [campos, setCampos] = useState(() => camposDaMarca(marca))
  const [erros, setErros] = useState({})
  const [escolhida, setEscolhida] = useState(null)
  const [erroLogo, setErroLogo] = useState('')
  const [alerta, setAlerta] = useState('')
  const [aviso, setAviso] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const enviandoRef = useRef(false)
  const entradaArquivo = useRef(null)
  const focar = useFocoPendente()

  // A prévia é liberada ao trocar de imagem e ao sair da tela.
  useEffect(() => {
    if (!escolhida) return undefined
    return () => URL.revokeObjectURL(escolhida.url)
  }, [escolhida])

  const editar = (campo) => (valor) => {
    setCampos((atuais) => ({ ...atuais, [campo]: valor }))
    setErros((atuais) => (atuais[campo] ? { ...atuais, [campo]: '' } : atuais))
    setAviso('')
  }

  async function escolherImagem(evento) {
    const arquivo = evento.target.files?.[0]
    evento.target.value = ''
    setAviso('')
    if (!arquivo) return
    const { erro } = await conferirImagem(arquivo)
    if (erro) {
      setErroLogo(erro)
      return
    }
    setErroLogo('')
    setEscolhida({ arquivo, url: URL.createObjectURL(arquivo) })
  }

  /** Envio comum de salvar e restaurar, com o toque duplo ignorado. */
  async function enviar(chamar, aoConcluir) {
    if (enviandoRef.current) return
    enviandoRef.current = true
    setEnviando(true)
    setAlerta('')
    setAviso('')
    try {
      const gravada = await chamar()
      setEnviando(false)
      aoMudarMarca(gravada)
      setCampos(camposDaMarca(gravada))
      setErros({})
      setErroLogo('')
      setEscolhida(null)
      aoConcluir()
    } catch (erro) {
      setEnviando(false)
      if (erro?.status === 401) return
      if (erro?.status === 400 && erro.campo === 'logo') {
        setErroLogo(erro.mensagemCampo)
        focar(ID_BOTAO_LOGO)
      } else if (erro?.status === 400 && erro.campo && IDS[erro.campo]) {
        setErros({ [erro.campo]: erro.mensagemCampo })
        focar(IDS[erro.campo])
      } else {
        setAlerta(TEXTOS_CONFIGURACAO.FALHA_SALVAR)
      }
    } finally {
      enviandoRef.current = false
    }
  }

  async function salvarIdentidade(evento) {
    evento.preventDefault()
    if (enviandoRef.current) return
    setAlerta('')
    setAviso('')
    const { erros: recusas } = validarMarca(campos)
    setErros(recusas)
    const primeiro = primeiroRecusado(recusas, IDS)
    if (primeiro) {
      focar(primeiro)
      return
    }
    await enviar(
      async () => salvar(campos, escolhida ? await imagemEmBase64(escolhida.arquivo) : undefined),
      () => setAviso(T.SALVA)
    )
  }

  function abrirConfirmacao() {
    setAviso('')
    setConfirmando(true)
    focar(ID_CANCELAR_RESTAURAR)
  }

  function cancelarRestauracao() {
    setConfirmando(false)
    focar(ID_RESTAURAR)
  }

  const confirmarRestauracao = () =>
    enviar(restaurar, () => {
      setConfirmando(false)
      setAviso(T.RESTAURADA)
    })

  return (
    <section className="cartao config-secao" aria-labelledby="config-identidade">
      <h3 id="config-identidade">{T.TITULO}</h3>
      <AvisoSucesso texto={aviso} />
      <form
        className="config-secao"
        aria-labelledby="config-identidade"
        onSubmit={salvarIdentidade}
        noValidate
      >
        <div className={`campo ${erroLogo ? 'com-erro' : ''}`}>
          <span className="rotulo">{T.LOGO}</span>
          <div className="config-logo">
            {escolhida ? (
              <img src={escolhida.url} alt={T.PREVIA} />
            ) : (
              <img src={urlLogo(marca)} alt={T.LOGO_ATUAL} />
            )}
            <button
              type="button"
              id={ID_BOTAO_LOGO}
              className="botao botao-contorno"
              aria-describedby={erroLogo ? ID_ERRO_LOGO : undefined}
              onClick={() => entradaArquivo.current?.click()}
            >
              {T.ESCOLHER_IMAGEM}
            </button>
            <input
              ref={entradaArquivo}
              className="config-arquivo"
              type="file"
              accept={TIPOS_DE_IMAGEM}
              tabIndex={-1}
              aria-hidden="true"
              data-testid="marca-arquivo"
              onChange={escolherImagem}
            />
          </div>
          {erroLogo && (
            <p className="erro" id={ID_ERRO_LOGO}>
              {erroLogo}
            </p>
          )}
        </div>
        <div className="config-forms">
          <CampoConfiguracao
            id={IDS.nome}
            rotulo={T.NOME}
            erro={erros.nome}
            valor={campos.nome}
            onValor={editar('nome')}
          />
          <CampoConfiguracao
            id={IDS.lema}
            rotulo={T.LEMA}
            erro={erros.lema}
            valor={campos.lema}
            onValor={editar('lema')}
          />
          <CampoConfiguracao
            id={IDS.whatsapp1}
            rotulo={T.WHATSAPP1}
            inputMode="numeric"
            autoComplete="off"
            erro={erros.whatsapp1}
            valor={campos.whatsapp1}
            onValor={editar('whatsapp1')}
          />
          <CampoConfiguracao
            id={IDS.whatsapp2}
            rotulo={T.WHATSAPP2}
            inputMode="numeric"
            autoComplete="off"
            erro={erros.whatsapp2}
            valor={campos.whatsapp2}
            onValor={editar('whatsapp2')}
          />
          <CampoConfiguracao
            id={IDS.instagram}
            rotulo={T.INSTAGRAM}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            erro={erros.instagram}
            valor={campos.instagram}
            onValor={editar('instagram')}
          />
        </div>
        <fieldset
          className="config-cores"
          aria-describedby={erros.cor ? ID_ERRO_COR : undefined}
          aria-invalid={erros.cor ? 'true' : undefined}
        >
          <legend>{T.COR}</legend>
          {CORES.map((cor) => (
            <label key={cor.codigo} className="config-cor">
              <input
                type="radio"
                id={`marca-cor-${cor.codigo}`}
                name="marca-cor"
                value={cor.codigo}
                checked={campos.cor === cor.codigo}
                onChange={() => editar('cor')(cor.codigo)}
              />
              <span className="config-amostra" aria-hidden="true">
                <span style={{ background: cor.principal }} />
                <span style={{ background: cor.escuro }} />
              </span>
              {cor.nome}
            </label>
          ))}
        </fieldset>
        {erros.cor && (
          <p className="erro" id={ID_ERRO_COR}>
            {erros.cor}
          </p>
        )}
        <AlertaConfiguracao texto={alerta} />
        <div className="config-acoes">
          <button type="submit" className="botao botao-principal" disabled={enviando}>
            {T.SALVAR}
          </button>
          <button
            type="button"
            id={ID_RESTAURAR}
            className="botao botao-contorno"
            onClick={abrirConfirmacao}
          >
            {T.RESTAURAR_PADRAO}
          </button>
        </div>
      </form>
      {confirmando && (
        <div className="config-confirmacao">
          <p>{T.PERGUNTA_RESTAURAR}</p>
          <div className="config-acoes">
            <button
              type="button"
              id={ID_CANCELAR_RESTAURAR}
              className="botao botao-contorno"
              onClick={cancelarRestauracao}
            >
              {T.CANCELAR}
            </button>
            <button
              type="button"
              className="botao botao-principal"
              disabled={enviando}
              onClick={confirmarRestauracao}
            >
              {T.RESTAURAR}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
