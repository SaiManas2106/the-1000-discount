import { expect, it } from 'vitest'
import { createDrafts, editDraft } from './drafts'

const sample = { source: 'sample' }
const manual = { source: 'manual' }
const preset = { source: 'preset', preset: 'Hidden precision gap' } as const

it('keeps the previous draft intact when a preset is followed by a manual edit', () => {
  const start = createDrafts()
  const amounts = { '2027-01': '0.1200', '2027-04': '12.000001', expected: '12.00' }
  const loaded = editDraft(start, 'JPY', amounts, preset)
  const edited = editDraft(loaded, 'JPY', { '2027-04': '12.00' })

  expect(start.JPY.amounts).toEqual({ '2027-01': '10.0', '2027-04': '1000', expected: '1000' })
  expect(loaded.JPY).toEqual({ amounts, origins: { '2027-01': preset, '2027-04': preset, expected: preset } })
  expect(edited.JPY).toEqual({
    amounts: { ...amounts, '2027-04': '12.00' },
    origins: { '2027-01': preset, '2027-04': manual, expected: preset },
  })
  expect(edited.USD).toEqual(start.USD)
})

it('distinguishes a cleared field, unchanged digits retyped, and an untouched capture', () => {
  const draft = editDraft(createDrafts(), 'USD', { '2027-01': '', expected: '10.00' })
  expect(draft.USD).toEqual({
    amounts: { '2027-01': '', '2027-04': '10.0', expected: '10.00' },
    origins: { '2027-01': manual, '2027-04': sample, expected: manual },
  })
})
