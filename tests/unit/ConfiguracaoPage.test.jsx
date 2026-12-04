import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ConfiguracaoPage from '../../src/pages/ConfiguracaoPage.jsx'
import { listar } from '../../src/services/contaService.js'

vi.mock('../../src/services/contaService.js', () => ({
  listar: vi.fn(),
  criar: vi.fn(),
  redefinirSenha: vi.fn(),
  desativar: vi.fn(),
  reativar: vi.fn(),
  trocarSenha: vi.fn(),
  trocarUsuario: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
  listar.mockResolvedValue([])
})

describe('ConfiguracaoPage', () => {
  it('mostra o título Configuração de nível 2, com o foco ao abrir', async () => {
    render(<ConfiguracaoPage usuario="admin" aoTrocarUsuario={vi.fn()} />)
    const titulo = screen.getByRole('heading', { level: 2, name: 'Configuração' })
    expect(titulo).toHaveFocus()
    await screen.findByRole('table')
  })

  it('mostra as seções Minha conta, Contas e Identidade da marca, nessa ordem, rotuladas pelo título de nível 3', async () => {
    render(<ConfiguracaoPage usuario="admin" aoTrocarUsuario={vi.fn()} />)
    await screen.findByRole('table')
    const secoes = screen.getAllByRole('region')
    expect(secoes.map((s) => s.getAttribute('aria-labelledby'))).toEqual([
      'config-minha-conta',
      'config-contas',
      'config-identidade',
    ])
    expect(screen.getByRole('region', { name: 'Minha conta' })).toBe(secoes[0])
    expect(screen.getByRole('region', { name: 'Contas' })).toBe(secoes[1])
    expect(screen.getByRole('region', { name: 'Identidade da marca' })).toBe(secoes[2])
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Minha conta',
      'Contas',
      'Identidade da marca',
    ])
    expect(screen.getByText('Usuário atual: admin')).toBeInTheDocument()
    expect(listar).toHaveBeenCalledTimes(1)
  })
})
