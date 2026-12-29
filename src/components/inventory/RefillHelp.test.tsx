// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import userEvent from '@testing-library/user-event'
import { renderWithProviders, screen, cleanup } from '@/lib/testUtils/renderWithProviders'
import { useStore, type Product } from '@/lib/store'

/**
 * The page someone opens after a pharmacy says no. Two things matter most: it
 * must quote their real numbers or none at all, and the emergency line must be
 * there for insulin whatever else is on screen.
 */
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
}))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
  }),
}))
vi.mock('@/lib/useInventory', () => ({
  useInventory: () => ({ isLoading: false, error: null, data: undefined }),
}))

import { RefillHelp } from './RefillHelp'

const DAY = 86400000
const isoDaysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString()

const insulin = (p: Partial<Product> = {}): Product => ({
  id: 's1', brand: 'Novo Nordisk', name: 'NovoLog', category: 'insulin',
  quantity: 1, remainingDays: 4, usageRatePerDay: 0.05, lastScanned: isoDaysAgo(0),
  refillIntervalDays: 50, lastFilledDate: isoDaysAgo(20), ...p,
})

beforeEach(() => {
  window.localStorage.clear()
  useStore.setState({ inventory: [insulin()] })
})

describe('RefillHelp', () => {
  it('quotes the real days left in the words to say to the doctor', () => {
    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(screen.getByText(/I have 4 days of NovoLog left/)).toBeInTheDocument()
  })

  it('states the shortfall when the supply runs out before the refill date', () => {
    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(screen.getByText(/before your refill date/i)).toBeInTheDocument()
  })

  it('invents no number when usage was never set', () => {
    useStore.setState({ inventory: [insulin({ usageRatePerDay: 0, remainingDays: 30 })] })
    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(screen.queryByText(/30 days/)).not.toBeInTheDocument()
    expect(screen.getByText(/how many days you have left/i)).toBeInTheDocument()
  })

  it('works with no supply, and with one that no longer exists', () => {
    for (const id of [undefined, 'gone']) {
      renderWithProviders(<RefillHelp supplyId={id} />)
      expect(screen.getByText(/exact rejection reason/i)).toBeInTheDocument()
      expect(screen.getByText(/call 911/i)).toBeInTheDocument()
      cleanup()
    }
  })

  it('shows the 911 line for insulin but not for a sensor', () => {
    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(screen.getByText(/call 911/i)).toBeInTheDocument()
    cleanup()
    useStore.setState({ inventory: [insulin({ category: 'cgm_sensor', name: 'Dexcom G7' })] })
    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(screen.queryByText(/call 911/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Walmart/)).not.toBeInTheDocument()
  })

  it('makes the maker numbers tappable to call', () => {
    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(screen.getByRole('link', { name: /Novo Nordisk.*844-668-6463/ })).toHaveAttribute('href', 'tel:+18446686463')
  })

  it('remembers checked steps per supply, and can start over', async () => {
    const user = userEvent.setup()
    const box = () => screen.getByRole('checkbox', { name: /exact rejection reason/i })

    renderWithProviders(<RefillHelp supplyId="s1" />)
    await user.click(box())
    cleanup()

    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(box()).toBeChecked()
    cleanup()

    renderWithProviders(<RefillHelp supplyId="s2" />)
    expect(box()).not.toBeChecked()
    cleanup()

    renderWithProviders(<RefillHelp supplyId="s1" />)
    await user.click(screen.getByRole('button', { name: /start over/i }))
    expect(box()).not.toBeChecked()
    cleanup()
    renderWithProviders(<RefillHelp supplyId="s1" />)
    expect(box()).not.toBeChecked()
  })
})
