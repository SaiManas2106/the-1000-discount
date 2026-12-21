// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AllocationExamples } from './AllocationExamples'
import { MoneyDemo } from './MoneyDemo'

afterEach(cleanup)

const button = (name: string) => screen.getByRole('button', { name })
const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
const workaround = () => screen.getByRole('switch', { name: 'Old ×100 workaround' })
const field = (name: 'Raw' | 'Expected') =>
  screen.getByRole<HTMLInputElement>('textbox', { name: name + ' amount' })

function edit(name: 'Raw' | 'Expected', value: string) {
  fireEvent.input(field(name), { target: { value } })
}

function precisionPanel() {
  return screen.queryByRole('region', { name: 'Precision comparison' })
}

function expectComparison(number: string, exact: string, roundedValue: string) {
  const panel = within(screen.getByRole('region', { name: 'Precision comparison' }))
  expect(panel.getByText('JavaScript Number').nextElementSibling?.textContent).toBe(number)
  expect(panel.getByText('Exact decimal').nextElementSibling?.textContent).toBe(exact)
  expect(panel.queryByText(roundedValue)).not.toBeNull()
}

function expectReading(status: 'Match' | 'Mismatch' | 'Check input', ...amounts: string[]) {
  const receipt = within(screen.getByRole('region', { name: 'Function readout' }))
  expect(receipt.queryAllByRole('definition').map(item => item.textContent)).toEqual(amounts)
  expect(receipt.queryByText('Absolute difference') !== null).toBe(status === 'Mismatch')
  expect(receipt.queryByText(status, { selector: '.badge' })).not.toBeNull()
}

describe('walkthrough controls', () => {
  it('announces only the settled reading while the receipt and downloads update immediately', ({ onTestFinished }) => {
    vi.useFakeTimers()
    onTestFinished(() => { vi.useRealTimers() })
    const advance = (ms = 250) => act(() => { vi.advanceTimersByTime(ms) })
    render(<MoneyDemo />)
    const status = screen.getByRole('status')
    expect(status.getAttribute('aria-live')).toBe('polite')
    expect(status.getAttribute('aria-atomic')).toBe('true')
    expect(status.textContent).toBe('Match. Interpreted amount $10.00.')
    fireEvent.click(radio('2027-04'))
    expectReading('Mismatch', '$10.00', '10.0 USD', '$1,000.00', '$990.00')
    advance()
    expect(status.childNodes).toHaveLength(1)
    expect(status.textContent).toBe('Mismatch. Interpreted amount $1,000.00. Absolute difference $990.00.')
    fireEvent.click(workaround())
    advance()
    expect(status.textContent).toBe('Match. Interpreted amount $10.00.')
    fireEvent.click(button('Custom amounts'))
    edit('Raw', '10.5')
    advance(150)
    edit('Raw', '10.000001')
    advance(150)
    expect(status.textContent).toBe('Match. Interpreted amount $10.00.')
    advance(100)
    expect(status.textContent).toBe('Mismatch. Interpreted amount $10.000001. Absolute difference $0.000001.')
    edit('Raw', '')
    expectReading('Check input')
    expect(screen.queryByRole('link', { name: /Download regression report/ })).toBeNull()
    advance()
    expect(status.textContent).toBe('Reading paused. Raw amount. Enter an amount.')
    edit('Expected', '')
    advance()
    expect(status.textContent).toBe('Reading paused. Raw amount. Enter an amount. Expected amount. Enter an amount.')
    fireEvent.click(radio('JPY'))
    advance()
    expect(status.textContent).toBe('Match. Interpreted amount ¥1,000.')
  })

  it('reveals the stale correction, fixes it and switches back independently', async () => {
    const user = userEvent.setup()
    render(<MoneyDemo />)
    expectReading('Match', '$10.00', '0.1 USD', '$10.00')
    await user.click(radio('2027-04'))
    expectReading('Mismatch', '$10.00', '10.0 USD', '$1,000.00', '$990.00')
    await user.click(workaround())
    expect(workaround().getAttribute('aria-checked')).toBe('false')
    expectReading('Match', '$10.00', '10.0 USD', '$10.00')
    await user.click(radio('2027-01'))
    expectReading('Mismatch', '$10.00', '0.1 USD', '$0.10', '$9.90')
    await user.click(radio('JPY'))
    expectReading('Mismatch', '¥1,000', '10.0 JPY', '¥10', '¥990')
    await user.tab()
    expect(document.activeElement).toBe(workaround())
    await user.keyboard('[Space]')
    expectReading('Match', '¥1,000', '10.0 JPY', '¥1,000')
    await user.click(radio('2027-04'))
    expectReading('Mismatch', '¥1,000', '1000 JPY', '¥100,000', '¥99,000')
    await user.click(workaround())
    expectReading('Match', '¥1,000', '1000 JPY', '¥1,000')
  })

  it('resets the API, currency, workaround and drafts after an invalid edit', () => {
    render(<MoneyDemo />)
    fireEvent.click(button('Custom amounts'))
    edit('Raw', '5')
    fireEvent.click(radio('2027-04'))
    fireEvent.click(radio('JPY'))
    fireEvent.click(workaround())
    edit('Expected', '')
    expectReading('Check input')
    fireEvent.click(button('Reset'))
    expect(radio('2027-01').checked).toBe(true)
    expect(radio('USD').checked).toBe(true)
    expect(workaround().getAttribute('aria-checked')).toBe('true')
    expect(button('Custom amounts').getAttribute('aria-expanded')).toBe('false')
    expectReading('Match', '$10.00', '0.1 USD', '$10.00')
    fireEvent.click(button('Custom amounts'))
    expect(field('Raw').value).toBe('0.1')
    fireEvent.click(radio('JPY'))
    expect(field('Expected').value).toBe('1000')
  })
})

