import { createContext, useContext } from 'react'
import { MARCA_PADRAO } from '../constants/marca.js'

/**
 * Identidade da marca em uso, fornecida pela `App`, e a função que a troca
 * depois de salvar ou restaurar na configuração. Fora da `App`, vale o padrão.
 */
export const MarcaContexto = createContext({ marca: MARCA_PADRAO, aoMudarMarca: () => {} })

/** `{ marca, aoMudarMarca }` do contexto. */
export function useMarca() {
  return useContext(MarcaContexto)
}
