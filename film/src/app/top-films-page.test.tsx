import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axios from 'axios'
import TopFilmsPage from './top-films/page'
import { API_ENDPOINTS } from '@/lib/api'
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
const mockAxiosCreate = axios.create as jest.Mock
const mockPut = jest.fn()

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
  { ...film('Fargo', 8, 5), posterPath: '/fargo.jpg' },
  film('Seven', 8, 6),
]

const renderPage = async () => {
  mockAxiosGet.mockResolvedValueOnce({ data: { films: topFilms } })
  render(<TopFilmsPage />)
  await screen.findByRole('heading', { name: 'Heat' })
}

const tierHeader = (rating: number) =>
  screen.getByRole('button', { name: new RegExp(`^Rating ${rating} tier`) })

const badge = (title: string) =>
  screen.getByRole('button', { name: new RegExp(`^Change rank for ${title},`) })

const target = (name: string) => screen.getByRole('button', { name })

const targetNames = () =>
  screen.queryAllByRole('button', { name: /^Move .* to rank \d+$/ }).map((button) => button.textContent)

const filmOrder = () => screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)

const moveBar = () => screen.queryByRole('group', { name: 'Moving film' })

const savedIds = (call = 0) => mockPut.mock.calls[call][1].filmIds

const row = (title: string) => screen.getByRole('heading', { level: 3, name: title }).closest('li') as HTMLElement

// jsdom has no layout. Each list item is 100 px tall and a 40 px badge is 16 px below its row's top.
// The move bar pushes the list and the bottom of the sticky bar down by its height.
let idleBarBottom = 60
let moveBarHeight = 50
let scrollTop = 0
const fakeBarBottom = () => idleBarBottom + (moveBar() ? moveBarHeight : 0)
const fakeTop = (element: Element) => {
  const item = element.closest('li')
  const index = item ? Array.from(document.querySelectorAll('li')).indexOf(item) : 0
  const badgeOffset = element.hasAttribute('aria-pressed') ? 16 : 0
  return index * 100 + badgeOffset + (moveBar() ? moveBarHeight : 0) - scrollTop
}

