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

it.each([
  ['2027-01 raw input', '0.1', sample],
  ['Raw amount', '0.1', sample],
  ['2027-01 raw input', '0.2900', trailing],
  ['Raw amount', '0.2900', trailing],
] as const)('marks %s manual when replacing the final digit of %s with itself', async (name, value, origin) => {
  const user = userEvent.setup()
  fireEvent.click(button('Custom amounts'))
  if (origin.source === 'preset') fireEvent.click(button(origin.preset))
  const field = screen.getByRole<HTMLInputElement>('textbox', { name })
  expect(field.value).toBe(value)
  expectOrigins(origin, sample, origin)

  // One input event keeps the same value throughout, unlike clearing and retyping.
  field.focus()
  field.setSelectionRange(value.length - 1, value.length)
  await user.keyboard(value.slice(-1))
  expect(field.value).toBe(value)
  expectOrigins(manual, sample, origin)
  if (origin.source === 'preset') expect(button(origin.preset).getAttribute('aria-current')).toBe('false')
})

it('replaces only the edited preset origins through both editors', () => {
  fireEvent.click(button('Custom amounts'))
  fireEvent.click(button('Trailing zeros'))
  expectOrigins(trailing, sample, trailing)
  fireEvent.input(panel().getByRole('textbox', { name: '2027-01 raw input' }), { target: { value: '0.29' } })
  expectOrigins(manual, sample, trailing)
  const controls = within(screen.getByRole('region', { name: 'Synthetic fixed-amount discount' }))
  fireEvent.input(controls.getByRole('textbox', { name: 'Expected amount' }), { target: { value: '29' } })
  expectOrigins(manual, sample, manual)
  const single = report(/Download regression report/)
  expect(single.schemaVersion).toBe(1)
  expect(single).not.toHaveProperty('inputOrigins')
})

it.each(['Custom amounts', 'Migration comparison'])('preserves both currency drafts and origins when collapsing %s', name => {
  const fields = () => panel().getAllByRole<HTMLInputElement>('textbox').map(field => field.value)
  fireEvent.click(button('Custom amounts'))
  fireEvent.click(button('Trailing zeros'))
  fireEvent.input(panel().getByRole('textbox', { name: '2027-04 raw input' }), { target: { value: '29.0' } })
  const usd = report(/Download migration report/)
  fireEvent.click(radio('JPY'))
  fireEvent.input(screen.getByRole('textbox', { name: 'Raw amount' }), { target: { value: '0.1200' } })
  fireEvent.input(panel().getByRole('textbox', { name: 'Expected amount' }), { target: { value: '12.00' } })
  const jpy = report(/Download migration report/)

  const toggle = button(new RegExp(name))
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(toggle)
  expect(fields()).toEqual(['0.1200', '1000', '12.00'])
  expectOrigins(manual, sample, manual)
  expect(report(/Download migration report/)).toEqual(jpy)
  fireEvent.click(radio('USD'))
  expect(fields()).toEqual(['0.2900', '29.0', '29.000000'])
  expectOrigins(trailing, manual, trailing)
  expect(report(/Download migration report/)).toEqual(usd)

  fireEvent.click(button('Reset'))
  fireEvent.click(button(/Migration comparison/))
  expect(fields()).toEqual(['0.1', '10.0', '10.00'])
  expectOrigins(sample, sample, sample)
  fireEvent.click(radio('JPY'))
  expect(fields()).toEqual(['10.0', '1000', '1000'])
  expectOrigins(sample, sample, sample)
})

it('keeps distinct preset names per API and independent currency histories until Reset', () => {
  fireEvent.click(button('Custom amounts'))
  fireEvent.click(button('Trailing zeros'))
  fireEvent.click(radio('2027-04'))
  fireEvent.click(radio('JPY'))
  fireEvent.input(screen.getByRole('textbox', { name: 'Raw amount' }), { target: { value: '123' } })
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
