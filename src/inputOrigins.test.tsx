// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { MoneyDemo } from './MoneyDemo'

afterEach(cleanup)

const sample = { source: 'sample' } as const
const manual = { source: 'manual' } as const
const trailing = { source: 'preset', preset: 'Trailing zeros' } as const
const tiny = { source: 'preset', preset: 'One millionth' } as const
type Origin = typeof sample | typeof manual | typeof trailing | typeof tiny

const panel = () => within(screen.getByRole('region', { name: 'Migration comparison' }))
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const radio = (name: string) => screen.getByRole('radio', { name })

beforeEach(() => {
  render(<MoneyDemo />)
  fireEvent.click(button(/Migration comparison/))
})

function report(name: RegExp) {
  const link = screen.getByRole<HTMLAnchorElement>('link', { name })
  return JSON.parse(decodeURIComponent(link.href.split(',')[1]!))
}

function expectOrigins(old: Origin, corrected: Origin, expected: Origin) {
  const labels = { sample: 'Sample', manual: 'Manual', preset: 'Preset' }
  const fields = ['2027-01 raw input', '2027-04 raw input', 'Expected amount']
  const badges = fields.map(name =>
    panel().getByRole('textbox', { name }).parentElement?.querySelector('.origin')?.textContent)
  expect(badges).toEqual([old, corrected, expected].map(origin => labels[origin.source]))
  const data = report(/Download migration report/)
  expect(data.schemaVersion).toBe(2)
  expect(data.inputOrigins).toEqual({ '2027-01': old, '2027-04': corrected, expected })
}

it('marks a retyped sample as manual even when the digits are identical', async () => {
  const user = userEvent.setup()
  expectOrigins(sample, sample, sample)
  const raw = panel().getByRole('textbox', { name: '2027-04 raw input' })
  await user.clear(raw)
  expect(panel().queryByRole('link')).toBeNull()
  await user.type(raw, '10.0')
  expectOrigins(sample, manual, sample)
})

it('replaces only the edited preset origins through both editors', () => {
  fireEvent.click(button('Custom amounts'))
  fireEvent.click(button('Trailing zeros'))
  expectOrigins(trailing, sample, trailing)
  fireEvent.change(panel().getByRole('textbox', { name: '2027-01 raw input' }), { target: { value: '0.29' } })
  expectOrigins(manual, sample, trailing)
  const controls = within(screen.getByRole('region', { name: 'Synthetic fixed-amount discount' }))
  fireEvent.change(controls.getByRole('textbox', { name: 'Expected amount' }), { target: { value: '29' } })
  expectOrigins(manual, sample, manual)
  const single = report(/Download regression report/)
  expect(single.schemaVersion).toBe(1)
  expect(single).not.toHaveProperty('inputOrigins')
})

it('keeps distinct preset names per API and independent currency histories until Reset', () => {
  fireEvent.click(button('Custom amounts'))
  fireEvent.click(button('Trailing zeros'))
  fireEvent.click(radio('2027-04'))
  fireEvent.click(radio('JPY'))
  fireEvent.change(screen.getByRole('textbox', { name: 'Raw amount' }), { target: { value: '123' } })
  expectOrigins(sample, manual, sample)
  fireEvent.click(button('One millionth'))
  expectOrigins(trailing, tiny, tiny)
  fireEvent.click(radio('JPY'))
  expectOrigins(sample, manual, sample)
  fireEvent.click(button('Reset'))
  fireEvent.click(button(/Migration comparison/))
  expectOrigins(sample, sample, sample)
  fireEvent.click(radio('JPY'))
  expectOrigins(sample, sample, sample)
})
