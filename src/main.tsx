import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Info } from 'lucide-react'
import { AllocationExamples } from './AllocationExamples'
import { MoneyDemo } from './MoneyDemo'
import flask from './flask.svg'
import artwork from './discount.svg'
import './styles.css'

const testingGuide = 'https://shopify.dev/docs/apps/build/functions/test-debug-functions'

function App() {
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <div className="brand"><img src={flask} alt="" />Function Lab</div>
          <nav aria-label="Shopify documentation">
            <a href="https://shopify.dev/changelog/posts/functions-cart-input-corrected-discounts-2027-04"
              target="_blank" rel="noreferrer">Shopify notice <ArrowUpRight aria-hidden /></a>
            <a href={testingGuide}
              target="_blank" rel="noreferrer">Testing guide <ArrowUpRight aria-hidden /></a>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <p className="eyebrow">Shopify Functions <span>/</span> Regression lab</p>
            <h1>The <span>$1,000</span> Discount</h1>
            <p className="walkthrough">Switch to API <strong>2027-04</strong>, then turn off the old <strong>×100 workaround</strong>.</p>
          </div>
          <img className="art" src={artwork} alt="" />
        </div>
        <MoneyDemo />
        <p className="notice">
          <Info size={18} aria-hidden />
          <span><strong>All examples are synthetic.</strong> Amounts show what the Function reads internally. No customer is charged.</span>
        </p>
        <AllocationExamples />
        <footer className="notes">
          <section>
            <h2>When the change applies</h2>
            <p>Only affected Functions that upgrade to 2027-04 or later get the corrected input.
              Cart Transform and Fulfillment Constraints are excluded.</p>
            <p>Older APIs divide fixed amounts by 100 in every currency, even JPY.
              Remove the old corrections as you upgrade.</p>
          </section>
          <section>
            <h2>Testing a real Function</h2>
            <p><a href={testingGuide} target="_blank" rel="noreferrer">Shopify CLI</a> already runs Function tests. This independent lab supplies synthetic examples
              and expected results. The JSON hasn’t been validated with the CLI or a live store.</p>
            <p>Sum the visible allocations to reproduce these cases. They don’t establish a general rule for removing duplicates.</p>
          </section>
        </footer>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
