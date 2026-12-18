import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, FlaskConical, Info } from 'lucide-react'
import { MoneyDemo } from './MoneyDemo'
import './styles.css'

function App() {
  return (
    <>
      <header className="topbar">
        <div className="wrap">
          <div className="brand"><FlaskConical aria-hidden />Function Lab</div>
          <nav aria-label="Shopify documentation">
            <a href="https://shopify.dev/changelog/posts/functions-cart-input-corrected-discounts-2027-04"
              target="_blank" rel="noreferrer">Shopify notice <ArrowUpRight aria-hidden /></a>
            <a href="https://shopify.dev/docs/apps/build/functions/test-debug-functions"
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
        </div>
        <MoneyDemo />
        <p className="notice">
          <Info size={18} aria-hidden />
          <span><strong>All examples are synthetic.</strong> Amounts show what the Function reads internally. No customer is charged.</span>
        </p>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
