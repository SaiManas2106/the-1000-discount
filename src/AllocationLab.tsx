import { useEffect, useState } from 'react'
import { FileCode2, RotateCcw } from 'lucide-react'
import { allocationCheck } from './allocationCheck'
import { AllocationEditor } from './AllocationEditor'
import { AllocationResults } from './AllocationResults'
import { allocationNames, lineNames, dollars } from './allocationExplanation'
import type { Edits, LineId } from './allocationEdits'
import type { Version } from './money'
import { AmountField } from './AmountField'
import { ReadingStatus } from './ReadingStatus'
import { ReportDownload } from './ReportDownload'
import testSource from './examples/checkAllocations.test.ts?raw'
import './allocationLab.css'

const testHref = 'data:text/plain;charset=utf-8,' + encodeURIComponent(testSource)
const sectionId = 'when-correct-totals-lie'
const initialEdits: Edits = { '2027-01': [], '2027-04': [] }

export function AllocationLab() {
  const [a, setA] = useState('3.00')
  const [b, setB] = useState('2.00')
  const [broken, setBroken] = useState(false)
  const [editing, setEditing] = useState(false)
  const [version, setVersion] = useState<Version>('2027-04')
  const [line, setLine] = useState<LineId>('bundle')
  const [edits, setEdits] = useState<Edits>(initialEdits)
  const { report, errors, original } = allocationCheck(a, b, broken, editing ? edits : initialEdits)
  const hasDraft = edits['2027-01'].length + edits['2027-04'].length > 0
  const active = editing ? version : '2027-01'
  const increased = report?.generator.increasedComponent
  const hint = errors.sum ? 'component-sum component-format' : 'component-format'
  const summary = report
    ? `${active} total ${dollars(report[active].total)}. ${report[active].explanation}`
    : [...(errors.edits ?? []).map(e => `${e.version} ${lineNames[e.lineId]} ${allocationNames[e.allocationId]}. ${e.message}`),
        errors.a, errors.b, errors.sum].filter(Boolean).join(' ')

  // The fragment can arrive before React has mounted the section.
  useEffect(() => {
    if (window.location.hash === '#' + sectionId) document.getElementById(sectionId)?.scrollIntoView()
  }, [])

  function reset() {
    setA('3.00')
    setB('2.00')
    setBroken(false)
    setEditing(false)
    setVersion('2027-04')
    setLine('bundle')
    setEdits(initialEdits)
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
          <div className="editor-switch" role="group" aria-label="Allocation mode">
            <button type="button" aria-pressed={!editing} onClick={() => setEditing(false)}>Generator</button>
            <button type="button" aria-pressed={editing} disabled={!original} onClick={() => setEditing(true)}>
              Edit individual allocations
            </button>
          </div>
          {editing && original ? (
            <AllocationEditor original={original} version={version} line={line} edits={edits[version]}
              errors={errors.edits ?? []}
              onChange={next => setEdits({ ...edits, [version]: next })}
              onSelect={(api, id) => { setVersion(api); setLine(id) }} />
          ) : (
            <>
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
              {hasDraft && <p className="draft-note">Showing the generated cart. Your manual edits stay saved in the editor and apply there until reset.</p>}
            </>
          )}
        </div>
        <div className="allocation-output">
          {report ? <AllocationResults report={report} version={active} /> : (
            <p className="allocation-paused">Check the {editing ? 'allocations' : 'components'} to compare lines and download the cart.</p>
          )}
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
