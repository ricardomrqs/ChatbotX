const MINUTE_MS = 60_000
const MORNING_HOUR = 9
const WALL_TIME_LENGTH = 16

/** `datetime-local` takes the local wall time without a zone. */
export const toLocalInputValue = (date: Date): string =>
  new Date(date.getTime() - date.getTimezoneOffset() * MINUTE_MS)
    .toISOString()
    .slice(0, WALL_TIME_LENGTH)

/** The value of a `datetime-local` input, or null while it is incomplete. */
export const fromLocalInputValue = (value: string): Date | null => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export const inHours = (hours: number, now = new Date()): Date =>
  new Date(now.getTime() + hours * 60 * MINUTE_MS)

export const tomorrowMorning = (now = new Date()): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, MORNING_HOUR)

export const personName = (contact: {
  firstName: string | null
  lastName: string | null
}): string =>
  [contact.firstName, contact.lastName].filter(Boolean).join(" ").trim()
