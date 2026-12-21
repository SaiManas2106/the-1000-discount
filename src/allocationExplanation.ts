import type { Issue, LineId } from './allocationEdits'

export const lineNames = { bundle: 'Bundle', 'split-a': 'Split A', 'split-b': 'Split B' }
export const allocationNames = { 'component-a': 'Component A', 'component-b': 'Component B', offer: 'Offer' }

// Keep exact signed text, including totals with 13 whole digits.
export function dollars(value: string) {
  const sign = /^[+-]/.test(value) ? value[0] : ''
  const digits = value.slice(sign ? 1 : 0)
  return sign + '$' + digits.replace(/\B(?=(\d{3})+\.)/g, ',')
}

export function issueText(issue: Issue) {
  const name = lineNames[issue.lineId] + ' · ' + allocationNames[issue.allocationId]
  if (issue.actual === null) return name + ' is missing. Expected ' + dollars(issue.expected!) + '.'
  if (issue.expected === null) return name + ' has an unexpected ' + dollars(issue.actual) + '.'
  return name + ' shows ' + dollars(issue.actual) + ' instead of ' + dollars(issue.expected) + '.'
}

function direction(delta: string) {
  return dollars(delta.slice(1)) + (delta.startsWith('-') ? ' short' : ' over')
}

type Comparison = {
  difference: string
  lines: { id: LineId; difference: string }[]
}

export function explainAllocations(check: Comparison, issues: Issue[]) {
  const errors = check.lines.filter(line => line.difference !== '0.00')
  if (!errors.length) {
    if (!issues.length) return 'The total, all three lines and every allocation match.'
    const count = issues.length === 1 ? 'One allocation differs' : issues.length + ' allocations differ'
    return 'The total and all three line amounts match. ' + count + '. ' +
      issues.map(issueText).join(' ')
  }

  const details = errors.map(line => lineNames[line.id] + ' is ' + direction(line.difference) + '.')
  const total = check.difference === '0.00'
    ? 'The line errors cancel, so a total-only test passes.'
    : 'The total is ' + direction(check.difference) + '.'
  return [...details, total].join(' ')
}
