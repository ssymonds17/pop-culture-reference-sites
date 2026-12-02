export const USAGE = `Usage (from film-api):
  node --env-file=.env scripts/reviews/review-films.mjs list
  node --env-file=.env scripts/reviews/review-films.mjs get <film id>
  node --env-file=.env scripts/reviews/review-films.mjs write <film id> <review file> [--dry-run]`

export const parseArgs = (argv) => {
  const [command, ...args] = argv
  if (command === "list" && args.length === 0) return { command }
  if (command === "get" && args.length === 1) return { command, id: args[0] }
  if (command === "write" && (args.length === 2 || (args.length === 3 && args[2] === "--dry-run"))) {
    return { command, id: args[0], file: args[1], dryRun: args.length === 3 }
  }
  throw new Error(USAGE)
}

// The API stores the review exactly as sent, so the text is cleaned once before the write.
export const normaliseReview = (text) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim()

export const hasReview = (review) => typeof review === "string" && review.trim() !== ""

export const readBackError = (approved, saved) =>
  saved === approved ? null : `The saved review differs from the approved one. Saved:\n${saved ?? "(no review)"}`
