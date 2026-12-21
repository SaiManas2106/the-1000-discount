import { formatDecimal, interpret, type Currency } from '../../src/money'

// The query selects only the captured discount values. The test cart supplies the target.
type Input = { cart: { discountApplications: { value: unknown }[] } }

function problem(message: string) {
  return { operations: [{ validationAdd: { errors: [{ target: '$.cart', message }] } }] }
}

export function checkCart(input: Input, currency: Currency, target: string, workaround: boolean) {
  const applications = input.cart.discountApplications
  const value = applications.length === 1 ? applications[0]?.value : undefined
  const result = interpret(value, target, workaround)
  if (!result.ok || result.currency !== currency) {
    return { reading: null, output: problem(`Expected one fixed ${currency} amount`) }
  }

  const amount = formatDecimal(result.interpreted, currency)
  const gap = formatDecimal(result.difference, currency)
  const output = result.match
    ? { operations: [] }
    : problem(`Synthetic ${currency} reading ${amount} differs from ${target} by ${gap}`)
  return { reading: { amount, gap, match: result.match }, output }
}
