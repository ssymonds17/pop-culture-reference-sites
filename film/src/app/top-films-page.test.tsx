import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axios from 'axios'
import TopFilmsPage from './top-films/page'
import { RankedFilm } from '@/lib/topFilms'

// A factory avoids loading axios's ESM browser build, which Jest cannot parse.
jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), create: jest.fn(), isAxiosError: jest.fn() },
}))
jest.mock('@clerk/nextjs', () => ({
  useUser: () => ({ isLoaded: true, isSignedIn: true }),
  useAuth: () => ({ getToken: jest.fn() }),
  SignInButton: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

const mockAxiosGet = axios.get as jest.Mock

const film = (title: string, rating: number, rank: number): RankedFilm => ({
  _id: title.toLowerCase().replace(/\W+/g, '-'),
  title,
  year: 1990 + rank,
  directors: [],
  watched: true,
  genres: [],
  tmdbId: String(rank),
  rating,
  rank,
})

const topFilms = [
  film('Heat', 10, 1),
  film('Alien', 10, 2),
  film('Ran', 9, 3),
  film('Brazil', 8, 4),
  film('Fargo', 8, 5),
  film('Seven', 8, 6),
]

const renderPage = async () => {
  mockAxiosGet.mockResolvedValueOnce({ data: { films: topFilms } })
  render(<TopFilmsPage />)
  await screen.findByRole('heading', { name: 'Heat' })
}

const tierHeader = (rating: number) =>
  screen.getByRole('button', { name: new RegExp(`^Rating ${rating} tier`) })

describe('TopFilmsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('tier headers', () => {
    it('should show each tier expanded, with its film count in the name', async () => {
      await renderPage()

      expect(screen.getByRole('button', { name: 'Rating 10 tier, 2 films' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('button', { name: 'Rating 9 tier, 1 film' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('button', { name: 'Rating 8 tier, 3 films' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.queryByText(/· \d+ films?/)).not.toBeInTheDocument()
    })

    it('should collapse a tier on a click and show its film count', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(tierHeader(8))

      expect(tierHeader(8)).toHaveAttribute('aria-expanded', 'false')
      expect(screen.getByText('· 3 films')).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Brazil' })).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Seven' })).not.toBeInTheDocument()
    })

    it('should use the singular for a collapsed tier with one film', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(tierHeader(9))

      expect(screen.getByText('· 1 film')).toBeInTheDocument()
    })

    it('should expand a collapsed tier on a second click', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(tierHeader(8))
      await user.click(tierHeader(8))

      expect(tierHeader(8)).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('heading', { name: 'Brazil' })).toBeInTheDocument()
      expect(screen.queryByText('· 3 films')).not.toBeInTheDocument()
    })

    it('should not change the other tiers when one tier collapses', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(tierHeader(10))

      expect(tierHeader(9)).toHaveAttribute('aria-expanded', 'true')
      expect(tierHeader(8)).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('heading', { name: 'Ran' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Fargo' })).toBeInTheDocument()
    })

    it('should point the header at the list of its tier', async () => {
      await renderPage()

      const list = document.getElementById(tierHeader(8).getAttribute('aria-controls') ?? '')

      expect(list).toContainElement(screen.getByRole('heading', { name: 'Seven' }))
    })
  })
})
