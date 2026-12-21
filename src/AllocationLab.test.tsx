// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it } from 'vitest'
import { AllocationLab } from './AllocationLab'
import { MoneyDemo } from './MoneyDemo'
import sample from './examples/synthetic-allocation-check.json'

afterEach(cleanup)

const lab = () => within(screen.getByRole('region', { name: 'When correct totals lie' }))
const input = (name: string) => lab().getByRole<HTMLInputElement>('textbox', { name })
const change = (name: string, value: string) => fireEvent.input(input(name), { target: { value } })
const button = (name: string) => lab().getByRole('button', { name })

function file(name: RegExp, filename: string) {
  const link = lab().getByRole<HTMLAnchorElement>('link', { name })
  expect(link.download).toBe(filename)
  return decodeURIComponent(link.href.slice(link.href.indexOf(',') + 1))
}

function cart() {
  return JSON.parse(file(/Download cart/, 'synthetic-allocation-check.json'))
}

function rows() {
  const table = lab().getByRole('table', { name: 'Synthetic USD allocations by line' })
  return within(table).getAllByRole('row').map(row => Array.from(row.children, cell => cell.textContent))
}

it('shows which lines disagree and ships the exact JSON and tested standalone source', () => {
  render(<AllocationLab />)
  expect(lab().getByText('Total only').textContent).toBe('Total onlyPass')
  expect(lab().getByText('By line').textContent).toBe('By lineFail')
  expect(rows()).toEqual([
    ['Line', 'Expected', '2027-01', 'Old error', '2027-04'],
    ['Bundle', '$5.00', '$0.00', '-$5.00', '$5.00'],
    ['Split A', '$5.00', '$5.00', '$0.00', '$5.00'],
    ['Split B', '$0.00', '$5.00', '+$5.00', '$0.00'],
    ['Total', '$10.00', '$10.00', '$0.00', '$10.00'],
  ])
  expect(file(/Download cart/, 'synthetic-allocation-check.json')).toBe(JSON.stringify(sample, null, 2) + '\n')
  expect(file(/Download Vitest example/, 'checkAllocations.test.ts'))
    .toBe(readFileSync('src/examples/checkAllocations.test.ts', 'utf8'))
})

it('breaks and restores the tie by keyboard while keeping the original inputs and split', async () => {
  const user = userEvent.setup()
  render(<AllocationLab />)
  const generate = button('Generate hidden failure')
  const perturb = button('Break cancellation by $0.000001')
  generate.focus()
  await user.tab()
  expect(document.activeElement).toBe(perturb)
  await user.keyboard('[Enter]')
  expect(perturb.getAttribute('aria-pressed')).toBe('true')
  expect(lab().getByText('Total only').textContent).toBe('Total onlyFail')
  expect(lab().getByText('By line').textContent).toBe('By lineFail')
  expect(rows().at(-1)).toEqual(['Total', '$10.000001', '$10.00', '-$0.000001', '$10.000001'])
  expect(cart().generator).toEqual({ ...sample.generator, increasedComponent: 'component-b' })
  expect(input('Component B').value).toBe('2.00')
  await user.tab({ shift: true })
  await user.keyboard('[Space]')
  expect(generate.getAttribute('aria-pressed')).toBe('true')
  expect(cart()).toEqual(sample)
})

it('removes stale results and blocks the cart download until both edits and their sum are valid', () => {
  render(<AllocationLab />)
  change('Component A', '0')
  for (const bad of ['', '00', '0.0000001', '1e2', '0']) {
    change('Component B', bad)
    expect(lab().queryByRole('table')).toBeNull()
    expect(lab().queryByRole('link', { name: /Download cart/ })).toBeNull()
    expect(lab().getByRole<HTMLButtonElement>('button', { name: /Download cart/ }).disabled).toBe(true)
  }
  expect(lab().getByText(/Zero cannot hide/)).toBeTruthy()
  change('Component A', '0.000001')
  change('Component B', '999999999999.999999')
  expect(lab().getByText(/split would exceed/)).toBeTruthy()
  expect(lab().queryByRole('table')).toBeNull()
  fireEvent.click(button('Break cancellation by $0.000001'))
  change('Component A', '0')
  expect(cart().generator.increasedComponent).toBe('component-a')
  expect(rows().at(-1)).toEqual([
    'Total', '$1,999,999,999,999.999999', '$1,999,999,999,999.999998', '-$0.000001', '$1,999,999,999,999.999999',
  ])
})

it('keeps edited cart downloads and reset independent of the money walkthrough', () => {
  render(<><MoneyDemo /><AllocationLab /></>)
  const receipt = screen.getByRole('region', { name: 'Function readout' })
  const before = receipt.textContent
  change('Component A', '7.5000')
  change('Component B', '2.50')
  expect(cart().expectedTotal).toBe('20.00')
  expect(cart().generator.componentA).toBe('7.5000')
  fireEvent.click(button('Break cancellation by $0.000001'))
  expect(cart().expectedTotal).toBe('20.000001')
  fireEvent.click(button('Reset cart'))
  expect(cart()).toEqual(sample)
  expect(receipt.textContent).toBe(before)
})

