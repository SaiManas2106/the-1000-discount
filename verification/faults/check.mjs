import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import cases from './cases.json' with { type: 'json' }

const project = resolve(import.meta.dirname, '../..')
const choice = process.argv[2]
const selected = cases.filter(fault => choice === 'all' || choice === String(fault.id))
if (process.argv.length !== 3 || !selected.length) {
  console.error(`Usage: node verification/faults/check.mjs <1-${cases.length}|all>`)
  process.exit(2)
}

function introduceFault(dir, { file, before, after }) {
  assert.match(file, /^(src|verification\/shopify)\/[\w/-]+(?:\.test)?\.tsx?$/)
  const path = join(dir, file)
  const source = readFileSync(path, 'utf8')
  assert.equal(source.split(before).length, 2, `Expected exactly one occurrence of "${before}" in ${file}`)
  assert.notEqual(before, after)
  writeFileSync(path, source.replace(before, () => after))
}

function inspect(results, exitCode, dir) {
  const names = []
  const assertions = []
  const failed = []
  for (const suite of results.testResults) {
    const file = relative(dir, suite.name).replaceAll('\\', '/')
    assert.ok(!suite.message && suite.assertionResults.length, `Incomplete suite: ${file}`)
    const before = failed.length
    for (const test of suite.assertionResults) {
      const name = `${file} > ${test.fullName}`
      names.push(name)
      if (test.status === 'passed') continue
      assert.equal(test.status, 'failed', `Skipped test: ${name}`)
      failed.push(name)
      for (const message of test.failureMessages) {
        assert.doesNotMatch(message, /timed out|ETIMEDOUT|TimeoutError|worker exited/i)
      }
      if (test.failureMessages.some(message => /^AssertionError(?: \[\w+\])?:/.test(message))) {
        assertions.push(name)
      }
    }
    assert.equal(suite.status, failed.length > before ? 'failed' : 'passed', file)
  }
  assert.ok(names.length && names.length === results.numTotalTests)
  assert.equal(results.numFailedTests, failed.length)
  assert.equal(results.numPassedTests, names.length - failed.length)
  assert.equal(results.success, failed.length === 0)
  assert.equal(exitCode, failed.length ? 1 : 0)
  return { names: names.sort(), failed: failed.sort(), assertions: assertions.sort() }
}

function run(fault) {
  // Keep the installed dependencies and the nested Vitest runs inside each disposable copy.
  const dir = mkdtempSync(join(tmpdir(), 'discount-'))
  try {
    const files = [
      'src', 'index.html', 'package.json', 'vite.config.ts', 'tsconfig.json', 'node_modules',
      'verification/shopify/adapter.ts', 'verification/shopify/moduleCache.ts',
      'verification/shopify/reports', 'verification/shopify/expected.json',
    ]
    for (const file of files) {
      cpSync(join(project, file), join(dir, file), { recursive: true, verbatimSymlinks: true })
    }
    if (fault) introduceFault(dir, fault)
    const cli = join(dir, 'node_modules/vitest/vitest.mjs')
    const child = spawnSync(process.execPath, [
      cli, 'run', '--no-cache', '--reporter=json', '--outputFile=results.json',
    ], { cwd: dir, timeout: 180_000, windowsHide: true, stdio: 'inherit' })
    if (child.error) throw child.error
    assert.equal(child.signal, null)
    const report = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'))
    return inspect(report, child.status, dir)
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}

console.log('Running the unchanged suite in a temporary copy.')
const baseline = run()
assert.equal(baseline.failed.length, 0, 'Fix the baseline before trying faults.')
console.log(`Baseline passed all ${baseline.names.length} tests.`)
for (const fault of selected) {
  const label = `${fault.id}. ${fault.name}`
  console.log(`Trying ${label}`)
  const result = run(fault)
  // A crash, a missing test or a broken import cannot demonstrate detection.
  assert.deepEqual(result.names, baseline.names, `Test collection changed for ${label}`)
  assert.ok(result.assertions.length, `No assertion caught ${label}`)
  console.log(`Caught. ${result.failed.length} of ${result.names.length} tests failed. ${result.assertions.length} had assertion failures.`)
  console.log(`  ${result.assertions[0]}`)
  if (process.env.FAULT_DETAILS === '1') {
    console.log(JSON.stringify({ id: fault.id, name: fault.name, total: result.names.length,
      failed: result.failed, assertions: result.assertions }))
  }
}
console.log(`${selected.length}/${selected.length} selected faults caught.`)
