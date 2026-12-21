# The $1,000 Discount

**Discipline: Precision** · Code Olympics Winter Championship 2026 · Solo entry

A Shopify Function can read a $10 discount as **$1,000** if it keeps the old ×100 workaround after upgrading to API 2027-04. Remove the workaround before upgrading and the same discount reads as **$0.10**.

This offline lab checks two independently supplied API inputs against one expected amount. It explains which of the four migration scenarios match, detects differences down to **0.000001** and exports the cases for replay in Vitest.

**Every example is synthetic.** The amounts represent internal Function readings. No customer is charged. The lab uses no store, account, backend or customer data.

**[Open the live lab](https://the-1000-discount.samq2106.chatgpt.site/)** · [Download the offline ZIP](https://github.com/SaiManas2106/the-1000-discount/releases/latest/download/the-1000-discount-build.zip) and extract it, then open `index.html`.

## Judge guide

[Run the suite](#run-from-a-clean-checkout) with `npm test` after `npm ci`. Try these three experiments in the [live lab](https://the-1000-discount.samq2106.chatgpt.site/) or the offline build.

| Try it | What to look for | Evidence |
| --- | --- | --- |
| Switch to **2027-04**, then turn off **Old ×100 workaround**. | The reading jumps from $10 to $1,000 and returns to $10. The intermediate error is $990. | [20-second demo](#20-second-demo) · [Reader tests](src/money.test.ts) |
| Open **Custom amounts → Precision stress test**. | JavaScript `Number` rounds the two inputs to the same value. The exact reading misses by $0.000001. | [Input limits](#try-a-custom-fixed-amount) · [Independent arithmetic](src/numerical.test.ts) |
| Follow **[When correct totals lie](https://the-1000-discount.samq2106.chatgpt.site/#when-correct-totals-lie)**. Then choose **Edit individual allocations → Swap A and B**. | First, two $5 errors cancel. After the swap on 2027-04, even the line totals pass. Only the ID check catches both wrong amounts. | [Cart walkthrough](#when-correct-totals-lie) · [Replay tests](src/replayIntegration.test.ts) |

**Can the tests catch a broken replay?** [Reproduce fault 31](verification/faults/README.md) to see what happens when the downloaded example ignores the edits. The fault checks are optional.

## Run from a clean checkout

Use a current Node.js 24 LTS release (24.15.0 or later in the 24 series) with its bundled npm. Open the repository folder in Windows Command Prompt, PowerShell or a terminal. Install the locked dependencies once, then run the entire suite.

```sh
npm ci
npm test
```

**Test command** — `npm test` runs the full Vitest suite in Node, including isolated runs of both downloadable examples. It needs no browser, store, Shopify CLI or network connection after installation.

The [Windows and Linux workflow](https://github.com/SaiManas2106/the-1000-discount/actions/workflows/verify.yml) runs the same commands and `npm run build` on clean checkouts. For a check outside the browser, see [what Shopify’s local WebAssembly runner returned](verification/shopify/README.md).

Run `npm run dev` and open the local URL Vite prints. Stop the server with Ctrl+C. If PowerShell blocks the npm script, use `npm.cmd ci`, `npm.cmd test` and `npm.cmd run dev`, or use Command Prompt.

## 20-second demo

| Time | Action and result |
| --- | --- |
| 0–5 s | Select **Reset**. On 2027-01, raw USD `0.1` × 100 matches $10.00. |
| 5–10 s | Select **2027-04** only. Raw `10.0` now reads $1,000.00. The receipt shows a **$990.00** gap. |
| 10–15 s | Turn off **Old ×100 workaround**. The same raw input now reads $10.00. |
| 15–20 s | Choose **JPY**, then switch back to **2027-01**. Raw `1000` becomes `10.0` even though yen have no cents. |

Tab between controls, use the arrow keys in a radio group and press Space to toggle the workaround. **Reset** restores the money walkthrough and clears its edits. **Reset cart** acts only on the separate allocation experiment. In forced colors an underline marks the active choice. The receipt and downloads update immediately. A separate screen reader summary waits 250 ms for typing to settle.

**See both mistakes together.** Select **Reset**, expand **Migration comparison** below the receipt and choose **Download migration report**. The four rows show the two correct $10 readings alongside the $990.00 overstatement and $9.90 understatement. Every mismatch on the receipt shows the absolute difference, even with both editors closed.

**Try a less obvious failure.** Select **Hidden precision gap** in that same panel. The final row misses by $0.000001. Change only the 2027-04 input from `12.000001` to `12.00` and the row matches. Export again to see which input you changed.

## When correct totals lie

A passing total can hide two wrong lines. Try the [interactive generator](https://the-1000-discount.samq2106.chatgpt.site/#when-correct-totals-lie) below the allocation examples. This separate synthetic USD cart uses a **$5 split** so the two errors cancel exactly. The original $6 split example stays independent.

| Line | Expected | 2027-01 | Visible minus expected | 2027-04 |
| --- | --- | --- | --- | --- |
| Bundle ($3 + $2) | $5.00 | $0.00 | −$5.00 | $5.00 |
| Split A | $5.00 | $5.00 | $0.00 | $5.00 |
| Split B | $0.00 | $5.00 | +$5.00 | $0.00 |
| **Total** | **$10.00** | **$10.00** | **$0.00** | **$10.00** |

1. Select **Generate hidden failure**. Enter any two component amounts. The [generator](src/allocationCheck.ts) sets the split amount to their sum. The old input exposes the split twice and hides the bundle. The expected cart counts the bundle once and the split once. The totals agree, even though the old bundle and split B both fail.
2. Select **Break cancellation by $0.000001**. The split stays fixed while component B increases by one millionth. With the defaults, the old total stays **$10.00** and the expected and corrected totals become **$10.000001**. Switch back to restore the tie. Neither button changes the original fields.
3. Choose **Generate hidden failure** again, then **Edit individual allocations → Swap A and B**. On the default 2027-04 bundle, A now shows $2.00 and B shows $3.00. The **Total only** and **By line** checks pass. **By ID** fails. Each amount belongs to a specific component.
4. Save **Download cart** and **Download Vitest example** together in a Vitest project, keeping [`synthetic-allocation-check.json`](src/examples/synthetic-allocation-check.json) and [`checkAllocations.test.ts`](src/examples/checkAllocations.test.ts) as their filenames. Run `npx vitest run checkAllocations.test.ts` with Vitest installed. In this repository, `npm test` already includes the default pair.

Each component uses the same unsigned decimal format as the money inputs. Their sum must be between `0.000001` and `999999999999.999999` inclusive. A zero sum cannot hide an error. If B is already at the maximum, the extra millionth goes to A. The report preserves both original strings, identifies the increased component and records signed differences at full precision.

### Test your own synthetic allocations

Select an API and a line in **Edit individual allocations**. Change amounts, add an allocation or remove one. The editor keeps the expected cart fixed. The table shows the selected API first with its signed error (observed minus expected). The explanations use the observed differences. Expand **Allocation differences** when line amounts disagree to see which IDs are affected.

| Try this from the default editor | Total only | By line | By ID |
| --- | --- | --- | --- |
| 2027-04 · Bundle · swap the $3 and $2 components | Pass | Pass | Fail |
| 2027-04 · Split B · add an Offer of `0` | Pass | Pass | Fail |
| 2027-04 · Split A · change the Offer to `5.000001` | Fail | Fail | Fail |
| 2027-01 · select **Use expected** | Pass | Pass | Pass |

Use **Restore API** between experiments to clear edits on the selected version. **Use expected** sets all three lines of that version to the target. The two versions have separate edits. **Generator** displays and exports the unedited example. Returning to the editor restores your manual amounts and removals. Changing the generator updates the targets and untouched allocations. **Reset cart** clears both sets of edits and restores the default components.

Each of the three allocation IDs (Component A, Component B and Offer) can appear once per line in this model. Amounts use the same decimal bounds as the components. An empty field blocks the edited report, including when the error is on a different line or API. A link takes you back to that field. Explicit zero keeps the ID present. **Remove** makes it absent. Sums may exceed the single-input bound.

The synthetic allocation report uses schema version 2. It records the target allocations and both API snapshots. Each includes edits keyed by line and allocation ID (original decimal text or `null` for removal), visible allocations, signed differences, three verdicts, a list of issues and an explanation. The [standalone test](src/examples/checkAllocations.test.ts) independently reconstructs the target and both observations, applies the recorded edits and checks the IDs, amounts, issues and verdicts. It accepts reordering and rejects duplicate or missing lines. The lab tests the wording separately.

A passing replay confirms that the results follow from the supplied inputs, including any predicted failures. The editor models three synthetic lines with fixed identities. It cannot import a live cart, validate the original assumptions or infer a general rule for removing duplicates.

The [integration test](src/replayIntegration.test.ts) runs the portable allocation test against two generated reports and two altered copies in temporary folders. It accepts a recorded component swap and a recorded removal. It rejects copies where only the edit log changes, either by one millionth on 2027-04 or from removal to explicit zero on 2027-01. The test checks which API reported the disagreement, so an unrelated crash cannot pass as a successful rejection.

## Check an upgrade in your own project

1. Define a synthetic fixed discount and its expected amount in advance. Capture the raw `DiscountApplication.value` money amount for the same test cart on each API independently. Keep the currency and test conditions fixed.
2. In **Migration comparison**, enter the two raw strings and your expectation. Compare **Before upgrade** with **Complete migration**. Investigate any mismatch before changing the workaround. The middle rows show what each change does on its own.
3. **Download migration report** and [replay the four cases in Vitest](#use-a-download-in-your-own-vitest-suite). Connect the readers to your code. A passing replay can reproduce a known mismatch. Before shipping, [check the corrected reader against the cart](src/examples/verifyCart.test.ts) using the currency and amount you chose in advance.
4. Verify the upgraded Function with your own input query and [Shopify’s testing tools](https://shopify.dev/docs/apps/build/functions/test-debug-functions). The lab cannot check a live Function.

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

**Why exact arithmetic matters.** The stress test shows how JavaScript `Number` rounds both inputs to 1,000,000,000,000. The receipt still detects the $0.000001 gap. Change the raw input’s last digit from 8 to 9 and the result switches to **Match**. Try **Trailing zeros** for the opposite error. JavaScript computes `0.29 * 100` as `28.999999999999996`, while the exact result is $29.00.

The comparison appears only when the two methods disagree on a valid reading. It uses floating point for illustration only. The verdict, difference and downloads always use exact amounts. Select **Reset** to restore the walkthrough.

- Both fields accept unsigned decimal strings from `0` to `999999999999.999999` inclusive. Use 1–12 ASCII whole digits, then optionally a dot and 1–6 fractional digits. Only zero itself can start the whole part with a zero.
- Examples of rejected input include blanks, `.5`, `1.`, `01`, `-0`, `+5`, `1,50`, `1e2`, `10%`, whitespace and values beyond either limit. Invalid fields pause the reading. Zero must be explicit.
- Each currency has a separate draft. The two versions share its expectation and have independent raw inputs. Switching API selects a raw input. It never rescales a typed value. Closing either panel preserves both drafts and their input origins. **Reset** clears the money and migration edits. Drafts live in memory until you reset or reload the page.

### Compare a migration

Expand **Migration comparison** to enter a raw value for each API and one expected amount. The comparison shares the walkthrough’s currency and values. Each field shows its own source. **Sample** marks an untouched reference value, **Preset** marks a value loaded by a preset button and **Manual** marks an edit, even if you retype the original digits. Changing one raw amount leaves the other alone. Collapsing the comparison preserves drafts.

Try a [one-click case](src/examples/migrations.ts) in USD or JPY. Each button replaces the three amounts for the selected currency and leaves the API and workaround controls alone. The table computes all four combinations.

| Synthetic case | 2027-01 raw | 2027-04 raw | Expected | What to look for |
| --- | --- | --- | --- | --- |
| Successful migration | `0.1200` | `12.00` | `12.00` | The first and last rows match. |
| Unexpected input | `0.1200` | `0.1200` | `12.00` | The new capture still needs ×100. Verify its source. |
| Reversed inputs | `12.00` | `0.1200` | `12.00` | Only the two partial changes match. Check the version labels. |
| Hidden precision gap | `0.1200` | `12.000001` | `12.00` | Rounding to two places would conceal the error. |

Select **JPY** and **Hidden precision gap** to reproduce these readings.

| Scenario | API | ×100 | Internal reading | Absolute difference |
| --- | --- | --- | --- | --- |
| Before upgrade | 2027-01 | On | ¥12 | ¥0 |
| Upgrade API only | 2027-04 | On | ¥1,200.0001 | ¥1,188.0001 |
| Remove ×100 only | 2027-01 | Off | ¥0.12 | ¥11.88 |
| Complete migration | 2027-04 | Off | ¥12.000001 | ¥0.000001 |

Only the first reading matches. Change the corrected raw to `12` to see the last row match too. Providing both raw inputs lets the lab detect an unexpected value after an upgrade. It never derives one input from the other.

**A limit you can reproduce.** Select **Hidden precision gap** again and change only the expectation to `12.000001`. Now the last row matches and the first misses by `0.000001`. In this lab the smallest raw step is `0.000001`, so ×100 readings advance by `0.0001`. The two nearest old inputs, `0.120000` and `0.120001`, give `12` and `12.0001`. The exact input `0.12000001` exceeds the lab’s six-place limit. This limit applies to both currencies and makes no assumption about Shopify’s storage precision.

**Download migration report** saves one synthetic JSON file with the shared currency, expected string and four scenarios. Each includes the API, raw string, workaround, exact reading, absolute difference and verdict. Version 2 adds the `pattern` identifier, the on-screen `explanation` and `inputOrigins` for `2027-01`, `2027-04` and `expected`. Each origin records its `source` (`sample`, `manual` or `preset`). Preset values also carry the button name in `preset`. The separate single-reading report stays at version 1.

Invalid input in any of the three fields hides the table and blocks the migration download. The separate receipt can still report a valid active case if only the other API’s input is invalid. All results describe the supplied data and cannot establish that a live Function is safe to upgrade.

#### All 12 migration patterns

Try these synthetic inputs in either USD or JPY. With a positive expectation, each API can match with ×100 on, off or neither. That gives nine combinations. With an expectation of zero, each API matches with both settings or neither. Three of those combinations are new because `no-match` already exists.

| Report pattern | 2027-01 raw | 2027-04 raw | Expected | What matches and what to check |
| --- | --- | --- | --- | --- |
| `migrate-together` | 0.1 | 10 | 10 | Old with ×100 on and new with it off. Remove ×100 as you upgrade. |
| `partial-changes-only` | 10 | 0.1 | 10 | Old with ×100 off and new with it on. Check for swapped inputs. |
| `both-on` | 0.1 | 0.1 | 10 | Both versions need ×100. Verify the new raw input. |
| `both-off` | 10 | 10 | 10 | Both versions match with ×100 off. Check whether the old input was already corrected. |
| `before-only` | 0.1 | 3.14 | 10 | Only old with ×100 on. Verify the new input against the expectation. |
| `upgrade-only` | 3.14 | 0.1 | 10 | Only new with ×100 on. Check the versions and expectation. |
| `remove-only` | 10 | 3.14 | 10 | Only old with ×100 off. Verify both raw inputs. |
| `complete-only` | 3.14 | 10 | 10 | Only new with ×100 off. Check why the old version never matched. |
| `no-match` | 3.14 | 3.14 | 10 | Neither version matches. Check all three inputs. |
| `all-zero` | 0 | 0.00 | 0 | All four readings match. Try a nonzero amount to distinguish the settings. |
| `old-zero-only` | 0 | 1 | 0 | Only old matches with either setting. Check the nonzero new input. |
| `new-zero-only` | 1 | 0 | 0 | Only new matches with either setting. Check the nonzero old input. |

### Use a download in your own Vitest suite

[This working example](src/examples/replayMigration.test.ts) imports the [default USD migration download](src/examples/synthetic-migration-USD.json). It runs as part of `npm test`. A separate interface test checks the saved file against a fresh export.

The standalone example requires exactly one row for each combination of API version and ×100 setting, with the corresponding scenario name. Counting four rows alone would let a duplicate replace a missing scenario. The example tests shuffled, missing, extra, duplicate and mislabeled rows.

The [integration test](src/replayIntegration.test.ts) runs unchanged copies of the example against six temporary JSON files. A reordered export must pass. The other five contain a missing row, a duplicate, a string in place of a boolean or inconsistent raw text for either API. The example records a rejection code in Vitest’s test metadata. This lets the integration test distinguish the expected rejection from an unrelated failure even if test names and error messages change.

The replay checks synthetic version 2 reports in USD or JPY. Both rows for one API must use the same raw string, including trailing zeros. Money fields must be decimal strings. Inputs allow up to 12 whole digits and computed amounts allow up to 14 after scaling. The replay checks the readings, gaps and verdicts. The pattern identifier, explanation and input origins are outside the standalone check. The lab tests those separately.

1. Select **Reset → Migration comparison → Download migration report**. The four rows contain the raw inputs and expected results for both readers.
2. Read the example or copy it and the JSON into an existing Vitest project. The example uses only Vitest and the file. The legacy reader applies ×100. It reads $10 before the upgrade and $1,000 after it. The corrected reader reads $10 after the upgrade and $0.10 if used too early.
3. Replace the sample readers with adapters to your own discount logic. Each takes the raw decimal string and returns an integer count of millionths as a `bigint`. Each test checks the exact reading, verdict and gap. The stale case passes the test when it reproduces the $990 discrepancy.

To try a different synthetic case, save a new USD or JPY migration report alongside your copy of the test and update the import. Keep the original file in this repository unchanged so the default walkthrough stays reproducible. The example exercises reader logic locally. It does not execute a Shopify Function.

**Does the corrected reader get the right answer?** A [separate test in this repository](src/examples/verifyCart.test.ts) fixes the synthetic cart at USD 10.00 independently of the download. It reads the upgraded raw capture with the lab’s reader and checks both USD and 10,000,000 millionths. It rejects the stale ×100 result, USD 10.000001 and JPY 10. This is the check to adapt to your own reader alongside the replay.

### What ran in WebAssembly

The [local experiment](verification/shopify/README.md) compiled the same [money reader](src/money.ts) for USD and JPY with the workaround on and off. Shopify’s Function Runner reproduced 16 synthetic readings, including the $990.00 gap and a $0.000001 difference. It also rejected an empty discount list, a percentage and a wrong-currency amount without returning a reading.

**Why fix the cart target in advance?** The same USD reading of `10.000001` misses a `10.00` target and matches a `10.000001` target. Changing the expectation can make a failing case pass without correcting the reader. The experiment keeps those two synthetic carts separate by compiling each distinct currency, target and workaround combination into its own module.

Shopify’s test helper checked the [query](verification/shopify/input.graphql), adapted inputs and expected outputs against its **2026-07 cart validation schema**. The API labels describe synthetic inputs from the change notice. No live Function, 2027-04 schema or Shopify CLI app command was tested. The [offline tests](src/runnerEvidence.test.ts) compare the reports and adapter with the recorded outputs. Regenerating the evidence is optional.

### Save and reproduce a reading

Select **Download regression report** below the receipt to save the current synthetic case as JSON. This works with the walkthrough, presets and manual edits. Invalid input pauses the reading and disables the download. The file contains just the active case, with no other drafts or timestamps.

1. Select **2027-04** and leave ×100 on. The [report](src/report.ts) records raw `"10.0"`, expected `"10.00"`, interpreted `"1000.00"`, absolute difference `"990.00"` and `match: false`.
2. Try **Custom amounts → Precision stress test**. The report retains the final 8 and 9 and the exact gap `"0.000001"`. All monetary values are decimal strings. The two inputs preserve trailing zeros. Keep these strings intact when moving them between tools.
3. To replay a file, select its `apiVersion` and `currency`, set the switch to `workaroundX100`, then enter `rawAmount` and `expectedAmount` in **Custom amounts**. Compare `interpretedAmount`, `absoluteDifference` and `match` with a fresh download. A match has a zero difference, which is distinct from an invalid case with no reading.

## Design and test coverage

- [Money](src/money.ts) separates the versioned samples from interpretation. The pure interpreter requires a fixed value tagged `__typename: "MoneyV2"`, a USD or JPY `currencyCode` and a decimal string `amount`. Missing values, percentages, unsupported currencies and JavaScript numbers are rejected. The workaround requires a boolean even when called from JavaScript. Passing the string `"false"` returns an error because treating it as truthy would apply ×100.
- The parser bounds input length before conversion. It scales the digits to integer millionths using `bigint`. Multiplication, comparison and display preserve all significant digits, including fractions of a yen or a cent. The input bound does not cap the computed product. These are lab limits, with no currency conversion or checkout rounding.
- [Money tests](src/money.test.ts) specify all eight readings independently, including the stale multiplier. A 104-case sweep uses powers of ten to check all supported digit widths and the first rejected widths. Tests also cover explicit zero, sub-cent differences, adjacent values beyond safe integer precision, inherited fields, malformed inputs in both fields and a 100,000-character string.
- [Independent numerical tests](src/numerical.test.ts) shift decimal digits and group them manually to predict results without calling the production parser, multiplier or formatter for expected values. The deterministic sweep covers 512 raw strings × two currencies × two switch states × two expectations, or 4,096 valid readings. A further 2,048 checks insert forbidden characters in either field. These are cases inside five Vitest tests, with no external service, random seed or extra command.
- [Drafts](src/drafts.ts) keep each currency's values and input origins together. [Draft tests](src/drafts.test.ts) cover clearing a field, retyping unchanged digits and editing a preset without changing the prior snapshot.
- [Interaction tests](src/MoneyDemo.test.tsx) use Testing Library and jsdom in Node to operate the React controls. They check the walkthrough, Reset, presets, separate drafts, status updates during rapid edits, pasted line breaks, allocation sums by API row and a fractional JPY export replayed after Reset. Real browser layout and file downloads are checked separately.
- [Migration tests](src/migration.test.ts) check both error directions, exact exports, large products and invalid inputs. [Comparison controls](src/MigrationComparison.test.tsx) cover the displayed rows, keyboard access, shared edits, per-currency drafts, report recovery and cases where zero or all four readings match.
- [Explanation tests](src/migrationAdvice.test.ts) check all 12 patterns in USD and JPY, their four verdicts, the exported advice and its independence from row order. They also check a zero expectation with no matches. [Origin tests](src/inputOrigins.test.tsx) verify per-field sources across retyping, presets, currency changes and Reset.
- [Allocation tests](src/allocations.test.ts) assert the lists, identities and sums in both versions. [Rendering tests](src/page.test.tsx) use React’s server renderer in Node to check the initial receipt and decode both JSON download links.
- [Generator tests](src/allocationCheck.test.ts) check cancellation, signed differences, input limits and line identity. [Edit tests](src/allocationEdits.test.ts) cover component swaps, misplaced offers, zero versus absence, repairs, generated explanations and the sum of nine maximum amounts. [Interface tests](src/AllocationLab.test.tsx) compare the actual downloads with the saved pair, exercise the keyboard and check invalid data and recovery.
- The [offline build test](src/build.test.ts) builds the single HTML file in memory and checks its first 1,024 bytes for the UTF-8 declaration. It also checks the inline application and the six bundled license notices. No previous build is required.

### Synthetic allocations

The page displays and downloads two small, simplified examples of `CartLine.discountAllocations`. Each includes both versions and the expected sum of the **visible** entries. An empty list means no allocations are visible to the Function.

| File | 2027-01 | 2027-04 |
| --- | --- | --- |
| [Bundle](src/examples/bundle.json) | Empty list, $0 visible | Hypothetical $3 and $2 component allocations, $5 visible |
| [Split cart line](src/examples/split-cart-line.json) | The same hypothetical $6 appears on both splits, naïve sum $12 | Only split A shows $6, naïve sum $6 |

[The summation](src/allocations.ts) adds each listed allocation once. The repeated ID illustrates one case. There is no general deduplication rule.

[Shopify CLI already supports running and testing Functions](https://shopify.dev/docs/apps/build/functions/test-debug-functions). This lab contributes reusable cases and expected results. Its JSON uses the lab’s own data shape. The local WebAssembly experiment covers adapted fixed-amount inputs only. The allocation examples and generated carts have **not** been validated against Shopify CLI, a live store or a specific GraphQL query. Adapt them to your Function’s input query and verify your actual upgrade separately.

## Static build and deployment

1. Run `npm ci`, `npm test` and `npm run build` from the repository root.
2. Run `npm run preview` to check the production build at the printed local URL.
3. For static hosting, set the build command to `npm run build` and the output directory to `dist`. Alternatively, upload the generated `dist/index.html` to the desired path as the directory index. Serve it as HTML on a host that permits inline scripts and styles.

Vite bundles the React and TypeScript page, fonts, artwork, JSON and third-party notices into one HTML file. The built lab makes no runtime network requests. Following a documentation link opens Shopify’s external site.

## Project development and AI assistance

I selected Shopify’s 2027-04 discount correction as the problem for my Precision entry and defined the project’s scope, functional requirements, expected results and acceptance criteria.

My aim was to create a practical regression lab that developers could use to understand the migration risk, reproduce incorrect calculations and verify expected behaviour independently.

I established the requirements for exact decimal arithmetic, currency-specific examples, invalid-input handling, offline operation and reproducible testing. Throughout development, I directed multiple rounds of evaluation and prioritized improvements based on the championship’s judging criteria.

These decisions shaped the migration comparison, precision stress tests, downloadable regression reports, independent numerical verification and deliberate fault-detection exercises.

I used OpenAI Codex extensively as an AI development tool. Codex generated the implementation, automated tests, synthetic fixtures, original SVG artwork and documentation. It also suggested technical improvements, reviewed the implementation, created local commits and executed verification checks.

The project was developed from a fresh repository during the competition window. No code was reused from my previous projects.

Third-party dependencies include React, Vite, Vitest, Testing Library, jsdom, Lucide and the packaged fonts.
