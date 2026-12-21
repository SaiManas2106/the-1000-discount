import { parseDecimal } from './money'

export type Line = {
  id: string
  discountAllocations: { id: string; amount: string }[]
}

// Sum exactly what these synthetic lines expose, including repeated entries.
export function visibleSum(lines: Line[]): bigint {
  let total = 0n
  for (const line of lines) {
    for (const allocation of line.discountAllocations) {
      const amount = parseDecimal(allocation.amount)
      if ('error' in amount) throw new Error(`Invalid allocation on ${line.id}. ${amount.error}`)
      total += amount.units
    }
  }
  return total
}
