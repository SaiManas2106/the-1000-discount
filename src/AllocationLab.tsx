import { useEffect, useState } from 'react'
import { CheckCircle2, CircleX, FileCode2, RotateCcw } from 'lucide-react'
import { allocationCheck, type AllocationReport } from './allocationCheck'
import { AmountField } from './AmountField'
import { ReadingStatus } from './ReadingStatus'
import { ReportDownload } from './ReportDownload'
import testSource from './examples/checkAllocations.test.ts?raw'
import './allocationLab.css'

const testHref = 'data:text/plain;charset=utf-8,' + encodeURIComponent(testSource)
const names = { bundle: 'Bundle', 'split-a': 'Split A', 'split-b': 'Split B' }
const sectionId = 'when-correct-totals-lie'

// The report already holds exact decimal text, including signs and 13-digit totals.
function dollars(value: string) {
  const sign = /^[+-]/.test(value) ? value[0] : ''
  const digits = value.slice(sign ? 1 : 0)
  return sign + '$' + digits.replace(/\B(?=(\d{3})+\.)/g, ',')
}

function Verdict({ label, pass }: { label: string; pass: boolean }) {
  const Icon = pass ? CheckCircle2 : CircleX
  return (
    <div className={pass ? 'passes' : 'fails'}>
      {label}
      <strong><Icon size={18} aria-hidden />{pass ? 'Pass' : 'Fail'}</strong>
    </div>
  )
}

function Results({ report }: { report: AllocationReport }) {
  const old = report['2027-01']
  const corrected = report['2027-04']
  const split = dollars(report.generator.splitAmount)
  const rows = old.lines.map(line => ({
    name: names[line.id], expected: report.expectedByLine[line.id], old: line.amount,
    error: line.difference, corrected: corrected.lines.find(item => item.id === line.id)!.amount,
  }))
  rows.push({
    name: 'Total', expected: report.expectedTotal, old: old.total,
    error: old.difference, corrected: corrected.total,
  })
  const wide = rows.some(row => dollars(row.expected).length > 12)

  return (
    <div className="allocation-results">
      <h3>2027-01 checks</h3>
      <div className="allocation-verdicts">
        <Verdict label="Total only" pass={old.totalMatches} />
        <Verdict label="By line" pass={old.linesMatch} />
      </div>
      <table className={wide ? 'wide-amounts' : ''} aria-label="Synthetic USD allocations by line">
        <thead>
          <tr><th scope="col">Line</th><th scope="col">Expected</th><th scope="col">2027-01</th>
            <th scope="col">Old error</th><th scope="col">2027-04</th></tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              <td data-label="Expected">{dollars(row.expected)}</td>
              <td data-label="2027-01">{dollars(row.old)}</td>
              <td data-label="Old error" className={row.error === '0.00' ? '' : 'line-error'}>{dollars(row.error)}</td>
              <td data-label="2027-04">{dollars(row.corrected)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="allocation-insight">
        {old.totalMatches
          ? <>The missing {split} on the bundle cancels the extra {split} on split B. A total-only test misses both errors.</>
          : <>The split stays at {split}. The old total now falls short by $0.000001, and both line errors remain.</>}
        {' '}{corrected.linesMatch ? '2027-04 matches every expected line.' : 'Check the 2027-04 lines.'}
      </p>
    </div>
  )
}

export function AllocationLab() {
  const [a, setA] = useState('3.00')
  const [b, setB] = useState('2.00')
  const [broken, setBroken] = useState(false)
  const { report, errors } = allocationCheck(a, b, broken)
  const increased = report?.generator.increasedComponent
  const hint = errors.sum ? 'component-sum component-format' : 'component-format'
  const old = report?.['2027-01']
  const summary = report && old
    ? `2027-01 total ${dollars(old.total)}. Total check ${old.totalMatches ? 'passes' : 'fails by $0.000001'}. Bundle and split B fail. 2027-04 total ${dollars(report['2027-04'].total)}. Line check ${report['2027-04'].linesMatch ? 'passes' : 'fails'}.`
    : [errors.a, errors.b, errors.sum].filter(Boolean).join(' ')

  // The fragment can arrive before React has mounted the section.
  useEffect(() => {
    if (window.location.hash === '#' + sectionId) document.getElementById(sectionId)?.scrollIntoView()
  }, [])

  function reset() {
    setA('3.00')
    setB('2.00')
    setBroken(false)
  }

  return (
    <section className="allocation-lab" id={sectionId} tabIndex={-1} aria-labelledby="allocation-lab-title">
      <div className="allocation-heading">
        <h2 id="allocation-lab-title">When correct totals lie</h2>
        <button type="button" className="reset" onClick={reset}><RotateCcw size={16} aria-hidden />Reset cart</button>
      </div>
      <p>Combine the two defects in a separate synthetic USD cart. Can two wrong lines add up to the right total?</p>
      <div className="allocation-case">
        <div className="allocation-controls">
          <h3>Build a counterexample</h3>
          <p>The split discount starts at the sum of the two bundle components. Only split A should receive it.</p>
          <div className="fields">
            <AmountField name="component-a" label="Component A" text={a} error={errors.a} hintId={hint} onChange={setA} />
            <AmountField name="component-b" label="Component B" text={b} error={errors.b} hintId={hint} onChange={setB} />
          </div>
          {errors.sum && <p className="error" id="component-sum">{errors.sum}</p>}
          <p id="component-format">Use 1–12 digits and up to 6 decimal places. No signs or extra leading zeros. The sum must be positive and fit the same limit.</p>
          <div className="split-value">Split discount <strong>{report ? dollars(report.generator.splitAmount) : '—'}</strong></div>
          <div className="allocation-modes" role="group" aria-label="Allocation experiment">
            <button type="button" aria-pressed={!broken} onClick={() => setBroken(false)}>Generate hidden failure</button>
            <button type="button" aria-pressed={broken} onClick={() => setBroken(true)}>Break cancellation by $0.000001</button>
          </div>
          {increased && <p>Added $0.000001 to component {increased === 'component-b' ? 'B' : 'A'} after setting the split. Original inputs stay above.</p>}
        </div>
        <div className="allocation-output">
          {report ? <Results report={report} /> : <p className="allocation-paused">Check the components to compare lines and download the cart.</p>}
          <ReadingStatus summary={summary} />
        </div>
      </div>
      <div className="allocation-downloads">
        <div>
          <strong>Replay this cart in Vitest</strong>
          <p>Save both files together in a Vitest project. Keep the filenames unchanged.</p>
        </div>
        <ReportDownload label="Download cart" filename="synthetic-allocation-check.json" report={report} />
        <a className="report" download="checkAllocations.test.ts" href={testHref}>
          <FileCode2 size={17} aria-hidden />Download Vitest example <span>TS</span>
        </a>
      </div>
    </section>
  )
}
