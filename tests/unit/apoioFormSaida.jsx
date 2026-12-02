import { screen } from '@testing-library/react'

export async function preencherSaida(
  user,
  { valor = '60,00', categoria = 'Pagamento de Motoboy', origem = 'Conta/PIX', descricao } = {}
) {
  if (valor) await user.type(screen.getByLabelText('Valor da saída'), valor)
  if (categoria) await user.click(screen.getByRole('radio', { name: categoria, exact: true }))
  if (origem) await user.click(screen.getByRole('radio', { name: origem, exact: true }))
  if (descricao) await user.type(screen.getByLabelText('Descrição (opcional)'), descricao)
}

export function confirmar(user) {
  return user.click(screen.getByRole('button', { name: 'Registrar saída' }))
}
