import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'esbuild'
import { loadSchema, loadInputQuery, validateTestAssets } from '@shopify/shopify-function-test-helpers'

const tool = file => resolve('tools', file)
const schema = await loadSchema(tool('schema.graphql'))
const inputQueryAST = await loadInputQuery('input.graphql')
const exportName = 'cart-validations-generate-run'
const results = []
mkdirSync('out', { recursive: true })
process.env.XDG_CACHE_HOME = resolve('out/cache')

// These expectations are fixed independently of the downloaded reports.
const cases = [
  ['usd', 'USD', '10.00', '0.1', '10.0', [
    ['10.00', '0.00'], ['1000.00', '990.00'], ['0.10', '9.90'], ['10.00', '0.00'],
  ]],
  ['jpy', 'JPY', '1000', '10.0', '1000', [
    ['1000', '0'], ['100000', '99000'], ['10', '990'], ['1000', '0'],
  ]],
  ['one-millionth', 'USD', '10.00', '0.1', '10.000001', [
    ['10.00', '0.00'], ['1000.0001', '990.0001'], ['0.10', '9.90'], ['10.000001', '0.000001'],
  ]],
]

const binaries = new Map()
async function compile(currency, target, multiply) {
  const name = 'out/' + currency + (multiply ? '-on' : '-off')
  if (binaries.has(name)) return binaries.get(name)
  await build({
    entryPoints: ['validation.js'], bundle: true, format: 'esm', outfile: name + '.js',
    define: {
      CART_CURRENCY: JSON.stringify(currency),
      CART_TARGET: JSON.stringify(target),
      APPLY_WORKAROUND: String(multiply),
    },
  })
  const file = name + '.wasm'
  execFileSync(tool('javy'), ['build', '-C', 'dynamic', '-C', 'plugin=' + tool('plugin.wasm'),
    '-C', 'wit=lab.wit', '-C', 'wit-world=lab', '-o', file, name + '.js'])
  binaries.set(name, file)
  return file
}

function validationError(message) {
  return { operations: [{ validationAdd: { errors: [{ target: '$.cart', message }] } }] }
}

async function execute(label, file, discounts, expectedOutput) {
  const input = { cart: { discountApplications: discounts } }
  const fixture = { target: 'cart.validations.generate.run', export: exportName, input, expectedOutput }
  const validation = await validateTestAssets({ schema, fixture, inputQueryAST })
  assert.ifError(validation.error)
  for (const part of ['inputQuery', 'inputFixture', 'outputFixture']) {
    assert.deepEqual(validation[part].errors, [], label + ' ' + part)
  }
  // Inspect runner JSON directly because the helper's runFunction drops diagnostic logs.
  const response = execFileSync(tool('function-runner'), [
    '-f', file, '-e', exportName, '-s', tool('schema.graphql'), '-q', 'input.graphql', '--json',
  ], { input: JSON.stringify(input), encoding: 'utf8' })
  const run = JSON.parse(response)
  assert.equal(run.success, true)
  assert.deepEqual(run.input, input)
  assert.deepEqual(run.output, expectedOutput)
  writeFileSync('out/' + label + '.json', response)
  return run
}

for (const [name, currency, target, oldRaw, newRaw, predictions] of cases) {
  const path = name === 'usd' ? '../../src/examples/synthetic-migration-USD.json' : 'reports/' + name + '.json'
  const report = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(report.synthetic, true)
  assert.equal(report.schemaVersion, 2)
  assert.equal(report.currency, currency)
  assert.equal(report.expectedAmount, target)
  assert.equal(report.scenarios.length, 4)
  for (const [index, [amount, gap]] of predictions.entries()) {
    const version = index % 2 === 0 ? '2027-01' : '2027-04'
    const multiply = index < 2
    const raw = version === '2027-01' ? oldRaw : newRaw
    const row = report.scenarios.find(s => s.apiVersion === version && s.workaroundX100 === multiply)
    assert.ok(row)
    assert.equal(row.rawAmount, raw)
    const match = gap === '0' || gap === '0.00'
    assert.deepEqual([row.interpretedAmount, row.absoluteDifference, row.match], [amount, gap, match])
    const file = await compile(currency, target, multiply)
    const expected = match ? { operations: [] } :
      validationError('Synthetic ' + currency + ' reading ' + amount + ' differs from ' + target + ' by ' + gap)
    const value = { __typename: 'MoneyV2', currencyCode: report.currency, amount: row.rawAmount }
    const label = name + '-' + version + (multiply ? '-on' : '-off')
    const run = await execute(label, file, [{ value }], expected)
    assert.deepEqual(JSON.parse(run.logs), { amount, gap, match })
    results.push({ label, currency, raw, ...JSON.parse(run.logs), output: run.output })
    console.log('PASS', label, currency, raw, '->', amount, 'gap', gap)
  }
}

const usd = await compile('USD', '10.00', false)
for (const [label, discounts] of [
  ['empty-list', []],
  ['percentage', [{ value: { __typename: 'PricingPercentageValue' } }]],
  ['wrong-currency', [{ value: { __typename: 'MoneyV2', currencyCode: 'JPY', amount: '10.0' } }]],
]) {
  const run = await execute(label, usd, discounts, validationError('Expected one fixed USD amount'))
  assert.equal(run.logs, '')
  results.push({ label, output: run.output })
  console.log('PASS', label, 'rejected without a reading')
}
assert.equal(binaries.size, 4)
assert.equal(results.length, 15)
writeFileSync('out/verified.json', JSON.stringify(results, null, 2) + '\n')
assert.deepEqual(results, JSON.parse(readFileSync('expected.json', 'utf8')))
console.log('PASS. Four compiled modules, 12 report rows and three rejection cases.')