describe('custom amounts', () => {
  it('keeps raw edits per API and shared expectations per currency after closing the editor', () => {
    render(<MoneyDemo />)
    fireEvent.click(button('Custom amounts'))
    edit('Raw', '0.012')
    edit('Expected', '1.20')
    expectReading('Match', '$1.20', '0.012 USD', '$1.20')
    fireEvent.click(radio('2027-04'))
    expect(field('Raw').value).toBe('10.0')
    expect(field('Expected').value).toBe('1.20')
    edit('Raw', '1.20')
    fireEvent.click(radio('JPY'))
    expect(field('Raw').value).toBe('1000')
    edit('Raw', '2')
    edit('Expected', '200')
    expectReading('Match', '¥200', '2 JPY', '¥200')
    fireEvent.click(radio('USD'))
    expectReading('Mismatch', '$1.20', '1.20 USD', '$120.00', '$118.80')
    fireEvent.click(radio('2027-01'))
    expectReading('Match', '$1.20', '0.012 USD', '$1.20')
    fireEvent.click(button('Custom amounts'))
    expectReading('Match', '$1.20', '0.012 USD', '$1.20')
    fireEvent.click(button('Custom amounts'))
    expect(field('Expected').value).toBe('1.20')
    fireEvent.click(radio('2027-04'))
    expect(field('Raw').value).toBe('1.20')
  })

  it.each([
    ['Precision stress test', '999999999999.999998', '999999999999.999999', false, 'Mismatch',
      ['$999,999,999,999.999999', '999999999999.999998 USD', '$999,999,999,999.999998', '$0.000001']],
    ['Trailing zeros', '0.2900', '29.000000', true, 'Match', ['$29.00', '0.2900 USD', '$29.00']],
    ['One millionth', '0.000001', '0', false, 'Mismatch', ['$0.00', '0.000001 USD', '$0.000001', '$0.000001']],
    ['Too many decimals', '0.0000001', '10', false, 'Check input', []],
  ] as const)('loads %s into the selected API and sets its own workaround', (
    name, raw, expected, enabled, status, amounts,
  ) => {
    render(<MoneyDemo />)
    fireEvent.click(radio('2027-04'))
    fireEvent.click(radio('JPY'))
    if (enabled) fireEvent.click(workaround())
    fireEvent.click(button('Custom amounts'))
    fireEvent.click(button(name))
    expect(workaround().getAttribute('aria-checked')).toBe(String(enabled))
    expect(radio('USD').checked && radio('2027-04').checked).toBe(true)
    expect(button(name).getAttribute('aria-current')).toBe('true')
    expect(field('Raw').value).toBe(raw)
    expect(field('Expected').value).toBe(expected)
    expectReading(status, ...amounts)
    fireEvent.click(radio('2027-01'))
    expect(field('Raw').value).toBe('0.1')
  })

  it('shows a rounded false match without changing the exact verdict or exported gap', () => {
    render(<MoneyDemo />)
    expect(precisionPanel()).toBeNull()
    fireEvent.click(button('Custom amounts'))
    fireEvent.click(button('Precision stress test'))
    expectComparison('Match', 'Mismatch', '1,000,000,000,000')
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: /Download regression report/ })
    expect(JSON.parse(decodeURIComponent(link.href.split(',')[1]!))).toMatchObject({
      match: false, interpretedAmount: '999999999999.999998', absoluteDifference: '0.000001',
    })
    fireEvent.click(workaround())
    expect(precisionPanel()).toBeNull()
    fireEvent.click(workaround())
    edit('Raw', '999999999999.999999')
    expect(precisionPanel()).toBeNull()
    expectReading('Match', '$999,999,999,999.999999', '999999999999.999999 USD', '$999,999,999,999.999999')
  })

  it('also explains a false mismatch after scaling and clears the comparison on invalid input', () => {
    render(<MoneyDemo />)
    fireEvent.click(button('Custom amounts'))
    edit('Raw', '0.29')
    edit('Expected', '29')
    expectComparison('Mismatch', 'Match', '28.999999999999996')
    expectReading('Match', '$29.00', '0.29 USD', '$29.00')
    edit('Expected', '')
    expect(precisionPanel()).toBeNull()
    expectReading('Check input')
  })

  it('pauses on a multiline paste or missing expectation and resumes only when both are fixed', async () => {
    const user = userEvent.setup()
    render(<MoneyDemo />)
    await user.click(button('Custom amounts'))
    await user.clear(field('Raw'))
    await user.paste('1\r\n2')
    expect(field('Raw').value).toBe('1↵2')
    expect(field('Raw').getAttribute('aria-invalid')).toBe('true')
    await user.clear(field('Expected'))
    expect(field('Expected').getAttribute('aria-invalid')).toBe('true')
    expectReading('Check input')
    edit('Raw', '0')
    expectReading('Check input')
    edit('Expected', '0')
    expectReading('Match', '$0.00', '0 USD', '$0.00')
  })
})

