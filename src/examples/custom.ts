// Synthetic USD inputs. Keep the text as entered, including trailing zeros.
export const customPresets = [
  {
    label: 'Precision stress test',
    raw: '999999999999.999998',
    expected: '999999999999.999999',
    workaround: false,
  },
  { label: 'Trailing zeros', raw: '0.2900', expected: '29.000000', workaround: true },
  { label: 'One millionth', raw: '0.000001', expected: '0', workaround: false },
  { label: 'Too many decimals', raw: '0.0000001', expected: '10', workaround: false },
] as const
