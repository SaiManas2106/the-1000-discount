import { expect, it } from 'vitest'
import { formatDecimal, formatMoney, interpret, type Currency } from './money'

// Six digit patterns across all 84 widths, plus zero, tiny fractions and
// neighbors of 2^53 millionths, the ×100 input threshold and the upper bound.
function* amounts() {
  for (const digits of [
    '100000000000000000', '290010200300400500', '314159265358979323',
    '500009999900000001', '807060504030201000', '987654321012345678',
  ]) {
    for (let whole = 1; whole <= 12; whole++) {
      for (let places = 0; places <= 6; places++) {
        yield digits.slice(0, whole) + (places ? '.' + digits.slice(whole, whole + places) : '')
      }
    }
  }
  yield* [
    '0', '0.000001', '0.999999', '9007199254.740991', '9007199254.740992',
    '9007199254.740993', '9999999999.999999', '999999999999.999999',
  ]
}

// Use digit placement for the reference, without the app's division or locale formatter.
function labels(units: bigint, currency: Currency) {
  const digits = units.toString().padStart(7, '0')
  let whole = digits.slice(0, -6)
  let tail = digits.slice(-6)
  const minimum = currency === 'USD' ? 2 : 0
  while (tail.length > minimum && tail.endsWith('0')) tail = tail.slice(0, -1)
  const suffix = tail ? '.' + tail : ''
  const plain = whole + suffix
  for (let i = whole.length - 3; i > 0; i -= 3) whole = whole.slice(0, i) + ',' + whole.slice(i)
  return [plain, (currency === 'USD' ? '$' : '¥') + whole + suffix]
}

it.each([
  ['USD', false], ['USD', true], ['JPY', false], ['JPY', true],
] as const)('checks exact readings, gaps and output strings for %s with ×100 = %s', (currency, workaround) => {
  const limit = 999_999_999_999_999_999n
  for (const raw of amounts()) {
    // Shift digits before conversion. Appending two zeros models ×100.
    const places = raw.includes('.') ? raw.length - raw.indexOf('.') - 1 : 0
    const digits = raw.replace('.', '') + '0'.repeat(6 - places)
    const interpreted = BigInt(workaround ? digits + '00' : digits)

    // Compare with a match and an adjacent millionth. Oversized products
    // cannot match an input, so probe the ceiling and the unscaled amount.
    const probes: [bigint, bigint][] = interpreted <= limit
      ? [[interpreted, 0n], [interpreted === limit ? limit - 1n : interpreted + 1n, 1n]]
      : [[limit, interpreted - limit], [BigInt(digits), 99n * BigInt(digits)]]
    for (const [intended, difference] of probes) {
      const expected = intended.toString().padStart(7, '0').replace(/(\d{6})$/, '.$1')
      const value = { __typename: 'MoneyV2', amount: raw, currencyCode: currency }
      const result = interpret(value, expected, workaround)
      const context = `raw ${raw}, expected ${expected}`
      expect(result, context).toEqual({
        ok: true, currency, raw, expected, workaround, intended, interpreted, difference, match: difference === 0n,
      })
      for (const units of [interpreted, difference]) {
        expect([formatDecimal(units, currency), formatMoney(units, currency)], context)
          .toEqual(labels(units, currency))
      }
    }
  }
})

it('rejects forbidden characters at every position in either field', () => {
  const forbidden = [
    '+', '-', ',', '_', 'e', '%', '$', ' ', '\t', '\n', '\0', '\u00a0', '\u200b', '\u2028', '０', '٢',
  ]
  const fixed = (amount: string) => ({ __typename: 'MoneyV2', currencyCode: 'USD', amount })
  for (const base of ['0', '0.1', '12345', '123456789012', '12345678901.234567', '98765.4321', '0.000001']) {
    for (let i = 0; i <= base.length; i++) {
      for (const char of forbidden) {
        const bad = base.slice(0, i) + char + base.slice(i)
        const context = `${base}, position ${i}, U+${char.charCodeAt(0).toString(16)}`
        expect(interpret(fixed(bad), '0', true), context)
          .toEqual({ ok: false, errors: { raw: expect.stringMatching(/\S/) } })
        expect(interpret(fixed('0'), bad, false), context)
          .toEqual({ ok: false, errors: { expected: expect.stringMatching(/\S/) } })
      }
    }
  }
})