it.each([
  ['Bundle', '2027-01', ['[]'], '$0.00'],
  ['Bundle', '2027-04', ['["3.00","2.00"]'], '$5.00'],
  ['Split cart line', '2027-01', ['["6.00"]', '["6.00"]'], '$12.00'],
  ['Split cart line', '2027-04', ['["6.00"]', '[]'], '$6.00'],
] as const)('shows the exact %s allocations by line and total for %s', (title, version, lines, total) => {
  render(<AllocationExamples />)
  const table = within(screen.getByRole('table', { name: title + ' amounts in USD' }))
  const row = within(table.getByRole('rowheader', { name: version }).closest('tr')!)
  expect(row.getAllByRole('code').map(line => line.textContent)).toEqual(lines)
  expect(row.getAllByRole('cell')[1]?.textContent).toBe(total)
})

it.each(['Bundle', 'Split cart line'])('shows and hides the same %s JSON that downloads', title => {
  render(<AllocationExamples />)
  const card = within(screen.getByRole('article', { name: title }))
  const toggle = card.getByLabelText('View JSON for ' + title)
  const download = card.getByRole<HTMLAnchorElement>('link', { name: 'Download JSON for ' + title })
  fireEvent.click(toggle)
  expect(toggle.closest('details')?.open).toBe(true)
  expect(card.getByRole('region').textContent).toBe(decodeURIComponent(download.href.split(',')[1]!))
  fireEvent.click(toggle)
  expect(toggle.closest('details')?.open).toBe(false)
})

