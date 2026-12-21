// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { MoneyDemo } from './MoneyDemo'
import exportedExample from './examples/synthetic-migration-USD.json'

afterEach(cleanup)

const toggle = () => screen.getByRole('button', { name: /Migration comparison/ })
const panel = () => within(screen.getByRole('region', { name: 'Migration comparison' }))
const input = (name: string) => panel().getByRole<HTMLInputElement>('textbox', { name })

function openComparison() {
  render(<MoneyDemo />)
  fireEvent.click(toggle())
}

function change(name: string, value: string) {
  fireEvent.input(input(name), { target: { value } })
}

function download() {
  const link = panel().getByRole<HTMLAnchorElement>('link', { name: /Download migration report/ })
  const prefix = 'data:application/json;charset=utf-8,'
  expect(link.href.startsWith(prefix)).toBe(true)
  const data = JSON.parse(decodeURIComponent(link.href.slice(prefix.length)))
  expect(link.download).toBe(`synthetic-migration-${data.currency}.json`)
  expect(panel().queryByText(data.explanation)).not.toBeNull()
  return data
}

it('opens by keyboard without changing the walkthrough and shows all four named outcomes', async () => {
  const user = userEvent.setup()
  render(<MoneyDemo />)
  const receipt = screen.getByRole('region', { name: 'Function readout' }).textContent
  expect(toggle().getAttribute('aria-expanded')).toBe('false')
  expect(screen.queryByRole('table')).toBeNull()
  toggle().focus()
  await user.keyboard('[Enter]')
  expect(toggle().getAttribute('aria-expanded')).toBe('true')
  await user.tab()
  expect(document.activeElement).toBe(panel().getByRole('combobox', { name: 'Currency' }))
  expect(screen.getByRole('region', { name: 'Function readout' }).textContent).toBe(receipt)
  const table = panel().getByRole('table', { name: 'Synthetic migration scenarios in USD' })
  const rows = within(table).getAllByRole('row').slice(1)
  expect(rows.map(row => Array.from(row.children, cell => cell.textContent))).toEqual([
    ['Before upgrade 2027-01 · ×100 on', '0.1', '$10.00', '$0.00', 'Match'],
    ['Upgrade API only 2027-04 · ×100 on', '10.0', '$1,000.00', '$990.00', 'Mismatch'],
    ['Remove ×100 only 2027-01 · ×100 off', '0.1', '$0.10', '$9.90', 'Mismatch'],
    ['Complete migration 2027-04 · ×100 off', '10.0', '$10.00', '$0.00', 'Match'],
  ])
  expect(panel().queryByText(/Both changes must happen together/)).not.toBeNull()
  expect(download()).toEqual(exportedExample)
})

it('shares each raw input with its own API, labels untouched samples and resets both panels', () => {
  render(<MoneyDemo />)
  fireEvent.click(screen.getByRole('button', { name: 'Custom amounts' }))
  fireEvent.click(screen.getByRole('button', { name: 'Trailing zeros' }))
  fireEvent.click(toggle())
  expect(input('2027-01 raw input').value).toBe('0.2900')
  expect(input('2027-04 raw input').value).toBe('10.0')
  expect(input('Expected amount').value).toBe('29.000000')
  expect(panel().getAllByText('Sample')).toHaveLength(1)
  change('2027-04 raw input', '29.0')
  expect(panel().queryByText('Sample')).toBeNull()
  const saved = download()
  fireEvent.click(screen.getByRole('radio', { name: '2027-04' }))
  fireEvent.click(screen.getByRole('switch'))
  expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Raw amount' }).value).toBe('29.0')
  expect(download()).toEqual(saved)
  fireEvent.click(toggle())
  fireEvent.click(toggle())
  expect(download()).toEqual(saved)
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
  expect(toggle().getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(toggle())
  expect(panel().getAllByText('Sample')).toHaveLength(3)
  expect(download().expectedAmount).toBe('10.00')
})

it('preserves independent currency drafts and exports fractional JPY and the supplied raw strings', async () => {
  const user = userEvent.setup()
  openComparison()
  change('2027-01 raw input', '0.0500')
  const usd = download()
  await user.selectOptions(panel().getByRole('combobox'), 'JPY')
  expect(input('2027-04 raw input').value).toBe('1000')
  change('2027-01 raw input', '0.1200')
  change('2027-04 raw input', '12.000001')
  change('Expected amount', '12.00')
  const jpy = download()
  expect(jpy).toMatchObject({ currency: 'JPY', synthetic: true, expectedAmount: '12.00' })
  expect(jpy.scenarios[0]).toMatchObject({ rawAmount: '0.1200', interpretedAmount: '12', match: true })
  expect(jpy.scenarios[3]).toMatchObject({
    rawAmount: '12.000001', interpretedAmount: '12.000001', absoluteDifference: '0.000001', match: false,
  })
  expect(panel().queryByText('¥0.000001')).not.toBeNull()
  expect(panel().queryByText(/Only the “Before upgrade” scenario matches/)).not.toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: 'USD' }))
  expect(download()).toEqual(usd)
  fireEvent.click(screen.getByRole('radio', { name: 'JPY' }))
  expect(download()).toEqual(jpy)
})

