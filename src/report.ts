import type { Comparison, InputOrigins } from './migration'
import { formatDecimal, type Reading, type Version } from './money'

type ValidReading = Extract<Reading, { ok: true }>

// Keep the original raw text and serialize computed amounts directly from millionths.
function readingFields(reading: ValidReading) {
  return {
    workaroundX100: reading.workaround,
    rawAmount: reading.raw,
    interpretedAmount: formatDecimal(reading.interpreted, reading.currency),
    absoluteDifference: formatDecimal(reading.difference, reading.currency),
    match: reading.match,
  }
}

export function regressionReport(version: Version, reading: ValidReading) {
  return {
    schemaVersion: 1,
    synthetic: true,
    description: 'Fixed discount read internally by a Function. No customer is charged.',
    apiVersion: version,
    currency: reading.currency,
    expectedAmount: reading.expected,
    ...readingFields(reading),
  }
}

export function migrationReport(comparison: Extract<Comparison, { ok: true }>, inputOrigins: InputOrigins) {
  return {
    schemaVersion: 2,
    synthetic: true,
    description: 'Fixed discount migration comparison. Internal Function readings only. No customer is charged.',
    currency: comparison.currency,
    expectedAmount: comparison.expected,
    inputOrigins,
    pattern: comparison.pattern,
    explanation: comparison.explanation,
    scenarios: comparison.rows.map(({ scenario, apiVersion, reading }) => ({
      scenario, apiVersion, ...readingFields(reading),
    })),
  }
}
