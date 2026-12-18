import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AllocationExamples } from './AllocationExamples'
import { MoneyDemo } from './MoneyDemo'
import bundle from './examples/bundle.json'
import split from './examples/split-cart-line.json'

describe('initial React output without a browser', () => {
  it('starts on the synthetic 2027-01 USD example with the workaround applied', () => {
    const html = renderToStaticMarkup(<MoneyDemo />)
    expect(html).toContain('Synthetic · 2027-01')
    expect(html).toContain('0.1 USD')
    expect(html).toContain('0.1 × 100')
    expect(html).toContain('$10.00')
    expect(html).toContain('Match')
  })

  it('embeds both tested fixtures as local JSON downloads', () => {
    const html = renderToStaticMarkup(<AllocationExamples />)
    const downloads = Array.from(html.matchAll(/href="data:application\/json;charset=utf-8,([^"]+)"/g))
    const files = downloads.map(([, data]) => JSON.parse(decodeURIComponent(data!)))
    expect(files).toEqual([bundle, split])
    expect(html).toContain('download="synthetic-bundle.json"')
    expect(html).toContain('download="synthetic-split-cart-line.json"')
    for (const total of ['$0.00', '$5.00', '$12.00', '$6.00']) expect(html).toContain(total)
  })
})