function choose(label: string, value: string) {
  fireEvent.change(lab().getByRole('combobox', { name: label }), { target: { value } })
}

function openEditor() {
  render(<AllocationLab />)
  fireEvent.click(button('Edit individual allocations'))
}

it('exposes an ID-only failure by keyboard and exports the same explanation and edits', async () => {
  const user = userEvent.setup()
  render(<AllocationLab />)
  button('Edit individual allocations').focus()
  await user.keyboard('[Enter]')
  const swap = button('Swap A and B')
  swap.focus()
  await user.keyboard('[Space]')
  expect(lab().getByText('Total only').textContent).toBe('Total onlyPass')
  expect(lab().getByText('By line').textContent).toBe('By linePass')
  expect(lab().getByText('By ID').textContent).toBe('By IDFail')
  const after = cart()['2027-04']
  expect(after.edits).toEqual([
    { lineId: 'bundle', allocationId: 'component-a', amount: '2.00' },
    { lineId: 'bundle', allocationId: 'component-b', amount: '3.00' },
  ])
  expect(after.explanation).toContain('Component B shows $3.00 instead of $2.00')
  expect(lab().getByText(after.explanation)).toBeTruthy()
  expect((await lab().findByText('2027-04 total $10.00. ' + after.explanation)).getAttribute('role')).toBe('status')
  change('Component A', '3.00000')
  expect(lab().getByRole<HTMLButtonElement>('button', { name: 'Swap A and B' }).disabled).toBe(true)
})

it('preserves manual amounts across versions and lines and restores only the requested API', () => {
  openEditor()
  change('Component A', '3.000001')
  choose('API version', '2027-01')
  fireEvent.click(button('Use expected'))
  expect(cart()['2027-01'].allocationsMatch).toBe(true)
  expect(cart()['2027-04'].difference).toBe('+0.000001')
  choose('Cart line', 'split-a')
  change('Offer', '4.7500')
  const before = cart()['2027-01']
  expect(before.explanation).toContain('Split A is $0.25 short')
  expect(before.edits).toContainEqual({ lineId: 'split-a', allocationId: 'offer', amount: '4.7500' })
  choose('API version', '2027-04')
  choose('Cart line', 'bundle')
  expect(input('Component A').value).toBe('3.000001')
  fireEvent.click(button('Restore API'))
  expect(cart()['2027-04']).toEqual(sample['2027-04'])
  expect(cart()['2027-01']).toEqual(before)
  fireEvent.click(button('Reset cart'))
  expect(cart()).toEqual(sample)
  expect(button('Generator').getAttribute('aria-pressed')).toBe('true')
})

it('requires explicit amounts, recovers hidden errors, and distinguishes adding zero from removal', () => {
  openEditor()
  choose('Cart line', 'split-b')
  fireEvent.click(button('Add Offer'))
  expect(input('Offer').value).toBe('')
  expect(input('Offer').getAttribute('aria-invalid')).toBe('true')
  expect(lab().queryByRole('table')).toBeNull()
  choose('API version', '2027-01')
  expect(lab().queryByRole('link', { name: /Download cart/ })).toBeNull()
  fireEvent.click(button('Fix 2027-04 · Split B · Offer'))
  expect(input('Offer').value).toBe('')
  change('Offer', '1e-2')
  expect(lab().queryByRole('table')).toBeNull()
  change('Offer', '0')
  const added = cart()['2027-04']
  expect(added.issues).toEqual([
    { lineId: 'split-b', allocationId: 'offer', kind: 'unexpected', expected: null, actual: '0.00' },
  ])
  expect(added.totalMatches && added.linesMatch).toBe(true)
  expect(added.allocationsMatch).toBe(false)
  fireEvent.click(button('Remove Offer'))
  expect(cart()['2027-04'].edits[0].amount).toBeNull()
  expect(cart()['2027-04'].allocationsMatch).toBe(true)
  expect(lab().queryByText(/unexpected \$0.00/)).toBeNull()
})

it('keeps the original generator independent while retaining manual readings until reset', () => {
  openEditor()
  change('Component A', '7.0000')
  expect(cart().expectedTotal).toBe('10.00')
  expect(cart()['2027-04'].total).toBe('14.00')
  fireEvent.click(button('Generator'))
  expect(cart()).toEqual(sample)
  change('Component A', '7')
  fireEvent.click(button('Edit individual allocations'))
  expect(input('Component A').value).toBe('7.0000')
  expect(cart().expectedTotal).toBe('18.00')
  expect(cart()['2027-04'].allocationsMatch).toBe(true)
  expect(cart()['2027-04'].edits).toHaveLength(1)
})
