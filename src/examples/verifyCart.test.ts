import { chai, expect, it } from 'vitest'
import { interpret } from '../money'
import report from './synthetic-migration-USD.json'

// Decide what this synthetic cart should receive before looking at any exported verdict.
const cart = { currency: 'USD', amount: '10.00', millionths: 10_000_000n }

function verifyCart(currencyCode: string, amount: string, workaround: boolean) {
  // Substitute your own reader here. Keep the currency and exact result checks.
  const reading = interpret({ __typename: 'MoneyV2', currencyCode, amount }, cart.amount, workaround)
  expect(reading).toMatchObject({
    ok: true, currency: cart.currency, interpreted: cart.millionths, match: true,
  })
}

it('checks the upgraded reader against the cart independently of the report verdict', () => {
  const [capture, duplicate] = report.scenarios.filter(row =>
    row.apiVersion === '2027-04' && row.workaroundX100 === false,
  )
  if (!capture || duplicate) throw new Error('Expected one upgraded capture with ×100 explicitly off')
  verifyCart(report.currency, capture.rawAmount, false)
})

it.each([
  ['the stale multiplier', 'USD', '10.0', true],
  ['one extra millionth', 'USD', '10.000001', false],
  ['the right number in the wrong currency', 'JPY', '10.0', false],
] as const)('rejects %s for the same synthetic cart', (_, currency, raw, workaround) => {
  expect(() => verifyCart(currency, raw, workaround)).toThrow(chai.AssertionError)
})
