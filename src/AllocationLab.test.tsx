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
