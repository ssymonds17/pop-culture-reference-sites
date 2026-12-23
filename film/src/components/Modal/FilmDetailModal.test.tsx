import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import axios from 'axios'
import FilmDetailModal from './FilmDetailModal'
import { API_ENDPOINTS } from '@/lib/api'
import { Actor, CastMember, Director, Film } from '@/types'

// A factory avoids loading axios's ESM browser build, which Jest cannot parse.
jest.mock('axios', () => ({
  __esModule: true,
  default: { get: jest.fn(), create: jest.fn() },
}))
jest.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ getToken: jest.fn() }),
}))

const mockAxiosGet = axios.get as jest.Mock
const mockAxiosCreate = axios.create as jest.Mock

const film: Film = {
  _id: 'film1',
  title: 'Lock, Stock and Two Smoking Barrels',
  year: 1998,
  directors: [],
  watched: true,
  rating: 8,
  owned: true,
  genres: ['Comedy', 'Crime'],
  tmdbId: '100',
}

const actor = (id: number): Actor => ({
  _id: `actor${id}`,
  tmdbPersonId: `${id}`,
  name: `actor ${id}`,
  displayName: `Actor ${id}`,
  totalFilms: 1,
  seenFilms: 1,
  totalScore: 8,
  ratingCounts: {
    rating1: 0,
    rating2: 0,
    rating3: 0,
    rating4: 0,
    rating5: 0,
    rating6: 0,
    rating7: 0,
    rating8: 1,
    rating9: 0,
    rating10: 0,
  },
  totalPoints: 6,
})

const castOf = (size: number): CastMember[] =>
  Array.from({ length: size }, (_, i) => ({
    actor: actor(i + 1),
    character: `Character ${i + 1}`,
    order: i,
  }))

const mockDetails = (details: Partial<Film>) =>
  mockAxiosGet.mockResolvedValueOnce({ data: { data: { ...film, ...details } } })

