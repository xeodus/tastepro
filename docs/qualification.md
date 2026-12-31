# Qualifying TastePro 2.x

**Decision for 2.0.0-alpha.1** — suitable for local evaluation. Keep stable
distribution and public quality claims on hold. No comparative design result
has been measured. Managed hosting requires a separate decision.

## Evidence and limits

| Area         | Local evidence                                                                                                                                                                   | Still required                                                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guidance     | Twelve application workflows exercised across web, iOS and Android, six website families and nine component families. Tests include constrained budgets and alternative wording. | Independent briefs, conflict cases, real project extensions and review of each claimed workflow.                                                   |
| Catalog      | 1,007 entries, 40 seed playbooks, 104 web guidelines. Two offline generations produced the same hash.                                                                            | Review applicability, licensing and weaknesses for each release. The 29 source contrast warnings remain visible through `bun run validate --json`. |
| Web          | Interactive inbox, settlement and exhibition references in Chromium, Firefox and WebKit at 360 and 1280 CSS pixels.                                                              | More task coverage, zoom, localized and RTL layouts, accessibility review, and rendered agent outputs.                                             |
| Native       | SwiftUI and Compose source projects for inbox and settlement. Swift syntax parsed locally.                                                                                       | Build both projects, test on phones and tablets and review with platform specialists.                                                              |
| Protocol     | Legacy SDK clients, modern protocol probes, HTTP and local OAuth checks.                                                                                                         | Real client invocation, Keycloak and container runs on the exact candidate.                                                                        |
| Distribution | Local CLI, npm tarball and four cross-compiled binaries. The host binary passed a stdio smoke from outside the repository.                                                       | Other host targets, image checks, authorized signing, public installation and rollback rehearsal.                                                  |

Application coverage includes support triage, reconciliation, billing, deployment
health, analytics, inventory, transfers, checkout, intake, onboarding, workflow
editing and order fulfillment. These are authored routing rules with shared
platform guidance. Thirty-six combinations do not imply 36 tested applications.
Website families cover editorial, hospitality, shops, portfolios, public
services and marketing. Component families cover dialogs, forms, search,
navigation, tables, feedback, buttons, charts and media.

## Reproduce locally

From the source checkout, install with `bun ci`. Run `bun audit`,
`bun run typecheck`, `bun run lint`, `bun run validate --json`, `bun run test`
and `bun run test:coverage`. Build with `bun run build` before HTTP,
OAuth and package checks. Exercise `bun run smoke:http`,
`bun run smoke:oauth:local`, `bun run build:binaries:all` and
`bun run smoke:binary`. Install the tarball into a fresh project and verify
both public imports, the CLI and MCP discovery. See CI for container checks.
Compare the exact version and content hash across artifacts.

Install the pinned browsers with `bunx playwright install chromium firefox webkit`
and run `bun run verify:web`. The script exercises per-ticket drafts, failed
delivery and retry, resolve and undo, partial matching and reversal, and an
unavailable visit date. It checks overflow and saves 18 screenshots under
`artifacts/qualification/web/`. These references are hand-authored controls.
The browser audit separately renders submitted HTML with JavaScript disabled.

For iOS, generate the project with XcodeGen in `examples/ios` and open
`NorthDesk.xcodeproj`. For Android, open `examples/android` with JDK 17,
Gradle 8.13 and Android SDK 35. Use the CI compile commands first. Then:

1. Edit one draft, switch tickets and return. Simulate an outage, send,
   restore connectivity, retry and confirm a single reply.
2. Match both amounts and undo the second. Confirm USD 75.00 remains.
3. Repeat while resizing, rotating, increasing text size, switching
   appearance, using an on-screen keyboard and navigating back. Check
   VoiceOver or TalkBack labels, reading order, target sizes and announcements.
4. Store the build identity, device and OS, actions, results and captures.
   A compile result alone cannot qualify a platform.

## Comparative pilot

Run `bun run eval:pilot plan` once in a fresh checkout. Files are exclusive
under `artifacts/qualification/pilot/`. Keep `private-runs.json` private.
The planner randomizes 72 jobs across six briefs, two clients, two repetitions
and three arms. It invokes no models. Record the candidate digest, exact
1.3.0 baseline, client and model versions, starter projects, budgets and
test criteria before execution. Use isolated workspaces and the same tools
and budgets across arms apart from the treatment. Capture invocation and
whether guidance was followed. Do not quietly discard build failures.

- Save `outcomes.json` as an array with one record per run. Fields are
  `id`, boolean `success` and `invoked`, and numeric `seconds`, `tokens`
  and `costUSD`. Success requires a working build and the agreed task check.
- Give reviewers only the relevant entries in `blind-pairs.json` and anonymized
  artifacts keyed by run ID. Remove tool traces, file metadata and identifying
  copy. Compare task completion, hierarchy, legibility, platform fit, recovery
  and accessibility. Record reasons separately. Assign two independent
  reviewers per successful pair and a third on disagreement.
- Save `votes.json` as an array of pair `id`, distinct `reviewer` and `choice`
  (`left`, `right` or `tie`). Run `bun run eval:pilot score`. Failed builds
  lose to successful builds and two failures tie. Ties count as half a win.
  Report completion separately. Review the raw outcomes by client and platform.

These six briefs and the routing regressions are development material. Reserve
fresh tasks for the confirmatory study. Use the pilot to estimate variance
and cost, then freeze the candidate, minimum useful improvement, acceptable
regressions and sample size before collecting new results. Compare against
both controls using uncertainty estimates clustered by task. Repeated builds
of one brief are dependent observations.

## Promotion and rollback

1. Before beta, close platform build and interaction gaps, exercise the
   packages in real clients, inspect the blinded pilot and correct failures.
2. Before stable, require independent content review, the held-out comparison
   for each claimed platform and passing release jobs. Resolve material
   regressions or narrow the claims with explicit approval.
3. Follow [release](release.md) only with publication authorization. Verify
   signatures, registry transport, installation and discovery from outside the
   checkout. Retain the prior version, signed digests and client configuration.
4. On regression, pin clients and self-hosted deployments back to the last
   verified version and digest. Recheck discovery, auth and a representative
   task. Discard incompatible continuity IDs. Move public channel tags only
   with authorization. There is no runtime database migration.
