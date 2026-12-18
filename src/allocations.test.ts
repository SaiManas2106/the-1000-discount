import { describe, expect, it } from 'vitest'
import { visibleSum } from './allocations'
import bundle from './examples/bundle.json'
import split from './examples/split-cart-line.json'

describe('synthetic allocation fixtures', () => {
  it('exposes no allocations on the old bundle, then both component allocations', () => {
    expect(bundle).toMatchObject({ synthetic: true, example: 'bundle', currency: 'USD' })
    expect(bundle['2027-01']).toEqual({
      lines: [{ id: 'bundle', discountAllocations: [] }],
      expectedSum: '0.00',
    })
    expect(bundle['2027-04']).toEqual({
      lines: [{ id: 'bundle', discountAllocations: [
        { id: 'component-a', amount: '3.00' },
        { id: 'component-b', amount: '2.00' },
      ] }],
      expectedSum: '5.00',
    })
    expect(visibleSum(bundle['2027-01'].lines)).toBe(0n)
    expect(visibleSum(bundle['2027-04'].lines)).toBe(5_000_000n)
  })

  it('counts the same $6 twice on old splits and only on the applicable new split', () => {
    const offer = { id: 'offer', amount: '6.00' }
    expect(split).toMatchObject({ synthetic: true, example: 'split-cart-line', currency: 'USD' })
    expect(split['2027-01']).toEqual({
      lines: [
        { id: 'split-a', discountAllocations: [offer] },
        { id: 'split-b', discountAllocations: [offer] },
      ],
      expectedSum: '12.00',
    })
    expect(split['2027-04']).toEqual({
      lines: [
        { id: 'split-a', discountAllocations: [offer] },
        { id: 'split-b', discountAllocations: [] },
      ],
      expectedSum: '6.00',
    })
    expect(visibleSum(split['2027-01'].lines)).toBe(12_000_000n)
    expect(visibleSum(split['2027-04'].lines)).toBe(6_000_000n)
  })

  it('keeps distinct equal amounts and fractional allocations', () => {
    expect(visibleSum([{ id: 'line', discountAllocations: [
      { id: 'a', amount: '0.10' }, { id: 'b', amount: '0.10' }, { id: 'c', amount: '0.000001' },
    ] }])).toBe(200_001n)
  })

  it('rejects a malformed allocation instead of displaying a partial total', () => {
    expect(() => visibleSum([{ id: 'split-b', discountAllocations: [
      { id: 'a', amount: '6.00' }, { id: 'b', amount: '' },
    ] }])).toThrow('Invalid allocation on split-b. Enter an amount.')
  })
})
