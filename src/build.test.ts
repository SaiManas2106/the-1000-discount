// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { build } from 'vite'
import { expect, it, vi } from 'vitest'

it('ships one UTF-8 page with the application and all license notices', { timeout: 30_000 }, async ({ onTestFinished }) => {
  vi.stubEnv('NODE_ENV', 'production')
  onTestFinished(() => { vi.unstubAllEnvs() })
  const bundle = await build({ logLevel: 'silent', build: { write: false } })
  if (!('output' in bundle)) throw new Error('Expected one Vite build')
  expect(bundle.output.map(file => file.fileName)).toEqual(['index.html'])
  const page = bundle.output.find(file => file.fileName === 'index.html')
  if (page?.type !== 'asset') throw new Error('Expected an HTML asset')

  // A file opened from the ZIP has no HTTP headers. Check bytes before decoding.
  const bytes = Buffer.from(page.source)
  expect(bytes.subarray(0, 1024).toString()).toMatch(/<meta charset="utf-8"\s*\/?>/i)
  const html = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  const doc = new DOMParser().parseFromString(html, 'text/html')
  expect(doc.title).toBe('The $1,000 Discount · Function Lab')
  expect(doc.getElementById('root')).not.toBeNull()
  expect(doc.querySelector('script[type="module"]:not([src])')?.textContent?.trim()).toBeTruthy()

  const notices = doc.querySelector('script#licenses[type="text/plain"]')?.textContent
  for (const name of [
    'react', 'react-dom', 'scheduler', 'lucide-react',
    '@fontsource-variable/dm-sans', '@fontsource-variable/jetbrains-mono',
  ]) {
    const license = readFileSync(`node_modules/${name}/LICENSE`, 'utf8')
    expect(notices).toContain(name + '\n' + license)
  }
})
