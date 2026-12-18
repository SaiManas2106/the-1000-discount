# The $1,000 Discount

**Discipline: Precision** · Code Olympics Winter Championship 2026 · Solo entry

A Shopify Function that used to multiply a raw `0.1` by 100 to read $10 will read **$1,000** if its API starts returning `10.0` and the multiplication stays in place. This independent regression lab lets you change those two things separately.

**Every example is synthetic.** The amounts represent internal Function readings. No customer is charged. The lab uses no store, account, backend or customer data.

## Run from a clean checkout

Use a current Node.js 24 LTS release (24.15.0 or later in the 24 series) with its bundled npm. Open the repository folder in Windows Command Prompt, PowerShell or a terminal. Install the locked dependencies once, then run the entire suite.

```sh
npm ci
npm test
```

**Test command** — `npm test` runs Vitest once in Node. It needs no browser, store, Shopify CLI or network connection after installation.

Run `npm run dev` and open the local URL Vite prints. Stop the server with Ctrl+C. If PowerShell blocks the npm script, use `npm.cmd ci`, `npm.cmd test` and `npm.cmd run dev`, or use Command Prompt.

## 20-second demo

| Time | Action and result |
| --- | --- |
| 0–5 s | Select **Reset**. On 2027-01, raw USD `0.1` × 100 matches $10.00. |
| 5–10 s | Select **2027-04** only. The raw value is now `10.0`. The Function reads $1,000.00 and flags a mismatch. |
| 10–15 s | Turn off **Old ×100 workaround**. The same raw input now reads $10.00. |
| 15–20 s | Choose **JPY**, then switch back to **2027-01**. Raw `1000` becomes `10.0` even though yen have no cents. |

Tab between controls, use the arrow keys in a radio group and press Space to toggle the workaround. **Reset** restores all defaults and clears edits.

## Synthetic reference results

