import { useEffect, useRef, useState } from 'react'
import BotaoExportarCsv from '../components/BotaoExportarCsv.jsx'
import DetalheFechamento from '../components/DetalheFechamento.jsx'
import FiltroPeriodo from '../components/FiltroPeriodo.jsx'
import TabelaHistorico from '../components/TabelaHistorico.jsx'
import TotaisPeriodo from '../components/TotaisPeriodo.jsx'
import { MODOS_IMPRESSAO, TEXTOS_EXPORTACAO } from '../constants/exportacao.js'
import { TEXTOS_HISTORICO } from '../constants/historico.js'
import { listarEncerrados } from '../services/diaService.js'
import { baixarCsvLista } from '../services/exportacaoService.js'
import { imprimir } from '../utils/impressao.js'

const FILTRO_VAZIO = { dataInicial: '', dataFinal: '' }

/**
 * Histórico de dias encerrados, somente leitura. A lista e os totais vêm
 * prontos do servidor, do mesmo instante, e a tela só os formata. Cada pedido
 * recebe um número crescente e só a resposta do mais recente é aplicada.
 * Enquanto o pedido está em andamento, a tela mostra o carregamento no lugar
 * dos totais e da lista, sem zeros nem valores de outro período. Na falha,
 * avisa sem mover o foco e oferece repetir o último pedido, com o mesmo
 * filtro. O filtro vive só nesta página: ao trocar de aba ele é descartado e,
 * ao voltar, a lista é pedida de novo sem filtro. Os atalhos usam o `hoje`
 * da resposta mais recente, nunca o relógio do dispositivo.
 *
 * `Ver detalhes` abre o detalhe do dia por cima da página, que continua
 * montada: o filtro, os totais, a lista e a rolagem ficam como estavam, sem
 * novo pedido do histórico. Ao fechar, o foco volta ao botão de origem.
 *
 * `Exportar CSV` baixa a lista do período do filtro exibido, montada pelo
 * servidor. Fica indisponível quando o período não tem dias encerrados, e
 * também enquanto a lista carrega ou depois de uma falha, quando a tela ainda
 * não sabe se há dias. `Imprimir` abre a impressão no modo da lista, com a
 * mesma regra de indisponibilidade.
 */
export default function HistoricoPage() {
  const [filtro, setFiltro] = useState(FILTRO_VAZIO)
  const [tentativa, setTentativa] = useState(0)
  const [dados, setDados] = useState(null)
  const [carregando, setCarregando] = useState(true)
  const [falhou, setFalhou] = useState(false)
  const [hoje, setHoje] = useState('')
  const ultimoPedido = useRef(0)
  const [diaAberto, setDiaAberto] = useState(null)
  const origemDoDetalhe = useRef(null)
  const devolverFoco = useRef(false)

  useEffect(() => {
    if (diaAberto !== null || !devolverFoco.current) return
    devolverFoco.current = false
    origemDoDetalhe.current?.focus({ preventScroll: true })
  }, [diaAberto])

  const abrirDetalhe = (dia, botao) => {
    origemDoDetalhe.current = botao
    setDiaAberto(dia.id)
  }

  const fecharDetalhe = () => {
    devolverFoco.current = true
    setDiaAberto(null)
  }

  useEffect(() => {
    const numero = ultimoPedido.current + 1
    ultimoPedido.current = numero
    let ativo = true
    const vigente = () => ativo && ultimoPedido.current === numero

    setCarregando(true)
    setDados(null)
    listarEncerrados(filtro)
      .then((resposta) => {
        if (!vigente()) return
        setDados(resposta)
        setFalhou(false)
        if (resposta?.hoje) setHoje(resposta.hoje)
      })
      .catch(() => {
        if (!vigente()) return
        setFalhou(true)
      })
      .finally(() => {
        if (vigente()) setCarregando(false)
      })

    // Ao desmontar ou trocar de pedido, a resposta deste deixa de valer.
    return () => {
      ativo = false
    }
  }, [filtro, tentativa])

  const temData = Boolean(filtro.dataInicial || filtro.dataFinal)
  const itens = dados?.itens ?? []
  const semDias = carregando || falhou || !dados || itens.length === 0
  const mensagemVazia = dados?.historicoVazio
    ? TEXTOS_HISTORICO.HISTORICO_VAZIO
    : TEXTOS_HISTORICO.PERIODO_SEM_DIAS

  return (
    <section className="historico" aria-label={TEXTOS_HISTORICO.REGIAO}>
      <FiltroPeriodo
        dataInicial={filtro.dataInicial}
        dataFinal={filtro.dataFinal}
        hoje={hoje}
        onMudar={setFiltro}
      >
        <div className="acoes">
          <BotaoExportarCsv indisponivel={semDias} aoExportar={() => baixarCsvLista(filtro)} />
          <button
            type="button"
            className="botao botao-contorno"
            disabled={semDias}
            onClick={() => imprimir(MODOS_IMPRESSAO.LISTA)}
          >
            {TEXTOS_EXPORTACAO.IMPRIMIR}
          </button>
        </div>
      </FiltroPeriodo>

      {falhou && (
        <div className="historico-falha">
          <p className="aviso-erro" role="alert">
            {TEXTOS_HISTORICO.FALHA}
          </p>
          <button
            type="button"
            className="botao botao-contorno"
            disabled={carregando}
            onClick={() => setTentativa((valor) => valor + 1)}
          >
            {TEXTOS_HISTORICO.TENTAR_DE_NOVO}
          </button>
        </div>
      )}

      {carregando && (
        <p className="texto-suave" role="status">
          {TEXTOS_HISTORICO.CARREGANDO}
        </p>
      )}

      {!carregando && !falhou && dados && (
        <>
          <TotaisPeriodo
            titulo={temData ? TEXTOS_HISTORICO.TOTAIS_PERIODO : TEXTOS_HISTORICO.TOTAIS_TUDO}
            totais={dados.totais}
          />
          <TabelaHistorico
            itens={itens}
            mensagemVazia={mensagemVazia}
            onVerDetalhes={abrirDetalhe}
          />
        </>
      )}

      {diaAberto !== null && (
        <DetalheFechamento key={diaAberto} diaId={diaAberto} onFechar={fecharDetalhe} />
      )}
    </section>
  )
}
