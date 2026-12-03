import { useCallback, useEffect, useRef, useState } from 'react'
import FechamentoCaixa from '../components/FechamentoCaixa.jsx'
import FormSaida from '../components/FormSaida.jsx'
import FormVenda from '../components/FormVenda.jsx'
import ListaMovimentos from '../components/ListaMovimentos.jsx'
import PainelResumo from '../components/PainelResumo.jsx'
import ResumoDia from '../components/ResumoDia.jsx'
import { MENSAGENS_ESTORNO, TEXTOS_MOVIMENTACOES } from '../constants/movimentacoes.js'
import { MENSAGENS_DIA } from '../constants/venda.js'
import { TEXTOS_FECHAMENTO } from '../constants/fechamento.js'
import { buscarDiaAtual } from '../services/diaService.js'
import { estornar, listar } from '../services/lancamentoService.js'
import { obterResumo } from '../services/resumoDiaService.js'

export default function DiaPage() {
  const [dia, setDia] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [mensagem, setMensagem] = useState('')
  // Janela de fechamento do caixa (HU-008) e o aviso da última recusa de dia.
  const [fechando, setFechando] = useState(false)
  const [erroFechamento, setErroFechamento] = useState('')
  const botaoFechar = useRef(null)
  // Lançamento registrado com sucesso no dia exibido: o botão de fechar fica disponível na hora.
  const [registrouNoDia, setRegistrouNoDia] = useState(false)
  // Cada incremento fecha a confirmação de estorno aberta, sem estornar.
  const [sinalFecharEstorno, setSinalFecharEstorno] = useState(0)
  const [tipoLancamento, setTipoLancamento] = useState('venda')
  const [resumo, setResumo] = useState(null)
  // null quando o último pedido deu certo; 'resumo' quando o resumo falhou;
  // 'dia' quando falhou a recarga do dia atual depois de um 404 do resumo.
  const [falhaResumo, setFalhaResumo] = useState(null)
  const [tentando, setTentando] = useState(false)
  // Numeração dos pedidos: só a resposta do mais recente é aplicada.
  const pedidoAtual = useRef(0)
  const diaExibido = useRef(null)
  // Dia que passou a ser exibido por causa de um 404 do resumo: o pedido do
  // resumo dele não recarrega o dia de novo, para não entrar em laço.
  const diaDeRecarga = useRef(null)
  // Movimentações do dia exibido: nula enquanto a primeira listagem não chegou.
  const [lista, setLista] = useState(null)
  // null quando a última listagem deu certo; 'lista' quando ela falhou; 'dia'
  // quando falhou a recarga do dia atual depois de um 404 da listagem.
  const [falhaLista, setFalhaLista] = useState(null)
  const [tentandoLista, setTentandoLista] = useState(false)
  const pedidoListagem = useRef(0)
  // Recarga do dia atual em andamento, compartilhada entre o painel e a
  // listagem: as duas falhas do mesmo dia fazem uma única leitura.
  const recargaEmCurso = useRef(null)
  // Aviso do último estorno: recusa ou falha.
  const [avisoEstorno, setAvisoEstorno] = useState('')
  // Recargas do dia chamadas de dentro dos pedidos de resumo e de listagem. Elas
  // dependem desses pedidos, então o ciclo é quebrado por referência.
  const recarregarResumoRef = useRef(null)
  const recarregarListagemRef = useRef(null)

  const carregarDia = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setCarregando(true)
    setErro('')
    try {
      const atual = await buscarDiaAtual()
      setDia(atual)
      return atual
    } catch (falha) {
      setErro(falha.message)
      return null
    } finally {
      if (!silencioso) setCarregando(false)
    }
  }, [])

  useEffect(() => {
    carregarDia()
  }, [carregarDia])

  const pedirResumo = useCallback(async (diaId, { permitirRecarga = true } = {}) => {
    const numero = ++pedidoAtual.current
    setTentando(true)
    try {
      const dados = await obterResumo(diaId)
      if (numero !== pedidoAtual.current) return
      setResumo(dados)
      setFalhaResumo(null)
      setTentando(false)
    } catch (falha) {
      if (numero !== pedidoAtual.current) return
      if (falha?.status === 404 && permitirRecarga) {
        // O dia exibido não existe mais: os valores dele são descartados e o
        // dia atual é relido, uma vez por falha.
        setResumo(null)
        await recarregarResumoRef.current()
        return
      }
      setFalhaResumo('resumo')
      setTentando(false)
    }
  }, [])

  const lerDiaAtualUmaVez = useCallback(() => {
    if (!recargaEmCurso.current) {
      recargaEmCurso.current = buscarDiaAtual().finally(() => {
        recargaEmCurso.current = null
      })
    }
    return recargaEmCurso.current
  }, [])

  const recarregarDiaDoResumo = useCallback(async () => {
    const numero = ++pedidoAtual.current
    setTentando(true)
    let atual
    try {
      atual = await lerDiaAtualUmaVez()
    } catch {
      if (numero !== pedidoAtual.current) return
      setFalhaResumo('dia')
      setTentando(false)
      return
    }
    if (numero !== pedidoAtual.current) return
    if (atual.id === diaExibido.current) {
      setDia(atual)
      pedirResumo(atual.id, { permitirRecarga: false })
    } else {
      diaDeRecarga.current = atual.id
      setDia(atual)
    }
  }, [pedirResumo, lerDiaAtualUmaVez])
  recarregarResumoRef.current = recarregarDiaDoResumo

  const pedirListagem = useCallback(async (diaId, { permitirRecarga = true } = {}) => {
    const numero = ++pedidoListagem.current
    setTentandoLista(true)
    try {
      const dados = await listar(diaId)
      if (numero !== pedidoListagem.current) return
      setLista(dados)
      setFalhaLista(null)
      setTentandoLista(false)
    } catch (falha) {
      if (numero !== pedidoListagem.current) return
      if (falha?.status === 404 && permitirRecarga) {
        // O dia exibido não existe mais: as linhas dele são descartadas e o dia
        // atual é relido, uma vez por falha, junto com o painel.
        setLista(null)
        await recarregarListagemRef.current()
        return
      }
      setFalhaLista('lista')
      setTentandoLista(false)
    }
  }, [])

  const recarregarDiaDaListagem = useCallback(async () => {
    const numero = ++pedidoListagem.current
    setTentandoLista(true)
    let atual
    try {
      atual = await lerDiaAtualUmaVez()
    } catch {
      if (numero !== pedidoListagem.current) return
      setFalhaLista('dia')
      setTentandoLista(false)
      return
    }
    if (numero !== pedidoListagem.current) return
    if (atual.id === diaExibido.current) {
      setDia(atual)
      pedirListagem(atual.id, { permitirRecarga: false })
    } else {
      diaDeRecarga.current = atual.id
      setDia(atual)
    }
  }, [pedirListagem, lerDiaAtualUmaVez])
  recarregarListagemRef.current = recarregarDiaDaListagem

  // Cada troca do dia exibido volta ao carregamento, sem valores do dia anterior,
  // e pede o resumo e a listagem do dia novo. A montagem da tela, que acontece sempre que a
  // aba do caixa volta a ser exibida, também passa por aqui.
  const diaId = dia?.id
  useEffect(() => {
    if (diaId === undefined || diaId === null) return
    diaExibido.current = diaId
    const veioDeRecarga = diaDeRecarga.current === diaId
    diaDeRecarga.current = null
    setResumo(null)
    setFalhaResumo(null)
    setLista(null)
    setFalhaLista(null)
    setRegistrouNoDia(false)
    pedirResumo(diaId, { permitirRecarga: !veioDeRecarga })
    pedirListagem(diaId, { permitirRecarga: !veioDeRecarga })
  }, [diaId, pedirResumo, pedirListagem])

  // Relê o dia e, se ele continua o mesmo, pede o resumo e a listagem de novo.
  // Se o dia mudou, a troca do dia exibido já pede os dois do dia novo.
  const atualizarDiaEResumo = async () => {
    const anterior = diaExibido.current
    const atual = await carregarDia({ silencioso: true })
    if (!atual || atual.id === anterior) {
      pedirResumo(anterior)
      pedirListagem(anterior)
    }
  }

  // Recusa de estorno por dia encerrado ou não encontrado: relê o dia atual uma
  // única vez, a mesma leitura compartilhada pelo painel e pela listagem, e
  // passa a exibi-lo. Se o dia não mudou, pede a listagem e o resumo de novo.
  const trocarParaDiaAtual = async () => {
    const anterior = diaExibido.current
    let atual
    try {
      atual = await lerDiaAtualUmaVez()
    } catch {
      setFalhaLista('dia')
      setTentandoLista(false)
      return
    }
    if (atual.id === anterior) {
      setDia(atual)
      pedirListagem(atual.id, { permitirRecarga: false })
      pedirResumo(atual.id, { permitirRecarga: false })
    } else {
      diaDeRecarga.current = atual.id
      setDia(atual)
    }
  }

  const estornarMovimentacao = async (item) => {
    const diaId = diaExibido.current
    setAvisoEstorno('')
    try {
      await estornar(diaId, item.id)
    } catch (falha) {
      const status = falha?.status
      const texto = falha?.message
      const diaDesatualizado =
        (status === 422 &&
          (texto === MENSAGENS_DIA.DIA_ENCERRADO || texto === MENSAGENS_DIA.DIA_JA_ENCERRADO)) ||
        (status === 404 && texto === MENSAGENS_DIA.DIA_NAO_ENCONTRADO)
      if (diaDesatualizado) {
        setAvisoEstorno(texto)
        await trocarParaDiaAtual()
        return { fechar: true }
      }
      if (status === 404) {
        setAvisoEstorno(MENSAGENS_ESTORNO.MOVIMENTACAO_NAO_ENCONTRADA)
        pedirListagem(diaId)
        return { fechar: true }
      }
      if (status === 422) {
        setAvisoEstorno(texto || MENSAGENS_ESTORNO.JA_ESTORNADA)
        pedirListagem(diaId)
        pedirResumo(diaId)
        return { fechar: true }
      }
      setAvisoEstorno(TEXTOS_MOVIMENTACOES.FALHA_ESTORNO)
      return { fechar: false }
    }
    pedirListagem(diaId)
    pedirResumo(diaId)
    return { sucesso: true }
  }

  const aoRegistrar = () => {
    setRegistrouNoDia(true)
    setMensagem('')
    setAvisoEstorno('')
    atualizarDiaEResumo()
  }

  const aoAtualizarDia = async () => {
    setMensagem('')
    await atualizarDiaEResumo()
  }

  const tentarResumoDeNovo = () => {
    if (falhaResumo === 'dia') recarregarDiaDoResumo()
    else pedirResumo(diaExibido.current)
  }

  const tentarListagemDeNovo = () => {
    if (falhaLista === 'dia') recarregarDiaDaListagem()
    else pedirListagem(diaExibido.current)
  }

  const abrirFechamento = () => {
    setErroFechamento('')
    setMensagem('')
    setSinalFecharEstorno((n) => n + 1)
    setFechando(true)
  }

  // Cancelar desmonta a janela, para reabrir com os campos vazios, e devolve o
  // foco ao botão de fechar.
  const cancelarFechamento = () => {
    setFechando(false)
    requestAnimationFrame(() => botaoFechar.current?.focus())
  }

  // Sucesso: o estado do dia encerrado é descartado e o dia em andamento é relido
  // do servidor, como na HU-002. A resposta só vale se a releitura falhar.
  const aoEncerrar = async (resposta) => {
    setFechando(false)
    const atual = await carregarDia({ silencioso: true })
    if (!atual) setDia(resposta.diaEmAndamento)
    setMensagem(TEXTOS_FECHAMENTO.ENCERRADO)
  }

  // Recusa de dia na conferência ou na confirmação: a janela fecha, a mensagem
  // aparece e o dia atual é relido uma vez, pela leitura compartilhada.
  const aoTrocarDia = async (texto) => {
    setFechando(false)
    setErroFechamento(texto)
    await trocarParaDiaAtual()
  }

  const temLancamentos =
    Number(dia?.totalLancamentos ?? 0) > 0 || registrouNoDia || (lista?.itens?.length ?? 0) > 0

  if (carregando && !dia) {
    return <p className="texto-suave">Carregando o dia em andamento...</p>
  }

  if (!dia) {
    return (
      <section className="cartao vazio-pagina">
        <p className="aviso-erro" role="alert">
          {erro || 'Não foi possível carregar o dia em andamento.'}
        </p>
        <button type="button" className="botao botao-contorno" onClick={() => carregarDia()}>
          Tentar de novo
        </button>
      </section>
    )
  }

  return (
    <>
      {erro && (
        <p className="aviso-erro" role="alert">
          {erro}
        </p>
      )}

      {!fechando && erroFechamento && (
        <p className="aviso-atencao" role="alert">
          {erroFechamento}
        </p>
      )}

      <ResumoDia
        dia={dia}
        mensagem={mensagem}
        onFechar={abrirFechamento}
        temLancamentos={temLancamentos}
        botaoFecharRef={botaoFechar}
      >
        <PainelResumo
          resumo={resumo}
          falhou={falhaResumo !== null}
          tentando={tentando}
          onTentarDeNovo={tentarResumoDeNovo}
        />
      </ResumoDia>

      <div className="duas-colunas">
        <section className="cartao lancar">
          <div className="seletor" role="tablist" aria-label="Tipo de lançamento">
            <button
              type="button"
              role="tab"
              id="aba-venda"
              aria-selected={tipoLancamento === 'venda'}
              aria-controls="painel-lancamento"
              className={`seletor-item ${tipoLancamento === 'venda' ? 'ativo venda' : ''}`}
              onClick={() => setTipoLancamento('venda')}
            >
              Nova venda
            </button>
            <button
              type="button"
              role="tab"
              id="aba-saida"
              aria-selected={tipoLancamento === 'saida'}
              aria-controls="painel-lancamento"
              className={`seletor-item ${tipoLancamento === 'saida' ? 'ativo saida' : ''}`}
              onClick={() => setTipoLancamento('saida')}
            >
              Nova saída
            </button>
          </div>
          <div
            id="painel-lancamento"
            role="tabpanel"
            aria-labelledby={tipoLancamento === 'venda' ? 'aba-venda' : 'aba-saida'}
          >
            {tipoLancamento === 'venda' ? (
              <FormVenda
                diaId={dia.id}
                onRegistrar={aoRegistrar}
                onAtualizarDia={aoAtualizarDia}
                desabilitado={dia.estado === 'ENCERRADO'}
              />
            ) : (
              <FormSaida
                diaId={dia.id}
                onRegistrar={aoRegistrar}
                onAtualizarDia={aoAtualizarDia}
                desabilitado={dia.estado === 'ENCERRADO'}
              />
            )}
          </div>
        </section>

        <ListaMovimentos
          key={dia.id}
          lista={lista}
          falhou={falhaLista !== null}
          tentando={tentandoLista}
          onTentarDeNovo={tentarListagemDeNovo}
          onEstornar={estornarMovimentacao}
          avisoEstorno={avisoEstorno}
          sinalFecharConfirmacao={sinalFecharEstorno}
        />
      </div>

      {fechando && (
        <FechamentoCaixa
          diaId={dia.id}
          onCancelar={cancelarFechamento}
          onEncerrado={aoEncerrar}
          onDiaTrocado={aoTrocarDia}
        />
      )}
    </>
  )
}
