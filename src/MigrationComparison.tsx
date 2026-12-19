import { Check, ChevronDown, CircleAlert, GitCompareArrows } from 'lucide-react'
import { AmountField } from './AmountField'
import { ReportDownload } from './ReportDownload'
import { migrationPresets } from './examples/migrations'
import { compareMigration, type Amounts, type Comparison, type InputOrigin, type InputOrigins } from './migration'
import { formatMoney, type Currency } from './money'
import { migrationReport } from './report'
import './migration.css'

type Props = {
  open: boolean
  onToggle: () => void
  currency: Currency
  onCurrency: (currency: Currency) => void
  amounts: Amounts
  origins: InputOrigins
  onEdit: (changes: Partial<Amounts>, origin?: InputOrigin) => void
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

const originLabels = { sample: 'Sample', manual: 'Manual', preset: 'Preset' }

const fields = [
  ['2027-01', '2027-01 raw input'],
  ['2027-04', '2027-04 raw input'],
  ['expected', 'Expected amount'],
] as const

function ComparisonBody({ currency, onCurrency, amounts, origins, onEdit }: Omit<Props, 'open' | 'onToggle'>) {
  const result = compareMigration(currency, amounts)
  const active = migrationPresets.find(preset => fields.every(([key]) => {
    const origin = origins[key]
    return origin.source === 'preset' && origin.preset === preset.label
  }))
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
            hintId="migration-format" origin={originLabels[origins[key].source]}
            error={result.ok ? undefined : result.errors[key]} onChange={text => onEdit({ [key]: text })} />
        ))}
      </div>
      <p id="migration-format">Use 0 to 999999999999.999999 with up to 6 decimals. Use a dot, no signs, spaces, commas or leading zeros.</p>
      <fieldset className="presets migration-presets">
        <legend>Synthetic {currency} cases · replace all three amounts</legend>
        <div>
          {migrationPresets.map(preset => (
            <button type="button" key={preset.label} aria-current={active === preset}
              onClick={() => onEdit(preset.amounts, { source: 'preset', preset: preset.label })}>
              {preset.label}
            </button>
          ))}
        </div>
        <p aria-live="polite">{active?.hint}</p>
      </fieldset>
      {result.ok && <Results comparison={result} />}
      <div className="migration-footer">
        <p aria-live="polite" aria-atomic="true" className={result.ok ? '' : 'paused'}>
          {result.ok ? result.explanation : 'Comparison paused. Correct the marked inputs to compare all four scenarios.'}
        </p>
        <ReportDownload label="Download migration report" filename={`synthetic-migration-${currency}.json`}
          report={result.ok ? migrationReport(result, origins) : null} />
      </div>
    </>
  )
}

type ValidComparison = Extract<Comparison, { ok: true }>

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
