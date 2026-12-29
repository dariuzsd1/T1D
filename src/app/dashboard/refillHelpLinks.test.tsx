// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { renderWithProviders, screen } from '@/lib/testUtils/renderWithProviders'
import { useStore, type Product } from '@/lib/store'

/**
 * The two ways into /dashboard/refill-help. A help page nobody can reach is the
 * failure these guard against, and so is a link that shows up when nothing is wrong.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: () => ({ select: () => Promise.resolve({ data: [], error: null }) }),
  }),
}))
vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn(), logActivity: vi.fn() }))
vi.mock('@/lib/useInventory', () => ({
  useInventory: () => ({ isLoading: false, error: null, data: undefined }),
}))

import CalendarPage from './calendar/page'
import ReorderPage from './reorder/page'

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString()
const supply = (p: Partial<Product>): Product => ({
  id: 's1', brand: '', name: 'NovoLog', category: 'insulin', quantity: 1,
  remainingDays: 4, usageRatePerDay: 0.05, lastScanned: iso(0),
  refillIntervalDays: 50, lastFilledDate: iso(20), ...p,
})

describe('ways into the refill help page', () => {
  it('the calendar links from a supply that runs out before its refill date', () => {
    useStore.setState({ inventory: [supply({})] })
    renderWithProviders(<CalendarPage />)
    expect(screen.getByRole('link', { name: /what to do/i }))
      .toHaveAttribute('href', '/dashboard/refill-help?supply=s1')
  })

  it('names the supply in each link, so two of them can be told apart by ear', () => {
    useStore.setState({ inventory: [supply({}), supply({ id: 's2', name: 'Dexcom G7' })] })
    renderWithProviders(<CalendarPage />)
    expect(screen.getByRole('link', { name: /what to do about it: Dexcom G7/i }))
      .toHaveAttribute('href', '/dashboard/refill-help?supply=s2')
  })

  it('the calendar stays quiet when the refill comes in time', () => {
    useStore.setState({ inventory: [supply({ remainingDays: 45 })] })
    renderWithProviders(<CalendarPage />)
    expect(screen.queryByRole('link', { name: /what to do/i })).not.toBeInTheDocument()
  })

  it('the refills page always offers it, since a rejection can hit any supply', () => {
    useStore.setState({ inventory: [] })
    renderWithProviders(<ReorderPage />)
    expect(screen.getByRole('link', { name: /refill rejected/i }))
      .toHaveAttribute('href', '/dashboard/refill-help')
  })
})
