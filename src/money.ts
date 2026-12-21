export type Currency = 'USD' | 'JPY'
export type Version = '2027-01' | '2027-04'

const presets = {
  USD: { expected: '10.00', '2027-01': '0.1', '2027-04': '10.0' },
  JPY: { expected: '1000', '2027-01': '10.0', '2027-04': '1000' },
}

export function example(currency: Currency, version: Version) {
  const preset = presets[currency]
  return {
    value: { __typename: 'MoneyV2', currencyCode: currency, amount: preset[version] },
    expected: preset.expected,
  }
}

// Keep sub-cent differences visible even for currencies without minor units.
const scale = 1_000_000n
const bounds = 'Use at most 12 whole digits and 6 decimal places.'

type Decimal = { units: bigint; text: string } | { error: string }

export function parseDecimal(value: unknown): Decimal {
  if (value == null || value === '') return { error: 'Enter an amount.' }
  if (typeof value !== 'string') return { error: 'Use a decimal string.' }
  // Reject huge strings before the regex or BigInt gets to see them.
  if (value.length > 19) return { error: bounds }
  if (/[\r\n↵]/.test(value)) return { error: 'Use one line. Remove the line break.' }
  if (!/^(0|[1-9][0-9]*)(\.[0-9]+)?$/.test(value)) {
    return { error: 'Use digits with an optional decimal point, like 0.25. Omit leading zeros.' }
  }
  const [whole, fraction = ''] = value.split('.')
  if (!whole || whole.length > 12 || fraction.length > 6) return { error: bounds }
  return { text: value, units: BigInt(whole) * scale + BigInt(fraction.padEnd(6, '0')) }
}

function decimalParts(units: bigint, currency: Currency) {
  if (units < 0n) throw new RangeError('Money amounts must be non-negative.')
  const digits = (units % scale).toString().padStart(6, '0').replace(/0+$/, '')
  const fraction = currency === 'USD' ? digits.padEnd(2, '0') : digits
  return { whole: units / scale, suffix: fraction ? '.' + fraction : '' }
}

export function formatMoney(units: bigint, currency: Currency): string {
  const { whole, suffix } = decimalParts(units, currency)
  return (currency === 'USD' ? '$' : '¥') + whole.toLocaleString('en-US') + suffix
}

export function formatDecimal(units: bigint, currency: Currency): string {
  const { whole, suffix } = decimalParts(units, currency)
  return whole.toString() + suffix
}

export type Reading =
  | { ok: false; errors: { raw?: string; expected?: string; workaround?: string } }
  | {
      ok: true
      currency: Currency
      raw: string
      expected: string
      workaround: boolean
      intended: bigint
      interpreted: bigint
      difference: bigint
      match: boolean
    }

function hasField<K extends string>(value: object, key: K): value is Record<K, unknown> {
  return Object.hasOwn(value, key)
}

function isFixed(value: unknown): value is { currencyCode: Currency; amount: unknown } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && hasField(value, '__typename') && value.__typename === 'MoneyV2'
    && hasField(value, 'currencyCode') && (value.currencyCode === 'USD' || value.currencyCode === 'JPY')
    && hasField(value, 'amount')
}

// Version selects the fixture upstream. Only the workaround changes a captured value.
export function interpret(value: unknown, expected: unknown, workaround: boolean): Reading {
  // JavaScript treats the string "false" as truthy. Never infer a multiplier from it.
  if (typeof workaround !== 'boolean') {
    return { ok: false, errors: { workaround: 'Use a boolean for the ×100 workaround.' } }
  }
  if (!isFixed(value)) {
    return { ok: false, errors: { raw: 'Expected fixed MoneyV2 in USD or JPY.' } }
  }
  const raw = parseDecimal(value.amount)
  const intended = parseDecimal(expected)
  if ('error' in raw || 'error' in intended) {
    return {
      ok: false,
      errors: {
        raw: 'error' in raw ? raw.error : undefined,
        expected: 'error' in intended ? intended.error : undefined,
      },
    }
  }

  const interpreted = workaround ? raw.units * 100n : raw.units
  const delta = interpreted - intended.units
  return {
    ok: true,
    currency: value.currencyCode,
    raw: raw.text,
    expected: intended.text,
    workaround,
    intended: intended.units,
    interpreted,
    difference: delta < 0n ? -delta : delta,
    match: delta === 0n,
  }
}
