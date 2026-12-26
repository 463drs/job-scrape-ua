import { type Job, type Salary, WORK_FORMATS } from '@/api'

export function formatSalary({ min, max, currency }: Salary) {
  const money = new Intl.NumberFormat(currency === 'UAH' ? 'uk-UA' : 'en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  })
  if (min && max) return min === max ? money.format(min) : money.formatRange(min, max)
  return min ? `from ${money.format(min)}` : `up to ${money.format(max ?? 0)}`
}

export const formatPlace = (job: Job) =>
  [job.cities.join(', '), job.work_format && WORK_FORMATS[job.work_format]].filter(Boolean).join(' · ')
