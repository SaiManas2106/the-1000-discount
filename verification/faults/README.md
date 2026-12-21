# Which mistakes does the suite catch?

All 216 tests passed on the unchanged source. On the v9 release, each of the 31 changes below caused at least one test assertion to fail when applied alone. These are selected examples of regressions. They do not measure the percentage of all possible defects the suite would detect.

## Try one fault

From the repository root, use Node 24 LTS (24.15.0 or later in the 24 series) and run `npm ci` once. The full Precision test command is `npm test`. This extra experiment uses the same installed Vitest and works offline.

```sh
node verification/faults/check.mjs 31
```

**Why 31 matters.** The default cart has no edits. A [replay](../../src/examples/checkAllocations.test.ts) that ignores every edit can still pass that example. Fault 31 replaces `snapshot.edits` with `[]`. The [integration test](../../src/replayIntegration.test.ts) now runs the downloaded test with two edited carts and two damaged copies.

| Recorded action | Expected replay |
| --- | --- |
| Swap A and B on 2027-04. The total and line checks pass, but two IDs have the wrong amounts. | Pass. The recorded edits explain the mismatch. |
| Change only the first recorded edit from `2.00` to `2.000001`. | Reject. The observed amount no longer follows from the 2027-04 edits. |
| Remove the offer on split B on 2027-01. | Pass. The old input now shows only the $5 offer on split A. |
| Replace only the recorded removal (`null`) with `"0"`. | Reject. The 2027-01 edit now describes a different cart. A zero amount keeps the ID present. |

The expected output for fault 31 identifies `src/replayIntegration.test.ts` and ends with `1/1 selected faults caught.` The checker exits successfully when it detects the requested fault. Your working files stay unchanged.

## Reproduce the table

Replace `31` with any ID below, or use `all` for one baseline and 31 sequential runs. The full experiment runs the suite 32 times. Allow space for one temporary copy of the source and installed dependencies at a time.

```sh
node verification/faults/check.mjs all
```

The [checker](check.mjs) copies the files into a fresh temporary directory for each run. Each [exact substitution](cases.json) must match once. Every run must collect the same tests as the passing baseline. A crash, missing test or timeout cannot demonstrate detection. Set the environment variable `FAULT_DETAILS` to `1` to print the affected test names as JSON after each fault.

**How to read the counts.** The last column counts tests with assertion failures. Other failures, such as a UI test being unable to find an element, can raise the total failed count. A single precise assertion can catch a defect. The counts come from Linux with Node 24.22.3 and Vitest 5.1.2.

| ID | Single change in the temporary copy | Tests with assertion failures |
| ---: | --- | ---: |
| 1 | Change the money multiplier from 100 to 10. | 44 |
| 2 | Compare large amounts using floating point. | 9 |
| 3 | Convert a missing amount to zero. | 21 |
| 4 | Sum only the first cart line. | 3 |
| 5 | Reset to the newer API. | 2 |
| 6 | Invert the preset workaround. | 5 |
| 7 | Make the workaround switch ignore clicks. | 8 |
| 8 | Overwrite both raw API values with one edit. | 6 |
| 9 | Swap old and corrected allocation rows on screen. | 4 |
| 10 | Drop the fractional part of a JPY export. | 6 |
| 11 | Recommend upgrading without checking the original reading. | 4 |
| 12 | Accept a missing scenario when the row count looks right. | 5 |
| 13 | Skip the scenario check on the imported report. | 1 |
| 14 | Compare raw captures only by numeric value, losing trailing zeros. | 1 |
| 15 | Skip the independent cart currency check. | 1 |
| 16 | Keep a stale amount when a field is cleared. | 11 |
| 17 | Announce intermediate readings after typing stops. | 1 |
| 18 | Accept the wrong currency in the WebAssembly adapter. | 1 |
| 19 | Treat a nonempty string as a boolean multiplier flag. | 1 |
| 20 | Report the wrong reason for a missing scenario. | 5 |
| 21 | Reuse a compiled module with a different target. | 1 |
| 22 | Trust the total as proof that every line matches. | 15 |
| 23 | Move the split with the bundle when breaking cancellation. | 7 |
| 24 | Display a positive sign for a line shortfall. | 17 |
| 25 | Trust the total in the portable test when checking lines. | 2 |
| 26 | Keep the generator stuck in the hidden failure mode. | 3 |
| 27 | Trust line sums as proof that all allocation IDs match. | 5 |
| 28 | Drop an allocation when its amount is the string `"0"`. | 2 |
| 29 | Reverse shortfalls and overstatements in the explanation. | 10 |
| 30 | Discard edits on the other API when changing one version. | 1 |
| 31 | Ignore recorded edits in the portable allocation test. | 1 |