The [Shopify change notice](https://shopify.dev/changelog/posts/functions-cart-input-corrected-discounts-2027-04) describes three changes to cart input. Affected Functions see the correction when they upgrade to 2027-04 or later. Functions on 2027-01 or earlier keep the old values. **Cart Transform and Fulfillment Constraints are excluded** because their inputs always have empty discount lists.

| Intended | API | Raw fixed amount | ×100 on | ×100 off |
| --- | --- | --- | --- | --- |
| $10.00 | 2027-01 | `0.1` | $10.00 ✓ | $0.10 |
| $10.00 | 2027-04 | `10.0` | $1,000.00 | $10.00 ✓ |
| ¥1,000 | 2027-01 | `10.0` | ¥1,000 ✓ | ¥10 |
| ¥1,000 | 2027-04 | `1000` | ¥100,000 | ¥1,000 ✓ |

A check mark means an exact match. Earlier versions divided fixed `DiscountApplication.value` money amounts by 100 in every currency. Remove old corrections in the same change as the version upgrade.

### Try a custom fixed amount

Expand **Custom amounts** to type both values or choose a [synthetic USD preset](src/examples/custom.ts). Each button keeps the selected API, selects USD, fills both editable fields and sets the workaround. Custom mismatches show the absolute difference.

| Preset | Raw amount | Expected amount | ×100 | Result |
| --- | --- | --- | --- | --- |
| Precision stress test | `999999999999.999998` | `999999999999.999999` | Off | Mismatch by $0.000001 |
| Trailing zeros | `0.2900` | `29.000000` | On | Exact match at $29.00 |
| One millionth | `0.000001` | `0` | Off | Mismatch by $0.000001 |
| Too many decimals | `0.0000001` | `10` | Off | Check input. The seventh decimal place exceeds the limit. |

Try changing the last digit of the stress test’s raw input from 8 to 9. The result switches to **Match**. Press **Reset** to return to the original walkthrough.

- Both fields accept unsigned decimal strings from `0` to `999999999999.999999` inclusive. Use 1–12 ASCII whole digits, then optionally a dot and 1–6 fractional digits. Only zero itself can start the whole part with a zero.
- Examples of rejected input include blanks, `.5`, `1.`, `01`, `-0`, `+5`, `1,50`, `1e2`, `10%`, whitespace and values beyond either limit. Invalid fields pause the reading. Zero must be explicit.
- Each currency has a separate draft. The two versions share its expectation and have independent raw inputs. Switching API selects a raw input. It never rescales a typed value. Closing the editor discards drafts. The page keeps edits in memory and sends nothing over the network.

### Save and reproduce a reading

Select **Download regression report** below the receipt to save the current synthetic case as JSON. This works with the walkthrough, presets and manual edits. Invalid input pauses the reading and disables the download. The file contains just the active case, with no other drafts or timestamps.

1. Select **2027-04** and leave ×100 on. The [report](src/report.ts) records raw `"10.0"`, expected `"10.00"`, interpreted `"1000.00"`, absolute difference `"990.00"` and `match: false`.
2. Try **Custom amounts → Precision stress test**. The report retains the final 8 and 9 and the exact gap `"0.000001"`. All monetary values are decimal strings. The two inputs preserve trailing zeros. Keep these strings intact when moving them between tools.
3. To replay a file, select its `apiVersion` and `currency`, set the switch to `workaroundX100`, then enter `rawAmount` and `expectedAmount` in **Custom amounts**. Compare `interpretedAmount`, `absoluteDifference` and `match` with a fresh download. A match has a zero difference, which is distinct from an invalid case with no reading.

## Design and test coverage

- [Money](src/money.ts) separates the versioned samples from interpretation. The pure interpreter requires a fixed value tagged `__typename: "MoneyV2"`, a USD or JPY `currencyCode` and a decimal string `amount`. Missing values, percentages, unsupported currencies and JavaScript numbers are rejected.
- The parser bounds input length before conversion. It scales the digits to integer millionths using `bigint`. Multiplication, comparison and display preserve all significant digits, including fractions of a yen or a cent. The input bound does not cap the computed product. These are lab limits, with no currency conversion or checkout rounding.
- [Money tests](src/money.test.ts) specify all eight readings independently, including the stale multiplier. A 104-case sweep uses powers of ten to check all supported digit widths and the first rejected widths. Tests also cover explicit zero, sub-cent differences, adjacent values beyond safe integer precision, inherited fields, malformed inputs in both fields and a 100,000-character string.
- [Interaction tests](src/MoneyDemo.test.tsx) use Testing Library and jsdom in Node to operate the React controls. They check the walkthrough, Reset, presets, separate drafts, pasted line breaks, allocation disclosures and decoded report contents. Real browser layout and file downloads are checked separately.
- [Allocation tests](src/allocations.test.ts) assert the lists, identities and sums in both versions. [Rendering tests](src/page.test.tsx) use React’s server renderer in Node to check the initial receipt and decode both JSON download links.

### Synthetic allocations

The page displays and downloads two small, simplified examples of `CartLine.discountAllocations`. Each includes both versions and the expected sum of the **visible** entries. An empty list means no allocations are visible to the Function.

| File | 2027-01 | 2027-04 |
| --- | --- | --- |
| [Bundle](src/examples/bundle.json) | Empty list, $0 visible | Hypothetical $3 and $2 component allocations, $5 visible |
| [Split cart line](src/examples/split-cart-line.json) | The same hypothetical $6 appears on both splits, naïve sum $12 | Only split A shows $6, naïve sum $6 |

[The summation](src/allocations.ts) adds each listed allocation once. The repeated ID illustrates one case. There is no general deduplication rule.

[Shopify CLI already supports running and testing Functions](https://shopify.dev/docs/apps/build/functions/test-debug-functions). This lab contributes reusable cases and expected results. Its JSON describes the lab’s own data shape. The examples have **not** been validated against Shopify CLI, a live store or a specific GraphQL query. Adapt them to your Function’s input query and verify your actual upgrade separately.

## Static build and deployment

1. Run `npm ci`, `npm test` and `npm run build` from the repository root.
2. Run `npm run preview` to check the production build at the printed local URL.
3. For static hosting, set the build command to `npm run build` and the output directory to `dist`. Alternatively, upload the generated `dist/index.html` to the desired path as the directory index. Serve it as HTML on a host that permits inline scripts and styles.

Vite bundles the React and TypeScript page, fonts, artwork, JSON and third-party notices into one HTML file. The built lab makes no runtime network requests. Following a documentation link opens Shopify’s external site.

## Codex use

The solo entrant supplied the problem, cases, requirements and official sources. OpenAI Codex wrote the implementation, original SVG artwork, tests, synthetic fixtures and documentation, created local commits and ran the checks. The project began in a fresh repository during the contest window. No code was taken from the entrant’s older projects. Third-party dependencies include React, Vite, Vitest, Testing Library, jsdom, Lucide and the packaged fonts.
