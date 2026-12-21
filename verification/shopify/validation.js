import { checkCart } from './adapter.ts'

// Local experiment only. Synthetic validation errors would interfere with checkout.
// The build fixes the cart currency, target and multiplier for each module.
export function cartValidationsGenerateRun() {
  const input = ShopifyFunction.readInput()
  const { reading, output } = checkCart(input, CART_CURRENCY, CART_TARGET, APPLY_WORKAROUND)
  // Capture exact readings even when the validation result has no operations.
  if (reading) console.error(JSON.stringify(reading))
  ShopifyFunction.writeOutput(output)
}
