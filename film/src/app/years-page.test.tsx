import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axios from 'axios'
import YearsPage from './years/page'
import { API_ENDPOINTS } from '@/lib/api'
import { YearStats } from '@/types'

// A factory avoids loading axios's ESM browser build, which Jest cannot parse.
jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}))
const mockUseUser = jest.fn()
jest.mock('@clerk/nextjs', () => ({
  useUser: () => mockUseUser(),
  SignInButton: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
jest.mock('@/components/Years/YearDetails', () => ({
  __esModule: true,
  default: ({ yearStats, onFilmUpdated }: { yearStats: YearStats; onFilmUpdated?: () => void }) => (
    <div>
      <p>
        {yearStats.year} score {yearStats.yearScore}
      </p>
      <button onClick={onFilmUpdated}>Edit a film</button>
    </div>
  ),
}))

const mockAxiosGet = axios.get as jest.Mock

const year = (yearNumber: number, yearScore: number, extra: Partial<YearStats> = {}) => ({
  _id: `year${yearNumber}`,
  year: yearNumber,
  yearScore,
  ...extra,
})

const tableRow = (yearNumber: number) =>
  screen.getByRole('button', { name: String(yearNumber) }).closest('tr') as HTMLElement

const tableYears = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getByRole('button').textContent)

const deferred = () => {
  let resolve!: (value: unknown) => void
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const setReducedMotion = (matches: boolean) => {
  window.matchMedia = jest.fn().mockReturnValue({ matches })
}

let reportIntersection: (states: boolean[]) => void
let observedTarget: Element | undefined

class FakeIntersectionObserver {
  constructor(callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
    reportIntersection = (states) => callback(states.map((isIntersecting) => ({ isIntersecting })))
  }
  observe(target: Element) {
    observedTarget = target
  }
  disconnect() {}
}

// Several states are delivered as one callback, oldest first
const reportHeadingInView = (...states: boolean[]) => act(() => reportIntersection(states))

describe('YearsPage', () => {
  const scrollIntoView = jest.fn()
  const scrollTo = jest.fn()

  beforeAll(() => {
    Element.prototype.scrollIntoView = scrollIntoView
    window.scrollTo = scrollTo
    window.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver
  })

  beforeEach(() => {
    jest.clearAllMocks()
    observedTarget = undefined
    mockAxiosGet.mockReset()
    mockUseUser.mockReturnValue({ isLoaded: true, isSignedIn: true })
    setReducedMotion(false)
  })

  it('should ask visitors to sign in without loading anything', () => {
    mockUseUser.mockReturnValue({ isLoaded: true, isSignedIn: false })

    render(<YearsPage />)

    expect(screen.getByRole('heading', { name: 'Sign In Required' })).toBeInTheDocument()
    expect(mockAxiosGet).not.toHaveBeenCalled()
  })

  it("should refresh the open year's stats after a film is edited, without scrolling again", async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6), year(1986, 7)] } })
    render(<YearsPage />)
    await user.click(await screen.findByRole('button', { name: '1979' }))
    expect(screen.getByText('1979 score 6')).toBeInTheDocument()
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 8), year(1986, 7)] } })

    await user.click(screen.getByRole('button', { name: 'Edit a film' }))

    expect(await screen.findByText('1979 score 8')).toBeInTheDocument()
    expect(mockAxiosGet).toHaveBeenLastCalledWith(API_ENDPOINTS.years)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
  })

  it('should keep the latest stats when an earlier refresh lands late', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })
    render(<YearsPage />)
    await user.click(await screen.findByRole('button', { name: '1979' }))
    const first = deferred()
    const second = deferred()
    mockAxiosGet.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)

    await user.click(screen.getByRole('button', { name: 'Edit a film' }))
    await user.click(screen.getByRole('button', { name: 'Edit a film' }))
    await act(async () => second.resolve({ data: { data: [year(1979, 9)] } }))
    await act(async () => first.resolve({ data: { data: [year(1979, 8)] } }))

    expect(screen.getByText('1979 score 9')).toBeInTheDocument()
  })

  it('should sort by year, newest first, by default', async () => {
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 9), year(1986, 7), year(1982, 5)] } })

    render(<YearsPage />)

    await screen.findByRole('table')
    expect(tableYears()).toEqual(['1986', '1982', '1979'])
    expect(screen.getByRole('button', { name: 'Year' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('should sort high to low, with the earlier year first in a tie', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({
      data: { data: [year(1986, 7), year(1979, 5), year(1990, 9), year(1982, 7)] },
    })
    render(<YearsPage />)
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'High to low' }))

    expect(tableYears()).toEqual(['1990', '1982', '1986', '1979'])
    expect(screen.getByRole('button', { name: 'High to low' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('should sort low to high, with the earlier year first in a tie', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({
      data: { data: [year(1986, 7), year(1979, 9), year(1990, 5), year(1982, 7)] },
    })
    render(<YearsPage />)
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Low to high' }))

    expect(tableYears()).toEqual(['1990', '1982', '1986', '1979'])
  })

  it('should put a year with no average rating last in both value sorts', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({
      data: {
        data: [
          year(1979, 6, { averageRating: 7.5 }),
          year(1982, 4),
          year(1986, 5, { averageRating: 6.25 }),
        ],
      },
    })
    render(<YearsPage />)
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'Avg Rating' }))

    await user.click(screen.getByRole('button', { name: 'High to low' }))
    expect(tableYears()).toEqual(['1979', '1986', '1982'])

    await user.click(screen.getByRole('button', { name: 'Low to high' }))
    expect(tableYears()).toEqual(['1986', '1979', '1982'])
  })

  it('should keep the sort when the metric changes, and sort by the new metric', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({
      data: {
        data: [
          year(1979, 9, { totalFilms: 3 }),
          year(1982, 7, { totalFilms: 12 }),
          year(1986, 5, { totalFilms: 8 }),
        ],
      },
    })
    render(<YearsPage />)
    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: 'High to low' }))
    expect(tableYears()).toEqual(['1979', '1982', '1986'])

    await user.click(screen.getByRole('button', { name: 'Total Films' }))

    expect(tableYears()).toEqual(['1982', '1986', '1979'])
    expect(screen.getByRole('button', { name: 'Total Films' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Year Score' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'High to low' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('should name the table after the metric and label its columns', async () => {
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })

    render(<YearsPage />)

    const table = await screen.findByRole('table', { name: 'Year Score by year' })
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Year',
      'Year Score',
    ])
  })

  it("should show each value in the metric's format", async () => {
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })

    render(<YearsPage />)

    await screen.findByRole('table')
    expect(within(tableRow(1979)).getByText('6.0')).toBeInTheDocument()
  })

  it('should show a dash for a year with no average rating', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({
      data: { data: [year(1979, 6, { averageRating: 7.5 }), year(1982, 4)] },
    })
    render(<YearsPage />)
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Avg Rating' }))

    expect(within(tableRow(1979)).getByText('7.50')).toBeInTheDocument()
    expect(within(tableRow(1982)).getByText('-')).toBeInTheDocument()
  })

  it('should open a year from its table row and mark the row as selected', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6), year(1986, 7)] } })
    render(<YearsPage />)
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: '1986' }))

    expect(screen.getByText('1986 score 7')).toBeInTheDocument()
    expect(tableRow(1986)).toHaveAttribute('aria-current', 'true')
    expect(tableRow(1979)).not.toHaveAttribute('aria-current')
  })

  it('should scroll to the year without animation when the user prefers reduced motion', async () => {
    const user = userEvent.setup()
    setReducedMotion(true)
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })
    render(<YearsPage />)

    await user.click(await screen.findByRole('button', { name: '1979' }))

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant', block: 'start' })
  })

  it('should open a year from a tap outside its year button', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6), year(1986, 7)] } })
    render(<YearsPage />)
    await screen.findByRole('table')

    await user.click(within(tableRow(1979)).getByText('6.0'))

    expect(screen.getByText('1979 score 6')).toBeInTheDocument()
  })

  it('should treat a value of 0 as a value, not as a missing one', async () => {
    const user = userEvent.setup()
    mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1982, 4), year(1979, 0)] } })
    render(<YearsPage />)
    await screen.findByRole('table')

    await user.click(screen.getByRole('button', { name: 'Low to high' }))

    expect(tableYears()).toEqual(['1979', '1982'])
    expect(within(tableRow(1979)).getByText('0.0')).toBeInTheDocument()
  })

  describe('back to top button', () => {
    it('should not show the button while the heading is in view', async () => {
      mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })
      render(<YearsPage />)
      await screen.findByRole('table')
      expect(screen.queryByRole('button', { name: 'Back to top' })).not.toBeInTheDocument()

      reportHeadingInView(true)

      expect(screen.queryByRole('button', { name: 'Back to top' })).not.toBeInTheDocument()
    })

    it('should watch the Year Analysis heading', async () => {
      mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })

      render(<YearsPage />)

      await screen.findByRole('table')
      expect(observedTarget).toBe(screen.getByRole('heading', { name: 'Year Analysis' }))
    })

    it('should not show the button when the latest report has the heading back in view', async () => {
      mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })
      render(<YearsPage />)
      await screen.findByRole('table')

      reportHeadingInView(false, true)

      expect(screen.queryByRole('button', { name: 'Back to top' })).not.toBeInTheDocument()
    })

    it('should show the button after the heading leaves the view', async () => {
      mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })
      render(<YearsPage />)
      await screen.findByRole('table')

      reportHeadingInView(false)

      expect(screen.getByRole('button', { name: 'Back to top' })).toBeInTheDocument()
    })

    it('should hide the button again when the heading comes back into view', async () => {
      mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })
      render(<YearsPage />)
      await screen.findByRole('table')
      reportHeadingInView(false)
      expect(screen.getByRole('button', { name: 'Back to top' })).toBeInTheDocument()

      reportHeadingInView(true)

      expect(screen.queryByRole('button', { name: 'Back to top' })).not.toBeInTheDocument()
    })

    it('should scroll to the top and focus the heading, and keep the year open', async () => {
      const user = userEvent.setup()
      mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6), year(1986, 7)] } })
      render(<YearsPage />)
      await user.click(await screen.findByRole('button', { name: '1986' }))
      reportHeadingInView(false)
      const heading = screen.getByRole('heading', { name: 'Year Analysis' })
      const focus = jest.spyOn(heading, 'focus')

      await user.click(screen.getByRole('button', { name: 'Back to top' }))

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
      expect(focus).toHaveBeenCalledWith({ preventScroll: true })
      expect(heading).toHaveFocus()
      expect(screen.getByText('1986 score 7')).toBeInTheDocument()
      expect(tableRow(1986)).toHaveAttribute('aria-current', 'true')
    })

    it('should scroll to the top without animation when the user prefers reduced motion', async () => {
      const user = userEvent.setup()
      setReducedMotion(true)
      mockAxiosGet.mockResolvedValueOnce({ data: { data: [year(1979, 6)] } })
      render(<YearsPage />)
      await screen.findByRole('table')
      reportHeadingInView(false)

      await user.click(screen.getByRole('button', { name: 'Back to top' }))

      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
    })
  })
})
