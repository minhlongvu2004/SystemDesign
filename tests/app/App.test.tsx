import { it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import App from '../../src/app/App'

it('renders the nav prompt and a Lessons link', () => {
  render(<App />)
  expect(screen.getByText(/mlv@sysdesign/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'LESSONS' })).toBeInTheDocument()
})
