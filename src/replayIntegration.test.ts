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
    // Same numbers and verdicts, but the two old rows no longer share one raw string.
    conflicting: rows.map(row => row.scenario === 'Before upgrade' ? { ...row, rawAmount: '0.10' } : row),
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
  const guard = 'requires each named API and workaround combination exactly once'
  const outcomes = results.testResults.map(suite => {
    const name = basename(dirname(suite.name))
    const failures = suite.assertionResults.filter(test => test.status !== 'passed')
    expect(suite.assertionResults.some(test => test.title === guard), name).toBe(true)
    expect(suite.status, name).toBe(name === 'shuffled' ? 'passed' : 'failed')
    return [name, failures.map(test => [test.title, test.failureMessages?.join('\n')])]
  })

  // A launch or import error must never count as detecting a damaged report.
  const rejected = [[guard, expect.stringContaining('AssertionError')]]
  expect(Object.fromEntries(outcomes)).toEqual({
    shuffled: [],
    missing: rejected,
    duplicate: rejected,
    conflicting: [['replays a synthetic v2 report with one captured input per API',
      expect.stringContaining('Inconsistent raw amount for 2027-01')]],
  })
  expect(run.status).toBe(1)
})
