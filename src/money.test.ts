import { describe, expect, it } from 'vitest'
import { customPresets } from './examples/custom'
import { example, formatMoney, interpret } from './money'

const fixed = (amount: unknown, currencyCode = 'USD') => ({
  __typename: 'MoneyV2',
  amount,
  currencyCode,
})

describe('synthetic fixed amounts across the API upgrade', () => {
  // Literal expectations make the old correction, its failure, and the fix independent.
  it.each([
    ['USD', '2027-01', true,  '0.1',  '$10.00', '$10.00',     true],
    ['USD', '2027-04', true,  '10.0', '$10.00', '$1,000.00',  false],
    ['USD', '2027-04', false, '10.0', '$10.00', '$10.00',     true],
    ['USD', '2027-01', false, '0.1',  '$10.00', '$0.10',      false],
    ['JPY', '2027-01', true,  '10.0', '¥1,000', '¥1,000',     true],
    ['JPY', '2027-04', true,  '1000', '¥1,000', '¥100,000',   false],
    ['JPY', '2027-04', false, '1000', '¥1,000', '¥1,000',     true],
    ['JPY', '2027-01', false, '10.0', '¥1,000', '¥10',        false],
  ] as const)('%s %s with ×100 = %s reads %s for %s as %s', (
    currency, version, workaround, raw, intended, interpreted, match,
  ) => {
    const sample = example(currency, version)
    const result = interpret(sample.value, sample.expected, workaround)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error('Expected a valid preset')
    expect(result.raw).toBe(raw)
    expect(result.currency).toBe(currency)
    expect(formatMoney(result.intended, result.currency)).toBe(intended)
    expect(formatMoney(result.interpreted, result.currency)).toBe(interpreted)
    expect(result.match).toBe(match)
  })

  it('reads ten dollars as exactly one thousand dollars with the stale workaround', () => {
    expect(interpret(fixed('10.0'), '10.00', true)).toEqual({
      ok: true, currency: 'USD', raw: '10.0', expected: '10.00', workaround: true, intended: 10_000_000n,
      interpreted: 1_000_000_000n, difference: 990_000_000n, match: false,
    })
  })
})

describe('custom amounts use millionths of a currency unit', () => {
  it('checks every supported digit width and the first rejected widths', () => {
    for (let whole = 1; whole <= 13; whole++) {
      for (let places = 0; places <= 7; places++) {
        const raw = '9'.repeat(whole) + (places ? '.' + '9'.repeat(places) : '')
        const result = interpret(fixed(raw), raw, true)
        if (whole > 12 || places > 6) {
          expect(result, raw).toMatchObject({
            ok: false, errors: { raw: expect.any(String), expected: expect.any(String) },
          })
          continue
        }

        // All nines are one step below the next power of ten (e.g. 99.9 = 100 − 0.1).
        const units = 10n ** BigInt(whole + 6) - 10n ** BigInt(6 - places)
        const scaled = 10n ** BigInt(whole + 8) - 10n ** BigInt(8 - places)
        expect(result, raw).toMatchObject({
          ok: true, intended: units, interpreted: scaled, difference: scaled - units, match: false,
        })
      }
    }
  })

  it('keeps the typed raw value and compares decimal equivalents exactly', () => {
    expect(interpret(fixed('0.2900'), '29.000000', true)).toEqual({
      ok: true, currency: 'USD', raw: '0.2900', expected: '29.000000', workaround: true, intended: 29_000_000n,
      interpreted: 29_000_000n, difference: 0n, match: true,
    })
  })

  it('does not round away a one-millionth discrepancy, even in JPY', () => {
    const result = interpret(fixed('1.000001', 'JPY'), '1', false)
    expect(result).toMatchObject({ ok: true, interpreted: 1_000_001n, match: false })
    expect(formatMoney(1_000_001n, 'JPY')).toBe('¥1.000001')
    expect(formatMoney(1n, 'USD')).toBe('$0.000001')
  })

  it('accepts explicit zero in either notation', () => {
    expect(interpret(fixed('0.000000'), '0', true)).toMatchObject({
      ok: true, interpreted: 0n, intended: 0n, match: true,
    })
  })

  it('keeps every digit at the upper bound and allows a larger product', () => {
    const limit = '999999999999.999999'
    const result = interpret(fixed(limit), limit, true)
    expect(result).toMatchObject({
      ok: true, interpreted: 99_999_999_999_999_999_900n,
      intended: 999_999_999_999_999_999n, match: false,
    })
    expect(formatMoney(99_999_999_999_999_999_900n, 'USD')).toBe('$99,999,999,999,999.9999')
  })

  it('distinguishes adjacent accepted values above the safe integer range', () => {
    expect(interpret(fixed('999999999999.999998'), '999999999999.999999', false))
      .toMatchObject({ ok: true, match: false })
  })
})

