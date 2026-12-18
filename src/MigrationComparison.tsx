import { Check, ChevronDown, CircleAlert, GitCompareArrows } from 'lucide-react'
import { AmountField } from './AmountField'
import { ReportDownload } from './ReportDownload'
import { compareMigration, type Amounts, type Comparison } from './migration'
import { formatMoney, type Currency } from './money'
import { migrationReport } from './report'
import './migration.css'

type Props = {
  open: boolean
  onToggle: () => void
  currency: Currency
  onCurrency: (currency: Currency) => void
  amounts: Amounts
  edits: Partial<Amounts>
  onEdit: (changes: Partial<Amounts>) => void
}

export function MigrationComparison({ open, onToggle, ...inputs }: Props) {
  return (
    <section className="migration" aria-labelledby="migration-title">
      <h2>
        <button id="migration-toggle" type="button" aria-expanded={open} aria-controls="migration-body"
          onClick={event => {
            const panel = event.currentTarget.closest('section')
            onToggle()
            if (!open && panel) requestAnimationFrame(() => {
              if (panel.getBoundingClientRect().bottom > window.innerHeight) panel.scrollIntoView({ block: 'start' })
            })
          }}>
          <GitCompareArrows aria-hidden />
          <span id="migration-title">Migration comparison</span>
          <span className="migration-subtitle">Both APIs · ×100 on and off</span>
          <ChevronDown size={20} aria-hidden />
        </button>
      </h2>
      <div id="migration-body" hidden={!open}>
        {open && <ComparisonBody {...inputs} />}
      </div>
    </section>
  )
}

const fields = [
  ['2027-01', '2027-01 raw input'],
  ['2027-04', '2027-04 raw input'],
  ['expected', 'Expected amount'],
] as const

function ComparisonBody({ currency, onCurrency, amounts, edits, onEdit }: Omit<Props, 'open' | 'onToggle'>) {
  const result = compareMigration(currency, amounts)
  return (
    <>
      <p className="migration-intro">Compare two synthetic inputs against one expected amount. Edits also update the walkthrough.</p>
      <div className="fields migration-fields">
        <div>
          <label htmlFor="migration-currency">Currency</label>
          <select id="migration-currency" value={currency}
            onChange={event => onCurrency(event.target.value === 'JPY' ? 'JPY' : 'USD')}>
            <option>USD</option>
            <option>JPY</option>
          </select>
        </div>
        {fields.map(([key, label]) => (
          <AmountField key={key} name={'migration-' + key} label={label} text={amounts[key]}
            hintId="migration-format" origin={edits[key] === undefined ? 'Sample' : 'Custom'}
            error={result.ok ? undefined : result.errors[key]} onChange={text => onEdit({ [key]: text })} />
        ))}
      </div>
      <p id="migration-format">Use 0 to 999999999999.999999 with up to 6 decimals. Use a dot, no signs, spaces, commas or leading zeros.</p>
      {result.ok && <Results comparison={result} />}
      <div className="migration-footer">
        <p aria-live="polite" aria-atomic="true" className={result.ok ? '' : 'paused'}>
          {result.ok ? conclusion(result) : 'Comparison paused. Correct the marked inputs to compare all four scenarios.'}
        </p>
        <ReportDownload label="Download migration report" filename={`synthetic-migration-${currency}.json`}
          report={result.ok ? migrationReport(result) : null} />
      </div>
    </>
  )
}

type ValidComparison = Extract<Comparison, { ok: true }>

function conclusion({ rows }: ValidComparison) {
  const matches = rows.filter(row => row.reading.match)
  if (matches.length === 4) return 'All four scenarios match. Zero gives the same reading with ×100 on or off.'
  if (matches.length === 0) return 'No scenario matches. Check both raw inputs and the expected amount.'
  if (matches.length === 1) return `Only the “${matches[0]?.scenario}” scenario matches.`
  if (matches.length === 2 && rows[0]?.reading.match && rows[3]?.reading.match) {
    return 'Both changes must happen together to keep this amount correct.'
  }
  return `${matches.length} of 4 scenarios match the expected amount.`
}

function Results({ comparison }: { comparison: ValidComparison }) {
  const { currency, rows } = comparison
  return (
    <table className="scenarios" aria-label={'Synthetic migration scenarios in ' + currency}>
      <thead>
        <tr>
          <th scope="col">Scenario</th>
          <th scope="col">Raw input</th>
          <th scope="col">Interpreted amount</th>
          <th scope="col">Absolute difference</th>
          <th scope="col">Result</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ scenario, apiVersion, reading }) => (
          <tr key={scenario}>
            <th scope="row">{scenario} <small>{apiVersion} · ×100 {reading.workaround ? 'on' : 'off'}</small></th>
            <td data-label="Raw input">{reading.raw}</td>
            <td data-label="Interpreted amount">{formatMoney(reading.interpreted, currency)}</td>
            <td data-label="Absolute difference">{formatMoney(reading.difference, currency)}</td>
            <td>
              <span className={reading.match ? 'badge match' : 'badge mismatch'}>
                {reading.match ? <Check aria-hidden /> : <CircleAlert aria-hidden />}
                {reading.match ? 'Match' : 'Mismatch'}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
