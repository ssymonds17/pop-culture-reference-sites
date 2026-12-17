export class BadRequestError extends Error {}

export const parseIntParam = (name: string, value: string): number => {
  const parsed = parseInt(value)
  if (Number.isNaN(parsed)) {
    throw new BadRequestError(`${name} must be a number`)
  }
  return parsed
}
