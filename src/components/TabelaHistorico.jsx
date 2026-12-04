import { useId } from 'react'
import { COLUNAS_HISTORICO, TEXTOS_HISTORICO } from '../constants/historico.js'
import { formatarData, formatarHora, formatarMoedaTexto } from '../utils/formato.js'
import EtiquetaDiferenca from './EtiquetaDiferenca.jsx'

/** Hora do encerramento, `hh:mm`, tirada dos caracteres do momento com fuso. */
function horaDoFechamento(encerradoEm) {
  const [, resto = ''] = String(encerradoEm ?? '').split('T')
  return resto.slice(0, 5)
}

/**
 * Lista dos dias encerrados, um por linha, somente leitura. Datas e horas são
 * montadas por troca de texto, sem converter pelo fuso do dispositivo. A tabela
 * rola dentro do próprio contêiner, sem rolagem horizontal da página. Cada
 * linha tem `Ver detalhes`, que chama `onVerDetalhes` com o dia e o próprio
 * botão, para o foco voltar a ele quando o detalhe fechar.
 */
export default function TabelaHistorico({ itens, mensagemVazia, onVerDetalhes }) {
  const idTitulo = useId()

  return (
    <section className="cartao" aria-labelledby={idTitulo}>
      <h2 className="titulo-secao" id={idTitulo}>
        {TEXTOS_HISTORICO.DIAS_ENCERRADOS}
      </h2>
      {itens.length === 0 ? (
        <p className="vazio-bloco">{mensagemVazia}</p>
      ) : (
        <div className="tabela-rolagem">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">{COLUNAS_HISTORICO.DATA}</th>
                <th scope="col">{COLUNAS_HISTORICO.INICIO}</th>
                <th scope="col">{COLUNAS_HISTORICO.FECHAMENTO}</th>
                <th scope="col" className="num">
                  {COLUNAS_HISTORICO.LANCAMENTOS}
                </th>
                <th scope="col" className="num">
                  {COLUNAS_HISTORICO.ENTRADAS}
                </th>
                <th scope="col" className="num">
                  {COLUNAS_HISTORICO.DESPESAS}
                </th>
                <th scope="col" className="num">
                  {COLUNAS_HISTORICO.RESULTADO}
                </th>
                <th scope="col">{COLUNAS_HISTORICO.DIFERENCA}</th>
                <td className="acao nao-imprimir" />
              </tr>
            </thead>
            <tbody>
              {itens.map((dia) => (
                <tr key={dia.id}>
                  <td>{formatarData(dia.dataInicio)}</td>
                  <td>{formatarHora(dia.horaInicio)}</td>
                  <td>{horaDoFechamento(dia.encerradoEm)}</td>
                  <td className="num">{Number(dia.totalLancamentos ?? 0)}</td>
                  <td className="num">{formatarMoedaTexto(dia.totalEntradas)}</td>
                  <td className="num">{formatarMoedaTexto(dia.totalDespesas)}</td>
                  <td className="num">{formatarMoedaTexto(dia.resultado)}</td>
                  <td>
                    <EtiquetaDiferenca diferenca={dia.diferenca} situacao={dia.situacao} />
                  </td>
                  <td className="acao nao-imprimir">
                    <button
                      type="button"
                      className="botao botao-mini botao-contorno"
                      onClick={(evento) => onVerDetalhes?.(dia, evento.currentTarget)}
                    >
                      {TEXTOS_HISTORICO.VER_DETALHES}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
