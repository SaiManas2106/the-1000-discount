import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { expect, it, onTestFinished } from 'vitest'
import type { JsonTestResults } from 'vitest/node'
import { allocationCheck } from './allocationCheck'
import report from './examples/synthetic-migration-USD.json'

type ReplayCase = { data: unknown; issue?: string }

// Run the unmodified download in isolation. An unrelated crash has no rejection
// code and must never count as a successful check of a damaged report.
function checkReplays(example: string, filename: string, cases: Record<string, ReplayCase>) {
  const root = mkdtempSync(resolve('node_modules', '.replay-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }))
  for (const [name, { data }] of Object.entries(cases)) {
    const dir = join(root, name)
    mkdirSync(dir)
    copyFileSync(join('src/examples', example), join(dir, example))
    writeFileSync(join(dir, filename), JSON.stringify(data))
  }

  // Use the installed Vitest directly, including on Windows. The child sees only these copies.
  const run = spawnSync(process.execPath, [
    resolve('node_modules/vitest/vitest.mjs'), 'run', '--maxWorkers=1', '--no-cache',
    '--reporter=json', '--outputFile=results.json',
  ], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30_000 })
  // Keep infrastructure errors distinct from assertions about the exported data.
  if (run.error) throw run.error
  if (run.signal || (run.status !== 0 && run.status !== 1)) {
    throw new Error(`Vitest stopped (${run.signal ?? run.status}). ${run.stderr}`)
  }
  const results: JsonTestResults = JSON.parse(readFileSync(join(root, 'results.json'), 'utf8'))
  const names = results.testResults.map(suite => basename(dirname(suite.name)))
  if (!isDeepStrictEqual(names.sort(), Object.keys(cases).sort())) {
    throw new Error(`Incomplete replay of ${example}. Collected ${names.join(', ')}.`)
  }
  if (run.status !== (results.numFailedTests ? 1 : 0)) throw new Error('Unexpected Vitest exit status')
  for (const suite of results.testResults) {
    const name = basename(dirname(suite.name))
    const issue = cases[name]!.issue
    if (suite.message || !suite.assertionResults.length) throw new Error(suite.message || 'Empty replay ' + name)
    const failures = suite.assertionResults.filter(test => test.status !== 'passed')
    for (const test of failures) {
      const messages = test.failureMessages ?? []
      if (test.status !== 'failed' || !messages.length ||
          messages.some(message => !message.startsWith('AssertionError:'))) {
        throw new Error(`Unexpected replay error in ${name}. ${messages.join(' ')}`)
      }
    }
    if (suite.status !== (failures.length ? 'failed' : 'passed')) throw new Error('Invalid suite status for ' + name)
    expect(failures.map(test => test.meta.replayIssue ?? test.meta.allocationIssue), name).toEqual(issue ? [issue] : [])
  }
}

it('replays a shuffled export and rejects missing, duplicate or conflicting captures', {
  timeout: 40_000,
}, () => {
  const rows = report.scenarios
  const missing = rows.slice(0, -1)
  checkReplays('replayMigration.test.ts', 'synthetic-migration-USD.json', {
    shuffled: { data: { ...report, scenarios: [...rows].reverse() } },
    missing: { data: { ...report, scenarios: missing }, issue: 'wrong-row-count' },
    duplicate: { data: { ...report, scenarios: [...missing, rows[0]] }, issue: 'missing-scenario' },
    // A truthy string can reproduce the right amount while violating the boolean contract.
    stringFlag: {
      data: { ...report, scenarios: rows.map(row => row.workaroundX100 ? { ...row, workaroundX100: 'true' } : row) },
      issue: 'missing-scenario',
    },
    // The same number with different trailing zeros is a different raw capture.
    conflicting: {
      data: { ...report, scenarios: rows.map(row => row.scenario === 'Before upgrade' ? { ...row, rawAmount: '0.10' } : row) },
      issue: 'conflicting-input-2027-01',
    },
    conflictingNew: {
      data: { ...report, scenarios: rows.map(row => row.scenario === 'Complete migration' ? { ...row, rawAmount: '10.00' } : row) },
      issue: 'conflicting-input-2027-04',
    },
  })
})

it('replays recorded allocation edits and rejects a conflicting edit on either API', {
  timeout: 40_000,
}, () => {
  const { report: swapped } = allocationCheck('3.00', '2.00', false, {
    '2027-01': [],
    '2027-04': [
      { lineId: 'bundle', allocationId: 'component-a', amount: '2.00' },
      { lineId: 'bundle', allocationId: 'component-b', amount: '3.00' },
    ],
  })
  if (!swapped) throw new Error('Expected an edited cart')
  expect(swapped['2027-01'].total).toBe('10.00')
  expect(swapped['2027-04']).toMatchObject({
    total: '10.00', totalMatches: true, linesMatch: true, allocationsMatch: false,
  })

  const { report: removed } = allocationCheck('3.00', '2.00', false, {
    '2027-01': [{ lineId: 'split-b', allocationId: 'offer', amount: null }],
    '2027-04': [],
  })
  if (!removed) throw new Error('Expected a cart with one removal')
  expect(removed['2027-01'].total).toBe('5.00')

  // Change only the edit log. The observations and predicted failures stay fixed.
  const altered = structuredClone(swapped)
  altered['2027-04'].edits[0]!.amount = '2.000001'
  const zero = structuredClone(removed)
  zero['2027-01'].edits[0]!.amount = '0'
  checkReplays('checkAllocations.test.ts', 'synthetic-allocation-check.json', {
    swapped: { data: swapped },
    removed: { data: removed },
    altered: { data: altered, issue: '2027-04' },
    zero: { data: zero, issue: '2027-01' },
  })
})
