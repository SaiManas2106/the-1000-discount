import { Braces, ChevronDown, Download, Package, Split } from 'lucide-react'
import { visibleSum } from './allocations'
import { formatMoney } from './money'
import bundle from './examples/bundle.json'
import split from './examples/split-cart-line.json'
import './examples.css'

type Fixture = typeof bundle | typeof split

type ExampleProps = {
  fixture: Fixture
  title: string
  children: string
}

function AllocationCard({ fixture, title, children }: ExampleProps) {
  const Icon = fixture.example === 'bundle' ? Package : Split
  const json = JSON.stringify(fixture, null, 2) + '\n'

  return (
    <article className="fixture" aria-label={title}>
      <div className="fixture-title">
        <h3><Icon size={22} aria-hidden />{title}</h3>
        <span>Synthetic · {fixture.currency}</span>
      </div>
      <p>{children}</p>
      <table aria-label={title + ' amounts in USD'}>
        <thead>
          <tr><th>API</th><th>Amounts by line</th><th>Naïve sum</th></tr>
        </thead>
        <tbody>
          {(['2027-01', '2027-04'] as const).map(version => {
            const { lines } = fixture[version]
            return (
              <tr key={version}>
                <th scope="row">{version}</th>
                <td>
                  {lines.map(line => (
                    <code key={line.id}>
                      {JSON.stringify(line.discountAllocations.map(allocation => allocation.amount))}
                    </code>
                  ))}
                </td>
                <td>{formatMoney(visibleSum(lines), 'USD')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="fixture-actions">
        <details>
          <summary aria-label={'View ' + title + ' JSON'}>
            <Braces size={17} aria-hidden /> View JSON <ChevronDown size={16} aria-hidden />
          </summary>
          <pre role="region" tabIndex={0} aria-label={title + ' JSON'}>{json}</pre>
        </details>
        <a download={'synthetic-' + fixture.example + '.json'} aria-label={'Download ' + title + ' JSON'}
          href={'data:application/json;charset=utf-8,' + encodeURIComponent(json)}>
          <Download size={16} aria-hidden /> Download JSON
        </a>
      </div>
    </article>
  )
}

export function AllocationExamples() {
  return (
    <section className="examples" aria-labelledby="allocation-title">
      <h2 id="allocation-title">Allocation examples</h2>
      <div className="examples-grid">
        <AllocationCard title="Bundle" fixture={bundle}>
          The old list is empty. The corrected input shows the $3 and $2 allocated to the bundle’s components.
        </AllocationCard>
        <AllocationCard title="Split cart line" fixture={split}>
          Both old splits show the same $6 allocation. Only the first split receives it in this corrected example.
        </AllocationCard>
      </div>
    </section>
  )
}