describe('one-click regression report', () => {
  function report() {
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: /Download regression report/ })
    const prefix = 'data:application/json;charset=utf-8,'
    expect(link.href.startsWith(prefix)).toBe(true)
    const data = JSON.parse(decodeURIComponent(link.href.slice(prefix.length)))
    expect(link.download).toBe(`synthetic-regression-${data.apiVersion}-${data.currency}.json`)
    return data
  }

  it('exports the current API, reading and exact gap, then restores the original file on Reset', () => {
    render(<MoneyDemo />)
    const original = report()
    expect(original).toEqual({
      schemaVersion: 1, synthetic: true, description: expect.stringContaining('No customer is charged'),
      apiVersion: '2027-01', currency: 'USD', workaroundX100: true,
      rawAmount: '0.1', expectedAmount: '10.00', interpretedAmount: '10.00', absoluteDifference: '0.00', match: true,
    })
    fireEvent.click(radio('2027-04'))
    expect(report()).toEqual({
      ...original, apiVersion: '2027-04', rawAmount: '10.0',
      interpretedAmount: '1000.00', absoluteDifference: '990.00', match: false,
    })
    fireEvent.click(workaround())
    expect(report()).toEqual({ ...original, apiVersion: '2027-04', rawAmount: '10.0', workaroundX100: false })
    fireEvent.click(radio('JPY'))
    expect(report()).toEqual({
      ...original, apiVersion: '2027-04', currency: 'JPY', workaroundX100: false,
      rawAmount: '1000', expectedAmount: '1000', interpretedAmount: '1000', absoluteDifference: '0',
    })
    fireEvent.click(button('Reset'))
    expect(report()).toEqual(original)
  })

  it('preserves a millionth of a yen on screen, in the report and on manual replay', () => {
    render(<MoneyDemo />)
    fireEvent.click(radio('2027-04'))
    fireEvent.click(radio('JPY'))
    fireEvent.click(workaround())
    fireEvent.click(button('Custom amounts'))
    edit('Raw', '12.000001')
    edit('Expected', '12')
    expectReading('Mismatch', '¥12', '12.000001 JPY', '¥12.000001', '¥0.000001')
    const saved = report()
    expect(saved).toMatchObject({
      apiVersion: '2027-04', currency: 'JPY', workaroundX100: false,
      rawAmount: '12.000001', expectedAmount: '12', interpretedAmount: '12.000001',
      absoluteDifference: '0.000001', match: false,
    })

    fireEvent.click(button('Reset'))
    fireEvent.click(radio(saved.apiVersion))
    fireEvent.click(radio(saved.currency))
    if (workaround().getAttribute('aria-checked') !== String(saved.workaroundX100)) fireEvent.click(workaround())
    fireEvent.click(button('Custom amounts'))
    edit('Raw', saved.rawAmount)
    edit('Expected', saved.expectedAmount)
    expectReading('Mismatch', '¥12', '12.000001 JPY', '¥12.000001', '¥0.000001')
    expect(report()).toEqual(saved)
  })

  it('retains typed zeros, the smallest gap and every digit of the largest product', () => {
    render(<MoneyDemo />)
    fireEvent.click(button('Custom amounts'))
    fireEvent.click(button('Trailing zeros'))
    expect(report()).toMatchObject({
      rawAmount: '0.2900', expectedAmount: '29.000000', interpretedAmount: '29.00',
      workaroundX100: true, absoluteDifference: '0.00', match: true,
    })
    fireEvent.click(button('Precision stress test'))
    expect(report()).toMatchObject({
      rawAmount: '999999999999.999998', expectedAmount: '999999999999.999999',
      interpretedAmount: '999999999999.999998', workaroundX100: false, absoluteDifference: '0.000001', match: false,
    })
    edit('Raw', '999999999999.999999')
    fireEvent.click(workaround())
    expect(report()).toMatchObject({
      interpretedAmount: '99999999999999.9999', absoluteDifference: '98999999999999.999901', match: false,
    })
  })

  it('removes the previous download when either field is invalid and restores it on correction', () => {
    render(<MoneyDemo />)
    fireEvent.click(button('Custom amounts'))
    const valid = report()
    for (const name of ['Raw', 'Expected'] as const) {
      const previous = field(name).value
      for (const invalid of ['', '1e2', '0.0000001', '1000000000000']) {
        edit(name, invalid)
        expect(screen.queryByRole('link')).toBeNull()
        expect(screen.getByRole<HTMLButtonElement>('button', { name: /Download regression report/ }).disabled).toBe(true)
      }
      edit(name, previous)
      expect(report()).toEqual(valid)
    }
  })
})
