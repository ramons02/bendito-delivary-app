import { useEffect, useRef, useState } from 'react'
import { TEXTOS_ITENS_VENDIDOS as T } from '../constants/itensVendidos.js'
import { obter } from '../services/itensVendidosService.js'
import TabelaItensVendidos from './TabelaItensVendidos.jsx'

const SEM_RELACAO = { diaId: null, relacao: null, falhou: false }

/**
 * Seção `Itens vendidos hoje` da aba Pedidos, com a relação do dia exibido.
 * Pede a relação ao montar, quando `diaId` muda e quando `recarga` muda; cada
 * leitura leva uma numeração crescente e só a resposta da mais recente vale.
 *
 * No primeiro carregamento do dia, mostra `Carregando os itens vendidos.` sem
 * tabela e sem zeros; numa recarga, a tabela anterior fica na tela até a
 * resposta. Na falha, a tabela some e aparece o aviso, sem mover o foco, com
 * `Tentar de novo`, indisponível enquanto o novo pedido está em andamento.
 * A tabela recebe o total pronto do servidor e não soma nada.
 */
export default function ItensVendidosHoje({ diaId, recarga }) {
  const [resposta, setResposta] = useState(SEM_RELACAO)
  const [tentativa, setTentativa] = useState(0)
  const [tentando, setTentando] = useState(false)
  const ultimaLeitura = useRef(0)

  useEffect(() => {
    if (diaId === undefined || diaId === null) return undefined
    ultimaLeitura.current += 1
    const numero = ultimaLeitura.current
    let ativo = true
    const vigente = () => ativo && ultimaLeitura.current === numero

    obter(diaId)
      .then((relacao) => {
        if (vigente()) setResposta({ diaId, relacao, falhou: false })
      })
      .catch(() => {
        if (vigente()) setResposta({ diaId, relacao: null, falhou: true })
      })
      .finally(() => {
        if (vigente()) setTentando(false)
      })

    // Ao sair da aba, a resposta em andamento deixa de valer.
    return () => {
      ativo = false
    }
  }, [diaId, recarga, tentativa])

  const tentarDeNovo = () => {
    setTentando(true)
    setTentativa((valor) => valor + 1)
  }

  // A relação guardada só vale para o dia exibido; outro dia começa carregando.
  const atual = resposta.diaId === diaId ? resposta : SEM_RELACAO

  return (
    <section className="cartao itens-vendidos-hoje" aria-labelledby="titulo-itens-vendidos-hoje">
      <h2 className="titulo-secao" id="titulo-itens-vendidos-hoje">
        {T.TITULO_HOJE}
      </h2>

      {atual.falhou && (
        <div className="painel-falha">
          <p className="aviso-erro" role="alert">
            {T.FALHA}
          </p>
          <button
            type="button"
            className="botao botao-contorno botao-mini"
            onClick={tentarDeNovo}
            disabled={tentando}
          >
            {T.TENTAR_DE_NOVO}
          </button>
        </div>
      )}

      {!atual.falhou && !atual.relacao && (
        <p className="texto-suave" role="status">
          {T.CARREGANDO}
        </p>
      )}

      {!atual.falhou && atual.relacao && (
        <TabelaItensVendidos itens={atual.relacao.itens} total={atual.relacao.total} />
      )}
    </section>
  )
}
