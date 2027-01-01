import { formatValue } from '../../utils/format'

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Without the marks of bold text. Anything else, HTML too, stays text. */
export const plainText = (text: string) => text.replace(/\*\*|__/g, '').trim()

/** The first sentence of the summary is the week's focus. Bold is dropped, because it could end halfway. */
export function focusOf(summary: string): { focus: string; rest: string } {
  const plain = plainText(summary)
  const end = /[.!?](?=\s)/.exec(plain)?.index
  return end == null
    ? { focus: plain, rest: '' }
    : { focus: plain.slice(0, end + 1), rest: plain.slice(end + 1).trim() }
}

/** "**Friday, before Upper:** pack your bag" is a cue and an action. The list numbers the advice itself. */
export function adviceOf(text: string): { cue: string; action: string } {
  const unnumbered = text
    .replace(/^\s*(?:\*\*|__)\d+[.)](?:\*\*|__)\s+/, '')
    .replace(/^(\s*(?:\*\*|__)?)(?:\d+[.)]\s+)/, '$1')
    .trim()
  const [, cue, action] = /^\*\*(.+?)\*\*:?\s*([\s\S]*)$/.exec(unnumbered) ?? []
  return cue && action ? { cue: cue.replace(/[:.]$/, ''), action: upper(action) } : { cue: '', action: unnumbered }
}

export type Fact = { value: number; unit: string; note: string }
const names = {
  sleep: 'Average sleep',
  steps: 'Average steps',
  weight: 'Latest weight',
  week: 'Seven-day weight change',
  month: 'Thirty-day weight change',
  done: 'Scheduled workouts done',
  missed: 'Missed workouts',
  extra: 'Extra workouts',
  adherence: 'Adherence',
} as const
export type FactName = keyof typeof names

/** Reads the server's "Latest weight: 114.50 kg" lines. A line it does not know is kept as it is. */
export function factsOf(lines: string[]) {
  const facts: Partial<Record<FactName, Fact>> = {}
  const others: string[] = []
  let period = ''
  for (const line of lines) {
    const [, label, text] = /^([^:]+): (.+)$/.exec(line) ?? []
    const name = (Object.keys(names) as FactName[]).find((key) => names[key] === label)
    const [, value, unit, note] = /^(-?\d+(?:\.\d+)?) ?([^,]*)(?:, (.*))?$/.exec(text ?? '') ?? []
    if (label === 'Analysis period') period = text!.replace(/[A-Z][a-z]+day, |, \d{4}/g, '')
    else if (name && value) facts[name] = { value: Number(value), unit: unit!, note: note ?? '' }
    else others.push(line)
  }
  return { facts, others, period }
}

export const changeText = (fact: Fact, days: number) =>
  `${fact.value > 0 ? '+' : ''}${formatValue(fact.value, fact.unit)} in ${days} days`