describe('TopFilmsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAxiosCreate.mockReturnValue({ put: mockPut })
    mockPut.mockResolvedValue({ data: {} })
  })

  describe('tier headers', () => {
    it('should show each tier expanded, with its film count in the name', async () => {
      await renderPage()

      expect(screen.getByRole('button', { name: 'Rating 10 tier, 2 films' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('button', { name: 'Rating 9 tier, 1 film' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('button', { name: 'Rating 8 tier, 3 films' })).toHaveAttribute('aria-expanded', 'true')
      expect(screen.queryByText(/^\d+ films?$/)).not.toBeInTheDocument()
    })

    it('should collapse a tier on a click and show its film count', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(tierHeader(8))

      expect(tierHeader(8)).toHaveAttribute('aria-expanded', 'false')
      expect(screen.getByText('3 films')).toBeInTheDocument()
      expect(tierHeader(8)).not.toHaveTextContent('3 films')
      expect(screen.queryByRole('heading', { name: 'Brazil' })).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Seven' })).not.toBeInTheDocument()
    })

    it('should use the singular for a collapsed tier with one film', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(tierHeader(9))

      expect(screen.getByText('1 film')).toBeInTheDocument()
    })

    it('should expand a collapsed tier on a second click', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(tierHeader(8))
      await user.click(tierHeader(8))

      expect(tierHeader(8)).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('heading', { name: 'Brazil' })).toBeInTheDocument()
      expect(screen.queryByText('3 films')).not.toBeInTheDocument()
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

  describe('moving a film', () => {
    it('should show the moving film in the bar and the targets of its tier only', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Fargo'))

      const bar = within(moveBar() as HTMLElement)
      expect(bar.getByText('Fargo')).toBeInTheDocument()
      expect(bar.getByText('1995 · rank 5')).toBeInTheDocument()
      expect((moveBar() as HTMLElement).querySelector('img')).toHaveAttribute(
        'src',
        'https://image.tmdb.org/t/p/w92/fargo.jpg'
      )
      expect(bar.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
      expect(targetNames()).toEqual(['Move Fargo to rank 4', 'Move Fargo to rank 6'])
    })

    it('should show visible target text without the title', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Brazil'))

      expect(target('Move Brazil to rank 5')).toHaveTextContent(/^Move\s*Brazil\s*to rank 5$/)
      expect(within(target('Move Brazil to rank 5')).getByText('Brazil')).toHaveClass('sr-only')
    })

    it('should not show a dialog on a badge tap', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Heat'))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Move to rank' })).not.toBeInTheDocument()
    })

    it('should place the film on a target tap, end the move and save the new order', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))

      expect(filmOrder()).toEqual(['Heat', 'Alien', 'Ran', 'Seven', 'Brazil', 'Fargo'])
      expect(moveBar()).not.toBeInTheDocument()
      expect(targetNames()).toEqual([])
      expect(mockPut).not.toHaveBeenCalled()

      await user.click(screen.getByRole('button', { name: 'Save order' }))

      expect(mockPut).toHaveBeenCalledWith(API_ENDPOINTS.topFilms, {
        filmIds: ['heat', 'alien', 'ran', 'seven', 'brazil', 'fargo'],
      })
    })

    it('should save two moves together in one request', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Alien'))
      await user.click(target('Move Alien to rank 1'))
      await user.click(badge('Brazil'))
      await user.click(target('Move Brazil to rank 6'))
      await user.click(screen.getByRole('button', { name: 'Save order' }))

      expect(mockPut).toHaveBeenCalledTimes(1)
      expect(savedIds()).toEqual(['alien', 'heat', 'ran', 'fargo', 'seven', 'brazil'])
    })

    it.each([
      ['Cancel', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Cancel' }))],
      ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
      ['a tap on the same badge', (user: ReturnType<typeof userEvent.setup>) => user.click(badge('Fargo'))],
    ])('should end the move with no change on %s', async (_, endMove) => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Fargo'))
      expect(moveBar()).toBeInTheDocument()
      await endMove(user)

      expect(moveBar()).not.toBeInTheDocument()
      expect(targetNames()).toEqual([])
      expect(filmOrder()).toEqual(['Heat', 'Alien', 'Ran', 'Brazil', 'Fargo', 'Seven'])
      expect(screen.getByRole('button', { name: 'Save order' })).toBeDisabled()
    })

    it('should show the rank in the unsaved order in the bar', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))
      await user.click(badge('Fargo'))

      expect(within(moveBar() as HTMLElement).getByText('1995 · rank 6')).toBeInTheDocument()
    })

    it('should switch the move on a tap on a different badge', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Fargo'))
      await user.click(badge('Heat'))

      expect(within(moveBar() as HTMLElement).getByText('Heat')).toBeInTheDocument()
      expect(targetNames()).toEqual(['Move Heat to rank 2'])
    })

    it('should cancel the move and restore the order on Reset', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))
      await user.click(badge('Heat'))
      await user.click(screen.getByRole('button', { name: 'Reset' }))

      expect(moveBar()).not.toBeInTheDocument()
      expect(targetNames()).toEqual([])
      expect(filmOrder()).toEqual(['Heat', 'Alien', 'Ran', 'Brazil', 'Fargo', 'Seven'])
    })

    it('should save and end the move on Save order during a move', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))
      await user.click(badge('Heat'))
      await user.click(screen.getByRole('button', { name: 'Save order' }))

      expect(savedIds()).toEqual(['heat', 'alien', 'ran', 'seven', 'brazil', 'fargo'])
      expect(moveBar()).not.toBeInTheDocument()
      expect(targetNames()).toEqual([])
    })

    it('should disable the badge of a film alone in its tier', async () => {
      await renderPage()

      expect(badge('Ran')).toBeDisabled()
    })

    it('should collapse a different tier during a move and keep the move', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Fargo'))
      await user.click(tierHeader(10))

      expect(screen.queryByRole('heading', { name: 'Heat' })).not.toBeInTheDocument()
      expect(moveBar()).toBeInTheDocument()
      expect(targetNames()).toEqual(['Move Fargo to rank 4', 'Move Fargo to rank 6'])
    })

    it("should disable the moving tier's header only", async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Fargo'))

      expect(tierHeader(8)).toBeDisabled()
      expect(tierHeader(9)).toBeEnabled()
      expect(tierHeader(10)).toBeEnabled()
    })

    it('should mark the moving badge as pressed', async () => {
      const user = userEvent.setup()
      await renderPage()

      expect(badge('Fargo')).toHaveAttribute('aria-pressed', 'false')

      await user.click(badge('Fargo'))

      expect(badge('Fargo')).toHaveAttribute('aria-pressed', 'true')
      expect(row('Fargo')).toHaveClass('ring-film-400', 'bg-film-400/10')
      expect(row('Brazil')).not.toHaveClass('ring-film-400')
      expect(badge('Brazil')).toHaveAttribute('aria-pressed', 'false')
    })

    it("should focus the placed film's badge after a drop", async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))

      expect(badge('Seven')).toHaveFocus()
    })

    it.each([
      ['Cancel', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Cancel' }))],
      ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ])("should focus the moving film's badge after %s", async (_, endMove) => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Fargo'))
      expect(moveBar()).toBeInTheDocument()
      await endMove(user)

      expect(badge('Fargo')).toHaveFocus()
    })
  })

  describe('scroll position', () => {
    const scrollBy = jest.fn()

    beforeAll(() => {
      window.scrollBy = scrollBy as unknown as typeof window.scrollBy
      jest
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: Element) {
          if (this.classList.contains('sticky')) return { bottom: fakeBarBottom() } as DOMRect
          const top = fakeTop(this)
          return { top, bottom: top + (this.hasAttribute('aria-pressed') ? 40 : 100) } as DOMRect
        })
    })

    beforeEach(() => {
      idleBarBottom = 60
      moveBarHeight = 50
      scrollTop = 0
    })

    afterAll(() => {
      jest.restoreAllMocks()
    })

    it("should keep the film's row in place when a move starts", async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Fargo'))

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, 150)
    })

    it('should keep a visible badge 8 px below the sticky bar when the bar grows over it', async () => {
      idleBarBottom = 110
      const user = userEvent.setup()
      await renderPage()

      // Alien's row starts under the bar at 100 and its badge shows at 116. The bar grows to 160.
      await user.click(badge('Alien'))

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, 98)
    })

    it('should keep a partly covered badge below the sticky bar when the bar grows over it', async () => {
      idleBarBottom = 130
      const user = userEvent.setup()
      await renderPage()

      // Alien's badge at 116 to 156 shows below the bar. The bar grows to 180.
      await user.click(badge('Alien'))

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, 78)
    })

    it('should not pull a row down when its badge was already under the sticky bar', async () => {
      const user = userEvent.setup()
      await renderPage()

      await user.click(badge('Heat'))

      expect(scrollBy).toHaveBeenCalledWith(0, 50)
    })

    it("should keep the new film's row in place when the move switches", async () => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Heat'))
      scrollBy.mockClear()

      await user.click(badge('Seven'))

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, 100)
    })

    it.each([
      ['Cancel', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Cancel' }))],
      ['Escape', (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
      ['a tap on the same badge', (user: ReturnType<typeof userEvent.setup>) => user.click(badge('Fargo'))],
    ])("should keep the moving film's row in place on %s", async (_, endMove) => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Fargo'))
      scrollBy.mockClear()

      await endMove(user)

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -150)
    })

    it("should keep the moving film's row in place on Reset", async () => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))
      await user.click(badge('Brazil'))
      scrollBy.mockClear()

      await user.click(screen.getByRole('button', { name: 'Reset' }))

      // Brazil goes from the sixth item, under the bar, to the fourth item
      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -250)
    })

    it("should keep the moving film's row in place on Save order", async () => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))
      await user.click(badge('Brazil'))
      scrollBy.mockClear()

      await user.click(screen.getByRole('button', { name: 'Save order' }))

      // Brazil goes from the sixth item, under the bar, to the fifth item
      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -150)
    })

    it('should keep the first row in view in place when the move ends off the screen', async () => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Heat'))
      scrollTop = 300
      scrollBy.mockClear()

      // Heat is above the screen, so Ran, the first row that shows below the bar, goes from 50 to -100
      await user.keyboard('{Escape}')

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -150)
    })

    it.each(['Cancel', 'Reset', 'Save order'])(
      'should keep the first row in view in place when %s ends a move off the screen',
      async (name) => {
        const user = userEvent.setup()
        await renderPage()
        await user.click(badge('Seven'))
        await user.click(target('Move Seven to rank 4'))
        await user.click(badge('Heat'))
        scrollTop = 300
        scrollBy.mockClear()

        // Ran's top goes from 50 to -100, because the target and the move bar go
        await user.click(screen.getByRole('button', { name }))

        expect(scrollBy).toHaveBeenCalledTimes(1)
        expect(scrollBy).toHaveBeenCalledWith(0, -150)
      }
    )

    it('should not move the first row in view to show its badge when the move ends', async () => {
      moveBarHeight = 8
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Heat'))
      scrollTop = 280
      scrollBy.mockClear()

      // Ran's row is at 28 and its badge at 44 to 84 is partly under the bar at 68
      await user.keyboard('{Escape}')

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -108)
    })

    it("should put the placed row where the target was when the film's row was off the screen", async () => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Brazil'))
      scrollTop = 400
      scrollBy.mockClear()

      // Brazil is under the bar at -50. The target is at 350 and Brazil goes to 100.
      await user.click(target('Move Brazil to rank 6'))

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -250)
    })

    it('should not scroll when no film row is on the screen as the move ends', async () => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Heat'))
      scrollTop = 5000
      scrollBy.mockClear()

      await user.keyboard('{Escape}')

      expect(scrollBy).not.toHaveBeenCalled()
    })

    it('should keep the placed badge below the bar after a drop on a target that is partly under it', async () => {
      idleBarBottom = 380
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Seven'))
      scrollBy.mockClear()

      // The target at 350 to 450 shows below the bar at 430. After the drop, the bar is at 380.
      await user.click(target('Move Seven to rank 4'))

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -72)
    })

    it('should put the placed row where the target was', async () => {
      const user = userEvent.setup()
      await renderPage()
      await user.click(badge('Seven'))
      scrollBy.mockClear()

      await user.click(target('Move Seven to rank 4'))

      expect(scrollBy).toHaveBeenCalledTimes(1)
      expect(scrollBy).toHaveBeenCalledWith(0, -50)
    })
  })

  describe('highlight after a drop', () => {
    beforeEach(() => {
      jest.useFakeTimers()
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('should highlight the placed row and remove the highlight after 1.5 s', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
      await renderPage()
      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))

      expect(row('Seven')).toHaveClass('ring-film-400')

      act(() => jest.advanceTimersByTime(1499))
      expect(row('Seven')).toHaveClass('ring-film-400')

      act(() => jest.advanceTimersByTime(1))
      expect(row('Seven')).not.toHaveClass('ring-film-400')
    })

    it('should remove the highlight at once when a new move starts', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
      await renderPage()
      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))
      expect(row('Seven')).toHaveClass('ring-film-400')

      await user.click(badge('Heat'))

      expect(row('Seven')).not.toHaveClass('ring-film-400')
      expect(row('Seven')).not.toHaveClass('transition-shadow')
    })

    it('should move the highlight to a film placed during the highlight', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
      await renderPage()
      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))
      act(() => jest.advanceTimersByTime(1000))
      await user.click(badge('Heat'))
      await user.click(target('Move Heat to rank 2'))

      expect(row('Seven')).not.toHaveClass('ring-film-400')
      expect(row('Heat')).toHaveClass('ring-film-400')

      // The highlight of the first drop would end here
      act(() => jest.advanceTimersByTime(500))
      expect(row('Heat')).toHaveClass('ring-film-400')
    })

    it('should fade the highlight out, but not with reduced motion', async () => {
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime })
      await renderPage()
      await user.click(badge('Seven'))
      await user.click(target('Move Seven to rank 4'))

      act(() => jest.advanceTimersByTime(1500))

      expect(row('Seven')).toHaveClass('transition-shadow', 'motion-reduce:transition-none')
    })
  })
})
