import type { Amounts } from '../migration'

// Hold the expectation constant so a change in the raw captures is easy to spot.
export const migrationPresets = [
  {
    label: 'Successful migration',
    amounts: { '2027-01': '0.1200', '2027-04': '12.00', expected: '12.00' },
    hint: 'Compare the first and last rows. Both read 12 when the API and workaround change together.',
  },
  {
    label: 'Unexpected input',
    amounts: { '2027-01': '0.1200', '2027-04': '0.1200', expected: '12.00' },
    hint: 'Both captures still say 0.1200. Verify the API version and the source of the second input.',
  },
  {
    label: 'Reversed inputs',
    amounts: { '2027-01': '12.00', '2027-04': '0.1200', expected: '12.00' },
    hint: 'The captures are swapped. The two middle rows match even though the complete migration fails.',
  },
  {
    label: 'Hidden precision gap',
    amounts: { '2027-01': '0.1200', '2027-04': '12.000001', expected: '12.00' },
    hint: 'Rounding to two decimals would hide the 0.000001 gap. Change the 2027-04 input to 12.00 to close it.',
  },
] satisfies { label: string; amounts: Amounts; hint: string }[]
