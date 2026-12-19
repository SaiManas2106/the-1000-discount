import { formatDecimal, type Reading } from './money'

type ValidReading = Extract<Reading, { ok: true }>

export function PrecisionComparison({ reading }: { reading: ValidReading }) {
  // Only this illustration uses floating point. The receipt and reports always use the exact reading.
  const approximate = Number(reading.raw) * (reading.workaround ? 100 : 1)
  const numberMatch = approximate === Number(reading.expected)
  if (numberMatch === reading.match) return null

  const shown = Number.isInteger(approximate) ? approximate.toLocaleString('en-US') : String(approximate)
  return (
    <section className="precision" aria-label="Precision comparison">
      <div>
        <span>JavaScript Number</span>
        <strong>{numberMatch ? 'Match' : 'Mismatch'}</strong>
      </div>
      <div>
        <span>Exact decimal</span>
        <strong>{reading.match ? 'Match' : 'Mismatch'}</strong>
      </div>
      <p>{numberMatch
        ? <>Rounding hides the gap. Both values become <b>{shown}</b>.</>
        : <>With Number, the multiplication gives <b>{shown}</b> instead of {formatDecimal(reading.interpreted, reading.currency)}.</>}
      </p>
    </section>
  )
}
