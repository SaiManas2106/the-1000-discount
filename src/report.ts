import { formatDecimal, type Reading, type Version } from './money'

// Only a successful reading can be exported. Keep the two original input strings
// and serialize the calculated amounts directly from integer millionths.
export function regressionReport(version: Version, reading: Extract<Reading, { ok: true }>) {
  return {
    schemaVersion: 1,
    synthetic: true,
    description: 'Fixed discount read internally by a Function. No customer is charged.',
    apiVersion: version,
    currency: reading.currency,
    workaroundX100: reading.workaround,
    rawAmount: reading.raw,
    expectedAmount: reading.expected,
    interpretedAmount: formatDecimal(reading.interpreted, reading.currency),
    absoluteDifference: formatDecimal(reading.difference, reading.currency),
    match: reading.match,
  }
}
