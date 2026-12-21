# The $1,000 Discount · Optional WebAssembly verification

**All cases are synthetic.** The calculations describe internal Function readings. No customer is charged. This standalone companion is for local verification only. Its synthetic validation errors would interfere with checkout if deployed.

Run `npm test` at the repository root for the complete contest suite. It [tests the module cache and checks the reports and adapter](../../src/runnerEvidence.test.ts) against [recorded runner results](expected.json) offline. The optional steps here regenerate that evidence by executing the lab’s [money reader](../../src/money.ts) inside six WebAssembly modules. They cover the fixed-amount input only.

## Reproduce the check

Use a checkout on Linux x86-64. The verification environment used Node 24.22.3, npm 11.19.1, Bash, curl, gzip and sha256sum. Start in the repository root.

```sh
cd verification/shopify
npm ci --ignore-scripts --no-audit --no-fund
bash setup.sh
npm run verify
```

Installation and setup need network access. No account or store is required. Review [setup.sh](setup.sh) before running it. It downloads the pinned schema and tools, verifies SHA-256 digests and extracts the binaries under `tools/`. Once installed, the verification runs locally. If a pinned resource changes, setup stops. Do not ignore a checksum failure.

The final line should read `PASS. Six compiled modules, 16 report rows and three rejection cases.` The quick summary is in `out/verified.json`. Compare it with the included `expected.json` using `cmp expected.json out/verified.json`. Each execution also produces a raw runner response under `out/`.

## What is exercised

1. Select **Reset → Migration comparison → Download migration report** for [USD](../../src/examples/synthetic-migration-USD.json). Select [JPY](reports/jpy.json) for the second file. For the [third](reports/one-millionth.json), reset to USD and change only the 2027-04 raw input to `10.000001`. For the [fourth](reports/changed-target.json), keep those inputs and change the expected amount to `10.000001`.
2. `verify.mjs` fixes the raw inputs, cart targets and exact outcomes independently of the files. It selects a row by version and workaround. It wraps the raw string and currency as one `MoneyV2` under `cart.discountApplications[].value` to match `input.graphql`. The lab downloads themselves use a different JSON format.
3. Shopify’s `validateTestAssets` checks the input query, adapted input and expected validation output against the pinned GraphQL schema. The wrapper targets `cart.validations.generate.run`.
4. esbuild bundles the unmodified reader with [the adapter](adapter.ts) and [the entry point](validation.js). Javy and Shopify’s plugin compile a module for each distinct combination of currency, target amount and workaround state. Shopify’s Function Runner executes each adapted input. The check compares both the exact diagnostic reading and the actual validation output. Correct values produce no operations. Mismatches produce a synthetic validation error with the reading and exact gap.
5. Empty applications, a percentage and a wrong-currency amount must each produce a validation error without a monetary reading. A passing test here means the expected rejection occurred.

| Synthetic cart | 2027-01 with ×100 | 2027-04 with ×100 | 2027-01 without ×100 | 2027-04 without ×100 |
| --- | ---: | ---: | ---: | ---: |
| USD 10.00 | 10.00 | 1000.00 | 0.10 | 10.00 |
| JPY 1000 | 1000 | 100000 | 10 | 1000 |
| USD 10.00, altered capture | 10.00 | 1000.0001 | 0.10 | 10.000001 |
| USD 10.000001, same altered capture | 10.00 | 1000.0001 | 0.10 | 10.000001 |

The last two carts produce identical readings. For 2027-04 with ×100 off, the first misses by USD 0.000001 and the second matches. The [module cache](moduleCache.ts) must distinguish those targets because each module contains the expectation. Reusing the first module would report a false mismatch for the second cart. For a real migration, set the expectation independently before capturing either input.

## Evidence and limits

The table headings describe the synthetic input assumptions in the [Shopify notice](https://shopify.dev/changelog/posts/functions-cart-input-corrected-discounts-2027-04). The runner receives supplied JSON and never fetches a real API response. This exercise cannot confirm how Shopify will populate 2027-04 data.

**Schema scope is 2026-07.** The public [Shopify cart validation schema](https://github.com/Shopify/extensions-templates/blob/54a2dffc7ec90d5b756e2667312708d4ee55a972/functions-cart-checkout-validation-js/schema.graphql) at that commit declares this version and already supports the selected fields. No 2027-04 schema, Shopify CLI app command, store, checkout or live Function was tested. Bundle and split-line examples remain outside this check. The wrapper expects one fixed application and a preselected synthetic target. It is unsuitable for production.

The experiment follows [Shopify’s testing guidance](https://shopify.dev/docs/apps/build/functions/test-debug-functions) with the [official test helper](https://github.com/Shopify/shopify-function-test-helpers) 1.1.1, GraphQL 16.15.0, esbuild 0.28.2, [Function Runner 9.2.4](https://github.com/Shopify/function-runner/releases/tag/v9.2.4), [Javy 9.1.0](https://github.com/bytecodealliance/javy/releases/tag/v9.1.0) and [Shopify Javy plugin v4](https://cdn.shopify.com/shopifycloud/shopify-functions-javy-plugin/shopify_functions_javy_v4.wasm). Runner and Javy digests came from their release metadata. The other digests record the bytes used during this check. The repository contains no third-party binaries.

The project author defined the migration problem, synthetic examples and acceptance criteria. OpenAI Codex wrote this companion and executed its local checks. The main repository README includes the project’s AI disclosure.