it('only offers a complete download and recovers after an invalid field or multiline paste', async () => {
  const user = userEvent.setup()
  openComparison()
  const original = download()
  const origins = { ...original.inputOrigins }
  for (const [name, key] of [
    ['2027-01 raw input', '2027-01'], ['2027-04 raw input', '2027-04'], ['Expected amount', 'expected'],
  ] as const) {
    const field = input(name)
    const previous = field.value
    await user.clear(field)
    await user.paste('1\r\n0')
    expect(field.value).toBe('1↵0')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(panel().queryByRole('table')).toBeNull()
    expect(panel().queryByRole('link')).toBeNull()
    expect(panel().getByRole<HTMLButtonElement>('button', { name: /Download migration report/ }).disabled).toBe(true)
    change(name, previous)
    origins[key] = { source: 'manual' }
    expect(download()).toEqual({ ...original, inputOrigins: origins })
  }
})

it('does not claim that both changes are needed for zero or unrelated custom inputs', () => {
  openComparison()
  change('2027-01 raw input', '0')
  change('2027-04 raw input', '0.000000')
  expect(panel().queryByText(/No scenario matches/)).not.toBeNull()
  change('Expected amount', '0.00')
  expect(panel().queryByText(/All four scenarios match/)).not.toBeNull()
  expect(download().scenarios.map((row: { match: boolean }) => row.match)).toEqual([true, true, true, true])
})

it('keeps the active single reading usable if only the other API is invalid', () => {
  openComparison()
  change('2027-04 raw input', '')
  expect(panel().queryByRole('link')).toBeNull()
  expect(screen.queryByRole('link', { name: /Download regression report/ })).not.toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: '2027-04' }))
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.getByRole('region', { name: 'Function readout' }).textContent).toContain('Reading paused')
  change('2027-04 raw input', '0.1')
  expect(panel().queryByText(/Both APIs match only with ×100 on/)).not.toBeNull()
  const corrected = download()
  fireEvent.click(screen.getByRole('button', { name: 'Custom amounts' }))
  fireEvent.click(screen.getByRole('button', { name: 'Custom amounts' }))
  expect(input('2027-04 raw input').value).toBe('0.1')
  expect(download()).toEqual(corrected)
})

it.each(['USD', 'JPY'])('loads and exports all four synthetic %s cases without changing the controls', currency => {
  openComparison()
  fireEvent.click(screen.getByRole('radio', { name: currency }))
  const api = screen.getByRole<HTMLInputElement>('radio', { name: '2027-04' })
  fireEvent.click(api)
  fireEvent.click(screen.getByRole('switch'))
  change('Expected amount', '')
  expect(panel().queryByRole('link')).toBeNull()

  // Independent expected triples: reading, absolute difference, exact match.
  const full = currency === 'USD' ? ['12.00', '0.00', true] : ['12', '0', true]
  const stale = currency === 'USD' ? ['1200.00', '1188.00', false] : ['1200', '1188', false]
  const small = ['0.12', '11.88', false]
  const cases = [
    ['Successful migration', '0.1200', '12.00', 'migrate-together', [full, stale, small, full]],
    ['Unexpected input', '0.1200', '0.1200', 'both-on', [full, full, small, small]],
    ['Reversed inputs', '12.00', '0.1200', 'partial-changes-only', [stale, full, full, small]],
    ['Hidden precision gap', '0.1200', '12.000001', 'before-only', [
      full, ['1200.0001', '1188.0001', false], small, ['12.000001', '0.000001', false],
    ]],
  ] as const
  for (const [label, old, next, pattern, readings] of cases) {
    const button = panel().getByRole('button', { name: label })
    fireEvent.click(button)
    expect(panel().getByRole('button', { current: true })).toBe(button)
    expect(panel().getAllByRole<HTMLInputElement>('textbox').map(field => field.value)).toEqual([old, next, '12.00'])
    expect(api.checked).toBe(true)
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
    const origin = { source: 'preset', preset: label }
    expect(download()).toMatchObject({
      currency, pattern, expectedAmount: '12.00',
      inputOrigins: { '2027-01': origin, '2027-04': origin, expected: origin },
      scenarios: readings.map(([interpretedAmount, absoluteDifference, match], index) => ({
        rawAmount: [old, next, old, next][index], interpretedAmount, absoluteDifference, match,
      })),
    })
  }
})

it('keeps the selected case per currency, retires its hint on edit and restores the sample on Reset', async () => {
  const user = userEvent.setup()
  openComparison()
  input('Expected amount').focus()
  for (const name of ['Successful migration', 'Unexpected input', 'Reversed inputs', 'Hidden precision gap']) {
    await user.tab()
    expect(document.activeElement).toBe(panel().getByRole('button', { name }))
  }
  await user.keyboard('[Space]')
  const hint = /Rounding to two decimals/
  expect(panel().queryByText(hint)).not.toBeNull()
  await user.selectOptions(panel().getByRole('combobox'), 'JPY')
  expect(panel().queryByText(hint)).toBeNull()
  expect(input('2027-04 raw input').value).toBe('1000')
  await user.selectOptions(panel().getByRole('combobox'), 'USD')
  expect(panel().queryByText(hint)).not.toBeNull()
  change('2027-04 raw input', '12.00')
  expect(panel().queryByText(hint)).toBeNull()
  expect(panel().queryByRole('button', { current: true })).toBeNull()
  const preset = { source: 'preset', preset: 'Hidden precision gap' }
  expect(download()).toMatchObject({
    pattern: 'migrate-together',
    inputOrigins: { '2027-01': preset, '2027-04': { source: 'manual' }, expected: preset },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
  fireEvent.click(toggle())
  expect(download()).toEqual(exportedExample)
})
