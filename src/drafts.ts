import type { Amounts, InputOrigin, InputOrigins } from './migration'
import { example, type Currency } from './money'

type Drafts = Record<Currency, { amounts: Amounts; origins: InputOrigins }>

function sampleDraft(currency: Currency) {
  const before = example(currency, '2027-01')
  const after = example(currency, '2027-04')
  const sample = { source: 'sample' } as const
  return {
    amounts: { '2027-01': before.value.amount, '2027-04': after.value.amount, expected: before.expected },
    origins: { '2027-01': sample, '2027-04': sample, expected: sample },
  }
}

export function createDrafts(): Drafts {
  return { USD: sampleDraft('USD'), JPY: sampleDraft('JPY') }
}

export function editDraft(
  drafts: Drafts,
  currency: Currency,
  changes: Partial<Amounts>,
  origin: InputOrigin = { source: 'manual' },
): Drafts {
  const amounts = { ...drafts[currency].amounts }
  const origins = { ...drafts[currency].origins }
  for (const key of ['2027-01', '2027-04', 'expected'] as const) {
    const text = changes[key]
    // Both clearing a field and retyping identical digits are edits.
    if (text === undefined) continue
    amounts[key] = text
    origins[key] = origin
  }
  return { ...drafts, [currency]: { amounts, origins } }
}
