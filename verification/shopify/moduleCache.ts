import type { Currency } from '../../src/money'

type Build = (name: string, define: Record<string, string>) => Promise<string>

export function createModuleCache(build: Build) {
  const modules = new Map<string, Promise<string>>()

  function get(currency: Currency, target: string, multiply: boolean) {
    // Key by the exact constants esbuild embeds. Even the target's spelling appears in diagnostics.
    const define = {
      CART_CURRENCY: JSON.stringify(currency),
      CART_TARGET: JSON.stringify(target),
      APPLY_WORKAROUND: String(multiply),
    }
    const key = JSON.stringify(define)
    const cached = modules.get(key)
    if (cached) return cached
    const compiled = build(`out/reader-${modules.size}`, define)
    modules.set(key, compiled)
    return compiled
  }

  return { get, get size() { return modules.size } }
}
