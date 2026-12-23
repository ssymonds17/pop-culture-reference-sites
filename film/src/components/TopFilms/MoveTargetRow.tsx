interface MoveTargetRowProps {
  title: string
  rank: number
  onSelect: (rank: number, target: HTMLElement) => void
}

export default function MoveTargetRow({ title, rank, onSelect }: MoveTargetRowProps) {
  return (
    <li>
      <button
        type="button"
        onClick={(event) => onSelect(rank, event.currentTarget)}
        className="w-full min-h-11 rounded-lg border-2 border-dashed border-film-400/60 text-sm font-medium text-film-400 transition-colors hover:bg-film-400/10 hover:border-film-400"
      >
        Move <span className="sr-only">{title} </span>to rank {rank}
      </button>
    </li>
  )
}
