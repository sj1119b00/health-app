import { expect, it } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TabBar } from './TabBar'
it('keeps the routines tab active while managing AI routines', () => {
 cleanup(); render(<MemoryRouter initialEntries={['/ai-routines']}><TabBar /></MemoryRouter>)
 const routines = screen.getAllByRole('link').find(e => e.getAttribute('href') === '/routines')!
 const home = screen.getAllByRole('link').find(e => e.getAttribute('href') === '/')!
 expect(routines).toHaveAttribute('aria-current', 'page')
 expect(home).not.toHaveAttribute('aria-current')
 cleanup()
})
