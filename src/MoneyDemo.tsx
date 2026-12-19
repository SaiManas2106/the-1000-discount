import { useRef, useState, type Ref } from 'react'
import {
  Check, ChevronDown, CircleAlert, Info, PencilLine, RotateCcw, SlidersHorizontal, Terminal,
} from 'lucide-react'
import { AmountField } from './AmountField'
import { MigrationComparison } from './MigrationComparison'
import { PrecisionComparison } from './PrecisionComparison'
import { ReportDownload } from './ReportDownload'
import type { Amounts, InputOrigin, InputOrigins } from './migration'
import { customPresets } from './examples/custom'
import { example, formatMoney, interpret, type Currency, type Reading, type Version } from './money'
import { regressionReport } from './report'

type Edits = Partial<Record<keyof Amounts, { text: string; origin: InputOrigin }>>
type Draft = Record<Currency, Edits>
const sampleOrigin = { source: 'sample' } as const

export function MoneyDemo() {
  const [version, setVersion] = useState<Version>('2027-01')
  const [currency, setCurrency] = useState<Currency>('USD')
  const [workaround, setWorkaround] = useState(true)
  const [draft, setDraft] = useState<Draft>({ USD: {}, JPY: {} })
  const [customOpen, setCustomOpen] = useState(false)
  const [comparisonOpen, setComparisonOpen] = useState(false)
  const reportArea = useRef<HTMLDivElement>(null)

  function reset() {
    setVersion('2027-01')
    setCurrency('USD')
    setWorkaround(true)
    setDraft({ USD: {}, JPY: {} })
    setCustomOpen(false)
    setComparisonOpen(false)
  }

  const sample = example(currency, version)
  const edits = draft[currency]
  const amounts: Amounts = {
    '2027-01': edits['2027-01']?.text ?? example(currency, '2027-01').value.amount,
    '2027-04': edits['2027-04']?.text ?? example(currency, '2027-04').value.amount,
    expected: edits.expected?.text ?? sample.expected,
  }
  const origins: InputOrigins = {
    '2027-01': edits['2027-01']?.origin ?? sampleOrigin,
    '2027-04': edits['2027-04']?.origin ?? sampleOrigin,
    expected: edits.expected?.origin ?? sampleOrigin,
  }
  const raw = amounts[version]
  const expected = amounts.expected
  const reading = interpret({ ...sample.value, amount: raw }, expected, workaround)
  const rawOrigin = origins[version]
  const activePreset = rawOrigin.source === 'preset' && origins.expected.source === 'preset'
    && rawOrigin.preset === origins.expected.preset ? rawOrigin.preset : undefined

  function edit(code: Currency, changes: Partial<Amounts>, origin: InputOrigin = { source: 'manual' }) {
    // A retyped sample still came from the editor. Record its origin with its value.
    const updates: Edits = {}
    for (const key of ['2027-01', '2027-04', 'expected'] as const) {
      const text = changes[key]
      if (text !== undefined) updates[key] = { text, origin }
    }
    setDraft(previous => ({ ...previous, [code]: { ...previous[code], ...updates } }))
  }

  function loadPreset(preset: typeof customPresets[number], button: HTMLButtonElement) {
    setCurrency('USD')
    setWorkaround(preset.workaround)
    edit('USD', { [version]: preset.raw, expected: preset.expected }, { source: 'preset', preset: preset.label })

    // Reveal the receipt and its download, keeping keyboard focus visible on short screens.
    requestAnimationFrame(() => {
      if (!reportArea.current) return
      const overflow = reportArea.current.getBoundingClientRect().bottom - window.innerHeight + 16
      const room = button.matches(':focus-visible') ? button.getBoundingClientRect().top - 16 : overflow
      const distance = Math.min(overflow, room)
      if (distance > 0) window.scrollBy(0, distance)
    })
  }

  return (
    <>
      <section className="demo" aria-label="Synthetic fixed-amount discount">
        <div className="controls">
          <div className="panel-title">
            <h2><SlidersHorizontal aria-hidden /> Test controls</h2>
            <button type="button" className="reset" onClick={reset}>
              <RotateCcw size={16} aria-hidden /> Reset
            </button>
          </div>
          <fieldset>
            <legend>API version</legend>
            <div className="choices versions">
              {(['2027-01', '2027-04'] as const).map(api => (
                <label key={api}>
                  <input type="radio" name="version" value={api}
                    checked={version === api} onChange={() => setVersion(api)} />
                  <span>{api}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Currency</legend>
            <div className="choices currencies">
              {(['USD', 'JPY'] as const).map(code => (
                <label key={code}>
                  <input type="radio" name="currency" value={code}
                    checked={currency === code} onChange={() => setCurrency(code)} />
                  <span><b aria-hidden>{code === 'USD' ? '$' : '¥'}</b> {code}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="button" role="switch" aria-checked={workaround} className="workaround"
            onClick={() => setWorkaround(!workaround)}>
            Old ×100 workaround
            <span aria-hidden>{workaround ? 'On' : 'Off'}<i /></span>
          </button>
          <button type="button" aria-expanded={customOpen} aria-controls="custom" className="custom-toggle"
            onClick={() => setCustomOpen(!customOpen)}>
            <PencilLine size={17} aria-hidden /> Custom amounts <ChevronDown size={18} aria-hidden />
          </button>
          <div id="custom" hidden={!customOpen}>
            {customOpen && (
              <>
                <fieldset className="presets">
                  <legend>Synthetic USD presets</legend>
                  <div>
                    {customPresets.map(preset => (
                      <button key={preset.label} type="button" onClick={event => loadPreset(preset, event.currentTarget)}
                        aria-current={activePreset === preset.label && workaround === preset.workaround}>
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="fields">
                  <AmountField name="raw" label="Raw amount" text={raw}
                    error={reading.ok ? undefined : reading.errors.raw} onChange={text => edit(currency, { [version]: text })} />
                  <AmountField name="expected" label="Expected amount" text={expected}
                    error={reading.ok ? undefined : reading.errors.expected} onChange={text => edit(currency, { expected: text })} />
                </div>
                <p id="format">Enter 0 to 999999999999.999999 with up to 6 decimals. Use a dot, no signs, spaces, commas or leading zeros.</p>
                <p>Presets set the ×100 switch. Both APIs share the expected {currency} amount but keep separate raw inputs. Closing either panel keeps your edits. Reset clears them.</p>
              </>
            )}
          </div>
        </div>
        <Readout ref={reportArea} result={reading} version={version} custom={customOpen || Object.keys(edits).length > 0} />
      </section>
      <p className="notice">
        <Info size={18} aria-hidden />
        <span><strong>All examples are synthetic.</strong> Amounts show what the Function reads internally. No customer is charged.</span>
      </p>
      <MigrationComparison open={comparisonOpen} onToggle={() => setComparisonOpen(!comparisonOpen)}
        currency={currency} onCurrency={setCurrency} amounts={amounts} origins={origins}
        onEdit={(changes, origin) => edit(currency, changes, origin)} />
    </>
  )
}

type ReadoutProps = {
  ref: Ref<HTMLDivElement>
  result: Reading
  version: Version
  custom: boolean
}

function Readout({ ref, result, version, custom }: ReadoutProps) {
  const amount = result.ok ? formatMoney(result.interpreted, result.currency) : ''
  const match = result.ok && result.match
  const status = !result.ok ? 'Check input' : match ? 'Match' : 'Mismatch'
  return (
    <div className="readout-area">
      <div className="receipt" role="status" aria-atomic="true">
        <div className="panel-title">
          <h2><Terminal aria-hidden /> Function readout</h2>
          <span className={match ? 'badge match' : 'badge mismatch'}>
            {match ? <Check aria-hidden /> : <CircleAlert aria-hidden />} {status}
          </span>
        </div>
        {result.ok ? (
          <dl>
            <div><dt>Intended amount</dt><dd>{formatMoney(result.intended, result.currency)}</dd></div>
            <div><dt>Raw input</dt><dd>{result.raw} {result.currency}</dd></div>
            <div className="total">
              <dt>Interpreted amount
                <small>{result.raw} {result.workaround ? '× 100' : '× 1'}</small>
              </dt>
              <dd className={match ? '' : 'wrong'} data-long={amount.length > 12}>{amount}</dd>
            </div>
            {custom && !match && (
              <div className="difference">
                <dt>Absolute difference</dt>
                <dd>{formatMoney(result.difference, result.currency)}</dd>
              </div>
            )}
          </dl>
        ) : (
          <div className="invalid">
            <strong>Reading paused</strong>
            {result.errors.raw && <p>Raw amount — {result.errors.raw}</p>}
            {result.errors.expected && <p>Expected amount — {result.errors.expected}</p>}
          </div>
        )}
        {result.ok && <PrecisionComparison reading={result} />}
        <div className="receipt-footer">
          <span className="barcode" aria-hidden />
          <span>Synthetic · {version}</span>
        </div>
      </div>
      <div ref={ref}>
        <ReportDownload label="Download regression report"
          filename={result.ok ? `synthetic-regression-${version}-${result.currency}.json` : ''}
          report={result.ok ? regressionReport(version, result) : null} />
      </div>
    </div>
  )
}
