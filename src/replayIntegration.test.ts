import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import type { JsonTestResults } from 'vitest/node'
import report from './examples/synthetic-migration-USD.json'

// Test the file a developer copies, including the calls that validate the imported JSON.
it('replays a shuffled export and rejects missing, duplicate or conflicting captures', {
  timeout: 30_000,
}, ({ onTestFinished }) => {
  const root = mkdtempSync(resolve('node_modules', '.replay-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  const rows = report.scenarios
  const missing = rows.slice(0, -1)
  const cases = {
    shuffled: [...rows].reverse(),
    missing,
    duplicate: [...missing, ...rows.slice(0, 1)],
    // A truthy string can reproduce the right amount while violating the boolean contract.
    stringFlag: rows.map(row => row.workaroundX100 ? { ...row, workaroundX100: 'true' } : row),
    // Same numbers and verdicts, but the two old rows no longer share one raw string.
    conflicting: rows.map(row => row.scenario === 'Before upgrade' ? { ...row, rawAmount: '0.10' } : row),
    conflictingNew: rows.map(row => row.scenario === 'Complete migration' ? { ...row, rawAmount: '10.00' } : row),
  }
  for (const [name, scenarios] of Object.entries(cases)) {
    const dir = join(root, name)
    mkdirSync(dir)
    copyFileSync('src/examples/replayMigration.test.ts', join(dir, 'replayMigration.test.ts'))
    writeFileSync(join(dir, 'synthetic-migration-USD.json'), JSON.stringify({ ...report, scenarios }))
  }

  // Use the installed Vitest directly, including on Windows. The child sees only these copies.
  const run = spawnSync(process.execPath, [
    resolve('node_modules/vitest/vitest.mjs'), 'run', '--maxWorkers=1', '--no-cache',
    '--reporter=json', '--outputFile=results.json',
  ], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 20_000 })
  expect(run.error, run.stderr).toBeUndefined()
  expect(run.signal, run.stderr).toBeNull()
  const results: JsonTestResults = JSON.parse(readFileSync(join(root, 'results.json'), 'utf8'))
  expect(results.testResults).toHaveLength(Object.keys(cases).length)
  const outcomes = results.testResults.map(suite => {
    const name = basename(dirname(suite.name))
    expect(suite.message, name).toBeFalsy()
    expect(suite.assertionResults.length, name).toBeGreaterThan(0)
    expect(suite.status, name).toBe(name === 'shuffled' ? 'passed' : 'failed')
    const failures = suite.assertionResults.filter(test => test.status !== 'passed')
    return [name, failures.map(test => test.meta.replayIssue)]
  })

  // An unrelated failure has no rejection code and must never count as catching a damaged report.
  expect(Object.fromEntries(outcomes)).toEqual({
    shuffled: [],
    missing: ['wrong-row-count'],
    duplicate: ['missing-scenario'],
    stringFlag: ['missing-scenario'],
    conflicting: ['conflicting-input-2027-01'],
    conflictingNew: ['conflicting-input-2027-04'],
  })
  expect(run.status).toBe(1)
})
