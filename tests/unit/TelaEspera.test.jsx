import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TelaEspera from '../../src/components/TelaEspera.jsx'
import { conferirRedacao } from './apoioRedacao.js'

describe('TelaEspera', () => {
  it('mostra a logo decorativa e Carregando como estado', () => {
    const { container } = render(<TelaEspera />)

    const logo = container.querySelector('img')
    expect(logo).toHaveAttribute('src', '/logo.jpeg')
    expect(logo).toHaveAttribute('alt', '')
    expect(screen.getByRole('status')).toHaveTextContent(/^Carregando$/)
    conferirRedacao(container.textContent)
  })
})