const deferred = () => {
  let resolve!: (value: unknown) => void
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const detailsResponse = (details: Partial<Film>) => ({ data: { data: { ...film, ...details } } })

const otherFilm: Film = { ...film, _id: 'film2', title: 'Snatch', year: 2000, tmdbId: '107' }

const renderModal = (props: Partial<Parameters<typeof FilmDetailModal>[0]> = {}) =>
  render(
    <FilmDetailModal film={film} isOpen onClose={jest.fn()} onUpdate={jest.fn()} {...props} />
  )

describe('FilmDetailModal', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should fetch the film details when opened', async () => {
    mockDetails({ cast: [] })

    renderModal()

    await waitFor(() => expect(mockAxiosGet).toHaveBeenCalledWith(API_ENDPOINTS.film('film1')))
  })

  it('should not fetch while closed', () => {
    renderModal({ isOpen: false })

    expect(mockAxiosGet).not.toHaveBeenCalled()
  })

  it('should not refetch when the same film is updated', async () => {
    mockDetails({ cast: castOf(1) })
    const { rerender } = renderModal()
    await screen.findByText('Actor 1')

    rerender(
      <FilmDetailModal
        film={{ ...film, rating: 9 }}
        isOpen
        onClose={jest.fn()}
        onUpdate={jest.fn()}
      />
    )

    expect(mockAxiosGet).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Actor 1')).toBeInTheDocument()
  })

  it('should show a loading message until the cast arrives', async () => {
    mockDetails({ cast: castOf(1) })

    renderModal()

    expect(screen.getByText('Loading cast...')).toBeInTheDocument()
    expect(await screen.findByText('Actor 1')).toBeInTheDocument()
    expect(screen.queryByText('Loading cast...')).not.toBeInTheDocument()
  })

  it('should show the first five cast members with their characters', async () => {
    mockDetails({ cast: castOf(8) })

    renderModal()

    expect(await screen.findByText('Actor 1')).toBeInTheDocument()
    expect(screen.getByText('as Character 1')).toBeInTheDocument()
    expect(screen.getByText('Actor 5')).toBeInTheDocument()
    expect(screen.queryByText('Actor 6')).not.toBeInTheDocument()
  })

  it('should toggle between the first five and the full cast', async () => {
    const user = userEvent.setup()
    mockDetails({ cast: castOf(8) })
    renderModal()

    await user.click(await screen.findByRole('button', { name: 'Show full cast (8)' }))

    expect(screen.getByText('Actor 8')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show less' }))

    expect(screen.queryByText('Actor 6')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show full cast (8)' })).toHaveAttribute(
      'aria-expanded',
      'false'
    )
  })

  it('should not offer the toggle when the cast fits in the preview', async () => {
    mockDetails({ cast: castOf(5) })

    renderModal()

    await screen.findByText('Actor 5')
    expect(screen.queryByRole('button', { name: /Show full cast/ })).not.toBeInTheDocument()
  })

  it('should show a cast member without a character by name alone', async () => {
    mockDetails({ cast: [{ actor: actor(1), order: 0 }] })

    renderModal()

    expect(await screen.findByText('Actor 1')).toBeInTheDocument()
    expect(screen.queryByText(/^as /)).not.toBeInTheDocument()
  })

  it('should skip cast members whose actor no longer exists', async () => {
    mockDetails({
      cast: [
        { actor: null, character: 'Gone', order: 0 },
        { actor: actor(2), character: 'Character 2', order: 1 },
      ],
    })

    renderModal()

    expect(await screen.findByText('Actor 2')).toBeInTheDocument()
    expect(screen.queryByText('as Gone')).not.toBeInTheDocument()
  })

  it('should list the production companies', async () => {
    mockDetails({
      cast: [],
      productionCompanies: [
        { tmdbId: '1', name: 'Handmade Films' },
        { tmdbId: '2', name: 'Summit Entertainment' },
      ],
    })

    renderModal()

    expect(await screen.findByText('Handmade Films, Summit Entertainment')).toBeInTheDocument()
    expect(screen.getByText('Produced by')).toBeInTheDocument()
  })

  it('should hide the cast and companies when the film has none', async () => {
    mockDetails({ cast: [], productionCompanies: [] })

    renderModal()

    await waitFor(() => expect(screen.queryByText('Loading cast...')).not.toBeInTheDocument())
    expect(screen.queryByRole('heading', { name: 'Cast' })).not.toBeInTheDocument()
    expect(screen.queryByText('Produced by')).not.toBeInTheDocument()
  })

  it('should say when the cast could not be loaded', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
    mockAxiosGet.mockRejectedValueOnce(new Error('network down'))

    renderModal()

    expect(await screen.findByText('Could not load cast')).toBeInTheDocument()
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
  })

  describe('cast tiers', () => {
    const mockPatch = jest.fn()

    beforeEach(() => {
      mockPatch.mockResolvedValue({})
      mockAxiosCreate.mockReturnValue({ patch: mockPatch })
    })

    const tierSelect = (name: string) => screen.getByRole('combobox', { name: `Tier: ${name}` })
    const findTierSelect = (name: string) => screen.findByRole('combobox', { name: `Tier: ${name}` })

    const tieredCast = (): CastMember[] => {
      const [first, second] = castOf(2)
      return [{ ...first, tier: 'lead' }, { ...second, tier: 'minor' }]
    }

    it('should collect several tier changes and save only the changed ones in one request', async () => {
      const user = userEvent.setup()
      const onUpdate = jest.fn()
      mockDetails({ cast: [...tieredCast(), ...castOf(3).slice(2)] })
      renderModal({ onUpdate })

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.selectOptions(tierSelect('Actor 3 as Character 3'), 'supporting')

      expect(mockPatch).not.toHaveBeenCalled()
      expect(tierSelect('Actor 2 as Character 2')).toHaveValue('major')

      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      expect(mockPatch).toHaveBeenCalledTimes(1)
      expect(mockPatch).toHaveBeenCalledWith(API_ENDPOINTS.film('film1'), {
        castTiers: { actor2: 'major', actor3: 'supporting' },
      })
      expect(onUpdate).not.toHaveBeenCalled()
      expect(screen.queryByRole('button', { name: 'Save cast tiers' })).not.toBeInTheDocument()
      expect(tierSelect('Actor 3 as Character 3')).toHaveValue('supporting')
    })

    it('should only offer to save when a tier differs from the saved one', async () => {
      const user = userEvent.setup()
      mockDetails({ cast: tieredCast() })
      renderModal()

      expect(await findTierSelect('Actor 2 as Character 2')).toHaveValue('minor')
      expect(screen.queryByRole('button', { name: 'Save cast tiers' })).not.toBeInTheDocument()

      await user.selectOptions(tierSelect('Actor 2 as Character 2'), 'major')
      expect(screen.getByRole('button', { name: 'Save cast tiers' })).toBeInTheDocument()

      await user.selectOptions(tierSelect('Actor 2 as Character 2'), 'minor')
      expect(screen.queryByRole('button', { name: 'Save cast tiers' })).not.toBeInTheDocument()
    })

    it('should show an untiered cast member as having no tier until one is picked', async () => {
      mockDetails({ cast: castOf(1) })
      renderModal()

      expect(await findTierSelect('Actor 1 as Character 1')).toHaveValue('')
      expect(screen.getByRole('option', { name: 'No tier' })).toBeDisabled()
    })

    it.each([
      [castOf(3), '3 cast have no tier'],
      [[...tieredCast(), ...castOf(3).slice(2)], '1 cast member has no tier'],
    ])('should say how many cast have no tier', async (cast, note) => {
      mockDetails({ cast })
      renderModal()

      expect(await screen.findByText(note)).toBeInTheDocument()
    })

    it('should not show the note when every cast member has a tier', async () => {
      mockDetails({ cast: tieredCast() })
      renderModal()

      await findTierSelect('Actor 1 as Character 1')
      expect(screen.queryByText(/no tier$/)).not.toBeInTheDocument()
    })

    it('should discard unsaved changes on cancel', async () => {
      const user = userEvent.setup()
      mockDetails({ cast: tieredCast() })
      renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Cancel cast tier changes' }))

      expect(mockPatch).not.toHaveBeenCalled()
      expect(tierSelect('Actor 2 as Character 2')).toHaveValue('minor')
    })

    it('should discard unsaved changes when the modal closes', async () => {
      const user = userEvent.setup()
      mockDetails({ cast: tieredCast() })
      const { rerender } = renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      rerender(<FilmDetailModal film={film} isOpen={false} onClose={jest.fn()} onUpdate={jest.fn()} />)
      mockDetails({ cast: tieredCast() })
      rerender(<FilmDetailModal film={film} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)

      expect(await findTierSelect('Actor 2 as Character 2')).toHaveValue('minor')
      expect(screen.queryByRole('button', { name: 'Save cast tiers' })).not.toBeInTheDocument()
    })

    it('should keep the unsaved changes and show an error when saving fails', async () => {
      const user = userEvent.setup()
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      mockPatch.mockRejectedValueOnce(new Error('Network error'))
      mockDetails({ cast: tieredCast() })
      renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      expect(await screen.findByText('Failed to save cast tiers. Please try again.')).toBeInTheDocument()
      expect(tierSelect('Actor 2 as Character 2')).toHaveValue('major')
      expect(screen.getByRole('button', { name: 'Save cast tiers' })).toBeInTheDocument()
      consoleError.mockRestore()
    })

    it('should leave cast hidden beyond the preview out of the request', async () => {
      const user = userEvent.setup()
      const cast = castOf(8)
      cast[7] = { ...cast[7], tier: 'lead' }
      mockDetails({ cast })
      renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      expect(screen.queryByText('Actor 8')).not.toBeInTheDocument()
      expect(mockPatch).toHaveBeenCalledWith(API_ENDPOINTS.film('film1'), { castTiers: { actor2: 'major' } })
    })

    it('should give every role of an actor who plays several the tier, sending them once', async () => {
      const user = userEvent.setup()
      mockDetails({
        cast: [
          { actor: actor(1), character: 'Role A', order: 0 },
          { actor: actor(1), character: 'Role B', order: 1 },
          { actor: actor(2), character: 'Character 2', order: 2 },
        ],
      })
      renderModal()

      await user.selectOptions(await findTierSelect('Actor 1 as Role A'), 'major')

      expect(tierSelect('Actor 1 as Role B')).toHaveValue('major')

      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      expect(mockPatch).toHaveBeenCalledWith(API_ENDPOINTS.film('film1'), { castTiers: { actor1: 'major' } })
    })

    it('should never send a cast member whose actor no longer exists', async () => {
      const user = userEvent.setup()
      mockDetails({
        cast: [
          { actor: null, character: 'Gone', order: 0, tier: 'lead' },
          { actor: actor(2), character: 'Character 2', order: 1 },
        ],
      })
      renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'minor')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      expect(mockPatch).toHaveBeenCalledWith(API_ENDPOINTS.film('film1'), { castTiers: { actor2: 'minor' } })
    })

    it('should disable the tier controls while saving', async () => {
      const user = userEvent.setup()
      const pending = deferred()
      mockPatch.mockReturnValueOnce(pending.promise)
      mockDetails({ cast: tieredCast() })
      renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Cancel cast tier changes' })).toBeDisabled()
      expect(tierSelect('Actor 1 as Character 1')).toBeDisabled()

      await act(async () => pending.resolve({}))

      expect(tierSelect('Actor 1 as Character 1')).toBeEnabled()
    })

    it('should not show an error for a save that fails after the modal closes', async () => {
      const user = userEvent.setup()
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      let rejectPatch!: (error: Error) => void
      mockPatch.mockReturnValueOnce(new Promise((_, reject) => { rejectPatch = reject }))
      mockDetails({ cast: tieredCast() })
      const { rerender } = renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))
      rerender(<FilmDetailModal film={film} isOpen={false} onClose={jest.fn()} onUpdate={jest.fn()} />)
      await act(async () => rejectPatch(new Error('Network error')))
      mockDetails({ cast: tieredCast() })
      rerender(<FilmDetailModal film={film} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)

      expect(await findTierSelect('Actor 2 as Character 2')).toBeEnabled()
      expect(screen.queryByText('Failed to save cast tiers. Please try again.')).not.toBeInTheDocument()
      consoleError.mockRestore()
    })

    it('should clear a failed save error on cancel', async () => {
      const user = userEvent.setup()
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      mockPatch.mockRejectedValueOnce(new Error('Network error'))
      mockDetails({ cast: tieredCast() })
      renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('Failed to save cast tiers. Please try again.')

      await user.click(screen.getByRole('button', { name: 'Cancel cast tier changes' }))

      expect(screen.queryByText('Failed to save cast tiers. Please try again.')).not.toBeInTheDocument()
      consoleError.mockRestore()
    })

    it('should keep unsaved tier changes when the rating or owned status updates', async () => {
      const user = userEvent.setup()
      mockDetails({ cast: tieredCast() })
      const { rerender } = renderModal()

      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      rerender(
        <FilmDetailModal film={{ ...film, rating: 9, owned: false }} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />
      )

      expect(tierSelect('Actor 2 as Character 2')).toHaveValue('major')
      expect(screen.getByRole('button', { name: 'Save cast tiers' })).toBeInTheDocument()
    })
  })

  describe('review draft', () => {
    const startReview = async () => {
      const user = userEvent.setup()
      mockDetails({ cast: [] })
      const utils = renderModal()
      await user.click(screen.getByRole('button', { name: 'Add review' }))
      await user.type(screen.getByPlaceholderText('Write your review here...'), 'Great fun')
      return utils
    }

    it('should keep an unsaved review when the page refreshes the same film', async () => {
      const { rerender } = await startReview()

      rerender(
        <FilmDetailModal film={{ ...film, rating: 9 }} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />
      )

      expect(screen.getByPlaceholderText('Write your review here...')).toHaveValue('Great fun')
    })

    it('should drop the unsaved review when switching to another film', async () => {
      const { rerender } = await startReview()
      mockDetails({ _id: 'film2', cast: [] })

      rerender(<FilmDetailModal film={otherFilm} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)

      expect(screen.queryByPlaceholderText('Write your review here...')).not.toBeInTheDocument()
    })
  })

  it('should label the cast list with its heading', async () => {
    mockDetails({ cast: castOf(1) })

    renderModal()

    expect(await screen.findByRole('list', { name: 'Cast' })).toBeInTheDocument()
  })

  describe('switching film', () => {
    const renderFilm = (rerender: (ui: React.ReactElement) => void, current: Film, isOpen = true) =>
      rerender(
        <FilmDetailModal film={current} isOpen={isOpen} onClose={jest.fn()} onUpdate={jest.fn()} />
      )

    const tierSelect = (name: string) => screen.getByRole('combobox', { name: `Tier: ${name}` })
    const findTierSelect = (name: string) => screen.findByRole('combobox', { name: `Tier: ${name}` })

    it("should not show the previous film's failed tier save", async () => {
      const user = userEvent.setup()
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      const mockPatch = jest.fn()
      mockAxiosCreate.mockReturnValue({ patch: mockPatch })
      let rejectPatch!: (error: Error) => void
      mockPatch.mockReturnValueOnce(new Promise((_, reject) => { rejectPatch = reject }))
      mockDetails({ cast: castOf(2) })
      const { rerender } = renderModal()
      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      mockDetails({ _id: 'film2', cast: castOf(2) })
      renderFilm(rerender, otherFilm)
      await user.selectOptions(await findTierSelect('Actor 1 as Character 1'), 'lead')
      await act(async () => rejectPatch(new Error('Network error')))

      expect(screen.getByRole('button', { name: 'Save cast tiers' })).toBeInTheDocument()
      expect(screen.queryByText('Failed to save cast tiers. Please try again.')).not.toBeInTheDocument()
      consoleError.mockRestore()
    })

    it("should not apply the previous film's tier save to the new film", async () => {
      const user = userEvent.setup()
      const mockPatch = jest.fn()
      mockAxiosCreate.mockReturnValue({ patch: mockPatch })
      const pending = deferred()
      mockPatch.mockReturnValueOnce(pending.promise)
      mockDetails({ cast: castOf(2) })
      const { rerender } = renderModal()
      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')
      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      mockDetails({ _id: 'film2', cast: castOf(2) })
      renderFilm(rerender, otherFilm)
      await user.selectOptions(await findTierSelect('Actor 1 as Character 1'), 'lead')
      await act(async () => pending.resolve({}))

      expect(screen.getByRole('button', { name: 'Save cast tiers' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Cancel cast tier changes' }))
      expect(tierSelect('Actor 2 as Character 2')).toHaveValue('')
    })

    it('should discard unsaved tier changes', async () => {
      const user = userEvent.setup()
      mockDetails({ cast: castOf(2) })
      const { rerender } = renderModal()
      await user.selectOptions(await findTierSelect('Actor 2 as Character 2'), 'major')

      mockDetails({ _id: 'film2', cast: castOf(2) })
      renderFilm(rerender, otherFilm)

      expect(await findTierSelect('Actor 2 as Character 2')).toHaveValue('')
      expect(screen.queryByRole('button', { name: 'Save cast tiers' })).not.toBeInTheDocument()
    })

    it("should show loading rather than the previous film's cast", async () => {
      mockDetails({ cast: castOf(1) })
      const { rerender } = renderModal()
      await screen.findByText('Actor 1')
      const pending = deferred()
      mockAxiosGet.mockReturnValueOnce(pending.promise)

      renderFilm(rerender, otherFilm)

      expect(screen.queryByText('Actor 1')).not.toBeInTheDocument()
      expect(screen.getByText('Loading cast...')).toBeInTheDocument()
      expect(mockAxiosGet).toHaveBeenLastCalledWith(API_ENDPOINTS.film('film2'))

      await act(async () => pending.resolve(detailsResponse({ _id: 'film2', cast: [{ actor: actor(9), order: 0 }] })))

      expect(screen.getByText('Actor 9')).toBeInTheDocument()
    })

    it('should ignore a response for the previous film that arrives late', async () => {
      const firstFilm = deferred()
      mockAxiosGet.mockReturnValueOnce(firstFilm.promise)
      const { rerender } = renderModal()
      mockDetails({ _id: 'film2', cast: [{ actor: actor(9), order: 0 }] })

      renderFilm(rerender, otherFilm)
      await screen.findByText('Actor 9')
      await act(async () => firstFilm.resolve(detailsResponse({ cast: castOf(1) })))

      expect(screen.getByText('Actor 9')).toBeInTheDocument()
      expect(screen.queryByText('Actor 1')).not.toBeInTheDocument()
    })

    it('should collapse the full cast for the new film', async () => {
      const user = userEvent.setup()
      mockDetails({ cast: castOf(8) })
      const { rerender } = renderModal()
      await user.click(await screen.findByRole('button', { name: 'Show full cast (8)' }))
      mockDetails({ _id: 'film2', cast: castOf(8) })

      renderFilm(rerender, otherFilm)

      expect(await screen.findByRole('button', { name: 'Show full cast (8)' })).toBeInTheDocument()
      expect(screen.queryByText('Actor 6')).not.toBeInTheDocument()
    })
  })

  describe('deleting the film', () => {
    const mockDelete = jest.fn()

    beforeEach(() => {
      mockDetails({ cast: [] })
      mockDelete.mockResolvedValue({})
      mockAxiosCreate.mockReturnValue({ delete: mockDelete })
    })

    const openPanel = (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole('button', { name: 'Delete film' }))
    const confirmField = () => screen.getByLabelText('Type the film title to confirm')
    const deleteButton = () => screen.getByRole('button', { name: 'Delete film' })

    it('should enable Delete only when the typed text matches the title, ignoring outer spaces', async () => {
      const user = userEvent.setup()
      renderModal()

      await openPanel(user)
      expect(confirmField()).toHaveFocus()
      expect(deleteButton()).toBeDisabled()

      await user.type(confirmField(), film.title.toLowerCase())
      expect(deleteButton()).toBeDisabled()

      await user.clear(confirmField())
      await user.type(confirmField(), `  ${film.title} `)
      expect(deleteButton()).toBeEnabled()
    })

    it('should name the review and film delete buttons apart', async () => {
      const user = userEvent.setup()
      renderModal({ film: { ...film, review: 'Great fun' } })

      await openPanel(user)

      expect(screen.getByRole('button', { name: 'Delete review' })).toBeInTheDocument()
      expect(deleteButton()).toBeInTheDocument()
    })

    it('should send no DELETE while the title is typed', async () => {
      const user = userEvent.setup()
      renderModal()

      await openPanel(user)
      await user.type(confirmField(), film.title)
      expect(mockDelete).not.toHaveBeenCalled()

      await user.click(deleteButton())
      expect(mockDelete).toHaveBeenCalledTimes(1)
    })

    it('should send no DELETE on Enter while the title does not match', async () => {
      const user = userEvent.setup()
      renderModal()
      await openPanel(user)

      await user.type(confirmField(), `${film.title.toLowerCase()}{Enter}`)

      expect(mockDelete).not.toHaveBeenCalled()
    })

    it('should send one DELETE on Enter when the title matches', async () => {
      const user = userEvent.setup()
      renderModal()
      await openPanel(user)

      await user.type(confirmField(), `${film.title}{Enter}`)

      expect(mockDelete).toHaveBeenCalledTimes(1)
    })

    it('should delete the film, then close the modal and refetch', async () => {
      const user = userEvent.setup()
      const onClose = jest.fn()
      const onUpdate = jest.fn()
      renderModal({ onClose, onUpdate })

      await openPanel(user)
      await user.type(confirmField(), film.title)
      await user.click(deleteButton())

      expect(mockDelete).toHaveBeenCalledWith(API_ENDPOINTS.film('film1'))
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(onUpdate).toHaveBeenCalledTimes(1)
    })

    it('should close the modal and refetch when the film is already gone', async () => {
      const user = userEvent.setup()
      const onClose = jest.fn()
      const onUpdate = jest.fn()
      mockDelete.mockRejectedValue(Object.assign(new Error('Not found'), { response: { status: 404 } }))
      renderModal({ onClose, onUpdate })

      await openPanel(user)
      await user.type(confirmField(), film.title)
      await user.click(deleteButton())

      expect(onClose).toHaveBeenCalledTimes(1)
      expect(onUpdate).toHaveBeenCalledTimes(1)
    })

    it('should keep the panel open with an error when the delete fails', async () => {
      const user = userEvent.setup()
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      const onClose = jest.fn()
      const onUpdate = jest.fn()
      mockDelete.mockRejectedValue(Object.assign(new Error('Bad gateway'), { response: { status: 502 } }))
      renderModal({ onClose, onUpdate })

      await openPanel(user)
      await user.type(confirmField(), film.title)
      await user.click(deleteButton())

      expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete film')
      expect(confirmField()).toHaveValue(film.title)
      expect(onClose).not.toHaveBeenCalled()
      expect(onUpdate).not.toHaveBeenCalled()
      consoleError.mockRestore()
    })

    it('should close the panel and clear the text on cancel', async () => {
      const user = userEvent.setup()
      renderModal()
      await openPanel(user)
      await user.type(confirmField(), film.title)

      await user.click(screen.getByRole('button', { name: 'Cancel' }))

      expect(screen.queryByLabelText('Type the film title to confirm')).not.toBeInTheDocument()
      await openPanel(user)
      expect(confirmField()).toHaveValue('')
    })

    it('should close the panel and clear the text when the modal shows another film', async () => {
      const user = userEvent.setup()
      const { rerender } = renderModal()
      await openPanel(user)
      await user.type(confirmField(), film.title)

      mockDetails({ _id: 'film2', cast: [] })
      rerender(<FilmDetailModal film={otherFilm} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)
      expect(screen.queryByLabelText('Type the film title to confirm')).not.toBeInTheDocument()

      mockDetails({ cast: [] })
      rerender(<FilmDetailModal film={film} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)
      expect(screen.queryByLabelText('Type the film title to confirm')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Delete film' })).toBeInTheDocument()
    })

    it('should close the panel and clear the text when the modal closes and opens again', async () => {
      const user = userEvent.setup()
      const { rerender } = renderModal()
      await openPanel(user)
      await user.type(confirmField(), film.title)

      rerender(<FilmDetailModal film={film} isOpen={false} onClose={jest.fn()} onUpdate={jest.fn()} />)
      mockDetails({ cast: [] })
      rerender(<FilmDetailModal film={film} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)

      expect(screen.queryByLabelText('Type the film title to confirm')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Delete film' })).toBeInTheDocument()
    })

    it('should disable the panel controls while the delete runs', async () => {
      const user = userEvent.setup()
      const pending = deferred()
      mockDelete.mockReturnValue(pending.promise)
      renderModal()
      await openPanel(user)
      await user.type(confirmField(), film.title)

      await user.click(deleteButton())

      expect(screen.getByRole('button', { name: 'Deleting...' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
      expect(confirmField()).toBeDisabled()
      await act(async () => pending.resolve({}))
    })
  })

  describe('closing and reopening', () => {
    it('should ignore a response that arrives after the modal closes', async () => {
      const beforeClose = deferred()
      mockAxiosGet.mockReturnValueOnce(beforeClose.promise)
      const { rerender } = renderModal()

      rerender(<FilmDetailModal film={film} isOpen={false} onClose={jest.fn()} onUpdate={jest.fn()} />)
      await act(async () => beforeClose.resolve(detailsResponse({ cast: castOf(1) })))
      const afterReopen = deferred()
      mockAxiosGet.mockReturnValueOnce(afterReopen.promise)
      rerender(<FilmDetailModal film={film} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)

      expect(screen.getByText('Loading cast...')).toBeInTheDocument()
      expect(screen.queryByText('Actor 1')).not.toBeInTheDocument()
    })

    it('should retry after an error and show the cast once it loads', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      mockAxiosGet.mockRejectedValueOnce(new Error('network down'))
      const { rerender } = renderModal()
      await screen.findByText('Could not load cast')
      rerender(<FilmDetailModal film={film} isOpen={false} onClose={jest.fn()} onUpdate={jest.fn()} />)
      mockDetails({ cast: castOf(1) })

      rerender(<FilmDetailModal film={film} isOpen onClose={jest.fn()} onUpdate={jest.fn()} />)

      expect(screen.queryByText('Could not load cast')).not.toBeInTheDocument()
      expect(await screen.findByText('Actor 1')).toBeInTheDocument()
      consoleError.mockRestore()
    })
  })

  describe('opening a person', () => {
    const mockClient = { get: jest.fn(), patch: jest.fn(), post: jest.fn() }
    const director = (id: number): Director => ({ ...actor(id), _id: `director${id}`, displayName: `Director ${id}`, films: [] })
    const directors = [director(10), director(11), director(12)]
    const filmTitle = film.title
    const filmHeading = () => screen.queryByRole('heading', { name: filmTitle })
    const backButton = () => screen.getByRole('button', { name: `Back to ${filmTitle}` })

    const mockGets = (cast: CastMember[]) =>
      mockAxiosGet.mockImplementation(async (url: string) =>
        url === API_ENDPOINTS.film(film._id)
          ? detailsResponse({ cast })
          : { data: { data: { ...actor(99), films: [{ _id: 'pf1', title: 'Person film', year: 2001 }] } } }
      )

    beforeEach(() => {
      mockClient.get.mockReset()
      mockClient.patch.mockReset().mockResolvedValue({})
      mockClient.post.mockReset().mockResolvedValue({})
      mockAxiosCreate.mockReturnValue(mockClient)
    })

    it('should open a director through the director endpoint, and go back with focus on that name', async () => {
      const user = userEvent.setup()
      mockGets([])
      renderModal({ film: { ...film, directors } })

      expect(screen.getByText('Directed by').parentElement).toHaveTextContent(/^Directed by Director 10, Director 11 & Director 12$/)

      await user.click(screen.getByRole('button', { name: 'Director 11' }))

      expect(await screen.findByText('Person film')).toBeInTheDocument()
      expect(mockAxiosGet).toHaveBeenCalledWith(API_ENDPOINTS.director('11'))
      expect(screen.getByRole('heading', { name: 'Director 11' })).toBeInTheDocument()
      expect(filmHeading()).not.toBeInTheDocument()

      await user.click(backButton())

      expect(filmHeading()).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Director 11' })).toHaveFocus()
    })

    it('should open an actor from the exact cast row, and go back with focus on that row', async () => {
      const user = userEvent.setup()
      const cast = [...castOf(5), { actor: actor(2), character: 'Second role', order: 5 }]
      mockGets(cast)
      renderModal()
      await user.click(await screen.findByRole('button', { name: 'Show full cast (6)' }))

      await user.click(screen.getAllByRole('button', { name: 'Actor 2' })[0])

      expect(await screen.findByText('Person film')).toBeInTheDocument()
      expect(mockAxiosGet).toHaveBeenCalledWith(API_ENDPOINTS.actor('2'))
      expect(filmHeading()).not.toBeInTheDocument()

      await user.click(backButton())

      expect(screen.getAllByRole('button', { name: 'Actor 2' })[0]).toHaveFocus()
    })

    it('should discard an unsaved tier change but keep the review draft', async () => {
      const user = userEvent.setup()
      mockGets([{ ...castOf(1)[0], tier: 'lead' }])
      renderModal()
      const select = await screen.findByRole('combobox', { name: 'Tier: Actor 1 as Character 1' })
      await user.click(screen.getByRole('button', { name: 'Add review' }))
      await user.type(screen.getByPlaceholderText('Write your review here...'), 'Great fun')
      await user.selectOptions(select, 'major')

      await user.click(screen.getByRole('button', { name: 'Actor 1' }))
      await screen.findByText('Person film')
      await user.click(backButton())

      expect(screen.getByRole('combobox', { name: 'Tier: Actor 1 as Character 1' })).toHaveValue('lead')
      expect(screen.queryByRole('button', { name: 'Save cast tiers' })).not.toBeInTheDocument()
      expect(mockClient.patch).not.toHaveBeenCalled()
      expect(screen.getByPlaceholderText('Write your review here...')).toHaveValue('Great fun')
    })

    it('should disable the director and cast names while the cast tiers save', async () => {
      const user = userEvent.setup()
      const save = deferred()
      mockClient.patch.mockReturnValue(save.promise)
      mockGets(castOf(1))
      renderModal({ film: { ...film, directors: [director(10)] } })
      await user.selectOptions(await screen.findByRole('combobox', { name: 'Tier: Actor 1 as Character 1' }), 'major')

      await user.click(screen.getByRole('button', { name: 'Save cast tiers' }))

      expect(screen.getByRole('button', { name: 'Director 10' })).toBeDisabled()
      expect(screen.getByRole('button', { name: 'Actor 1' })).toBeDisabled()
      await act(async () => save.resolve({}))
    })

    it('should close the full modal from the person content, and show the film on reopen', async () => {
      const user = userEvent.setup()
      const onClose = jest.fn()
      mockGets(castOf(1))
      const { container, rerender } = renderModal({ onClose })
      await user.click(await screen.findByRole('button', { name: 'Actor 1' }))
      await screen.findByText('Person film')

      await user.click(container.querySelector('.fixed.inset-0')!)
      await user.click(screen.getByRole('button', { name: 'Close' }))

      expect(onClose).toHaveBeenCalledTimes(2)
      rerender(<FilmDetailModal film={film} isOpen={false} onClose={onClose} onUpdate={jest.fn()} />)
      rerender(<FilmDetailModal film={film} isOpen onClose={onClose} onUpdate={jest.fn()} />)
      expect(filmHeading()).toBeInTheDocument()
    })

    it('should tell the page behind about an added film only after the modal closes', async () => {
      const user = userEvent.setup()
      const onUpdate = jest.fn()
      const ModalOnPage = () => {
        const [isOpen, setIsOpen] = useState(true)
        return <FilmDetailModal film={film} isOpen={isOpen} onClose={() => setIsOpen(false)} onUpdate={onUpdate} />
      }
      mockGets(castOf(1))
      mockClient.get.mockResolvedValue({
        data: { data: { films: [{ tmdbId: '679', title: 'Aliens', year: 1986, imdbId: 'tt0090605', imdbRating: 8.4, imdbVotes: 950000 }], hiddenCount: 0 } },
      })
      render(<ModalOnPage />)
      await user.click(await screen.findByRole('button', { name: 'Actor 1' }))
      await user.click(screen.getByRole('button', { name: 'Load other films and IMDb ratings' }))
      await user.click(await screen.findByRole('button', { name: 'Add Aliens (1986)' }))
      await screen.findByText('In collection')

      await user.click(backButton())
      expect(onUpdate).not.toHaveBeenCalled()

      await user.click(screen.getByRole('button', { name: 'Close' }))
      expect(onUpdate).toHaveBeenCalledTimes(1)
    })
  })
})
