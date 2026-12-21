import { CheckCircle2, CircleX } from 'lucide-react'
import type { AllocationReport } from './allocationCheck'
import { dollars, issueText, lineNames } from './allocationExplanation'
import type { Version } from './money'

function Verdict({ label, pass }: { label: string; pass: boolean }) {
  const Icon = pass ? CheckCircle2 : CircleX
  return (
    <div className={pass ? 'passes' : 'fails'}>
      {label}
      <strong><Icon size={18} aria-hidden />{pass ? 'Pass' : 'Fail'}</strong>
    </div>
  )
}

type Props = { report: AllocationReport; version: Version }

export function AllocationResults({ report, version }: Props) {
  const active = report[version]
  const other = version === '2027-01' ? '2027-04' : '2027-01'
  const headers = ['Expected', version, version === '2027-01' ? 'Old error' : 'New error', other]
  const rows = active.lines.map(line => ({
    name: lineNames[line.id],
    cells: [report.expectedByLine[line.id], line.amount, line.difference,
      report[other].lines.find(item => item.id === line.id)!.amount],
  }))
  rows.push({
    name: 'Total', cells: [report.expectedTotal, active.total, active.difference, report[other].total],
  })
  const wide = rows.some(row => row.cells.some(value => dollars(value).length > 12))
  return (
    <div className="allocation-results">
      <h3>{version} checks</h3>
      <div className="allocation-verdicts">
        <Verdict label="Total only" pass={active.totalMatches} />
        <Verdict label="By line" pass={active.linesMatch} />
        <Verdict label="By ID" pass={active.allocationsMatch} />
      </div>
      <table className={wide ? 'wide-amounts' : ''} aria-label="Synthetic USD allocations by line">
        <thead>
          <tr><th scope="col">Line</th>{headers.map(name => <th scope="col" key={name}>{name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.name}>
              <th scope="row">{row.name}</th>
              {row.cells.map((value, i) => <td key={headers[i]} data-label={headers[i]}
                className={i === 2 && value !== '0.00' ? 'line-error' : ''}>{dollars(value)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="allocation-insight"><strong>{version} </strong>{active.explanation}</p>
      {!active.linesMatch && active.issues.length > 0 && (
        <details className="allocation-issues" key={version}>
          <summary>Allocation differences ({active.issues.length})</summary>
          <ul>{active.issues.map(issue => (
            <li key={issue.lineId + issue.allocationId}>{issueText(issue)}</li>
          ))}</ul>
        </details>
      )}
      <p className="allocation-other"><strong>{other} </strong>{report[other].explanation}</p>
    </div>
  )
}