describe('invalid inputs never produce a reading', () => {
  it('requires an explicit boolean even when called from untyped JavaScript', () => {
    const invalidFlags: unknown[] = ['false', 'true', '', 0, 1, null, undefined, [], {}, Object(false)]
    for (const flag of invalidFlags) {
      // @ts-expect-error Simulate a caller bypassing the boolean parameter type.
      const result = interpret(fixed('10.0'), '10.00', flag)
      expect(result).toEqual({ ok: false, errors: { workaround: expect.stringMatching(/boolean/) } })
    }
  })

  it.each(['__typename', 'currencyCode', 'amount'])('rejects an inherited %s even for zero', field => {
    const value = Object.assign(Object.create(fixed('0')), fixed('0'))
    delete value[field]
    expect(interpret(value, '0', false)).toMatchObject({ ok: false })
  })

  it('accepts explicit zero on a record without a prototype', () => {
    const value = Object.assign(Object.create(null), fixed('0'))
    expect(interpret(value, '0', false)).toMatchObject({ ok: true, match: true })
  })

  it('rejects negative amounts passed directly to the formatter', () => {
    expect(() => formatMoney(-1n, 'USD')).toThrow(RangeError)
    expect(() => formatMoney(-1_000_000n, 'JPY')).toThrow(RangeError)
  })

  it.each([
    ['missing', undefined], ['null', null], ['empty', ''], ['space', ' '],
    ['surrounding spaces', ' 0 '], ['trailing newline', '1\n'], ['leading zero', '01'],
    ['missing whole part', '.5'], ['missing fraction', '1.'], ['multiple dots', '1.2.3'],
    ['negative', '-2'], ['negative zero', '-0'], ['plus', '+1'], ['exponent', '1e2'],
    ['comma', '1,00'], ['currency symbol', '$1'], ['percent', '10%'], ['hex', '0x10'],
    ['unicode digits', '１２'], ['infinity', 'Infinity'], ['not a number', 'NaN'],
    ['7 decimals', '0.0000001'], ['13 whole digits', '1000000000000'],
    ['number', 0], ['object', {}], ['array', ['1']], ['boolean', false],
    ['very long string', '9'.repeat(100_000)],
  ])('reports %s in either field', (_, value) => {
    for (const [field, result] of [
      ['raw', interpret(fixed(value), '0', true)],
      ['expected', interpret(fixed('0'), value, false)],
    ] as const) {
      expect(result).toMatchObject({ ok: false, errors: { [field]: expect.stringMatching(/\S/) } })
      expect(result).not.toHaveProperty('interpreted')
      expect(result).not.toHaveProperty('match')
    }
  })

  it.each([
    undefined, null, [], {}, 0, '10', { amount: '10', currencyCode: 'USD' },
    { __typename: 'PricingPercentageValue', percentage: 10 },
    { ...fixed('0'), __typename: 'Percentage' },
    { __typename: 'MoneyV2', amount: '1' }, fixed('1', 'EUR'), fixed('1', 'usd'),
  ])('rejects missing, non-fixed or unsupported money (%j)', (value) => {
    expect(interpret(value, '0', false)).toMatchObject({
      ok: false, errors: { raw: expect.stringContaining('MoneyV2') },
    })
  })

  it.each(['0\n', '0\r\n0', '0↵'])('keeps pasted line breaks in %j from turning into zero', (text) => {
    expect(interpret(fixed(text), '0', false)).toMatchObject({
      ok: false, errors: { raw: 'Use one line. Remove the line break.' },
    })
  })

  it('reports both failures together and distinguishes range errors', () => {
    expect(interpret(fixed(''), '1000000000000', false)).toEqual({
      ok: false,
      errors: { raw: 'Enter an amount.', expected: 'Use at most 12 whole digits and 6 decimal places.' },
    })
  })
})

describe('one-click synthetic USD presets', () => {
  function run(label: string) {
    const preset = customPresets.find(item => item.label === label)
    if (!preset) throw new Error('Missing preset ' + label)
    return interpret(fixed(preset.raw), preset.expected, preset.workaround)
  }

  it.each([
    ['Precision stress test', '999999999999.999998', '$999,999,999,999.999999', '$999,999,999,999.999998', 1n],
    ['Trailing zeros', '0.2900', '$29.00', '$29.00', 0n],
    ['One millionth', '0.000001', '$0.00', '$0.000001', 1n],
  ] as const)('%s preserves each digit and reports the absolute difference', (label, raw, expected, amount, gap) => {
    const reading = run(label)
    if (!reading.ok) throw new Error('Expected valid money for ' + label)
    expect(reading.raw).toBe(raw)
    expect(formatMoney(reading.intended, reading.currency)).toBe(expected)
    expect(formatMoney(reading.interpreted, reading.currency)).toBe(amount)
    expect(reading.match).toBe(gap === 0n)
    expect(reading.difference).toBe(gap)
  })

  it('pauses the reading at the first unsupported decimal place', () => {
    expect(run('Too many decimals')).toEqual({
      ok: false, errors: { raw: 'Use at most 12 whole digits and 6 decimal places.' },
    })
  })
})
