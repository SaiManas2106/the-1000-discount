import { explainMigration } from './migrationAdvice'
import { interpret, type Currency, type Reading, type Version } from './money'

export type Amounts = Record<Version | 'expected', string>
export type InputOrigin = { source: 'sample' | 'manual' } | { source: 'preset'; preset: string }
export type InputOrigins = Record<keyof Amounts, InputOrigin>

const scenarios = [
  ['Before upgrade', '2027-01', true],
  ['Upgrade API only', '2027-04', true],
  ['Remove ×100 only', '2027-01', false],
  ['Complete migration', '2027-04', false],
] as const

type Row = {
  scenario: string
  apiVersion: Version
  reading: Extract<Reading, { ok: true }>
}

export type Comparison =
  | ({ ok: true; currency: Currency; expected: string; rows: Row[] } & ReturnType<typeof explainMigration>)
  | { ok: false; errors: Partial<Record<keyof Amounts, string>> }

// Keep the two captured inputs independent. Inferring one from the other would
// hide an unexpected API value, which is exactly what this comparison tests.
export function compareMigration(currency: Currency, amounts: Amounts): Comparison {
  const rows: Row[] = []
  const errors: Partial<Record<keyof Amounts, string>> = {}
  for (const [scenario, apiVersion, workaround] of scenarios) {
    const value = { __typename: 'MoneyV2', currencyCode: currency, amount: amounts[apiVersion] }
    const reading = interpret(value, amounts.expected, workaround)
    if (reading.ok) {
      rows.push({ scenario, apiVersion, reading })
    } else {
      if (reading.errors.raw) errors[apiVersion] = reading.errors.raw
      if (reading.errors.expected) errors.expected = reading.errors.expected
    }
  }
  if (rows.length !== scenarios.length) return { ok: false, errors }
  return { ok: true, currency, expected: amounts.expected, rows, ...explainMigration(rows) }
}
