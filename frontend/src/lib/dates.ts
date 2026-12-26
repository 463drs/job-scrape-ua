const DAY = 24 * 60 * 60 * 1000

export const startOfDay = (value: string | Date) => {
  const date = new Date(value)
  date.setHours(0, 0, 0, 0)
  return date
}

export const addDays = (date: Date, days: number) => {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Monday of the week the date is in. */
export const startOfWeek = (value: string | Date) => {
  const date = startOfDay(value)
  return addDays(date, -((date.getDay() + 6) % 7))
}

/** Whole calendar days from the given date until today. */
export const daysSince = (value: string | Date) =>
  Math.round((startOfDay(new Date()).getTime() - startOfDay(value).getTime()) / DAY)

/** Local YYYY-MM-DD, the format of <input type="date">. */
export const toDateInput = (value: string | Date) => {
  const date = new Date(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const formatDate = (value: string | Date) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export const formatAge = (value: string) => {
  const days = daysSince(value)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return days < 7 ? `${days} days ago` : formatDate(value)
}
