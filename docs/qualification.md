# Qualifying TastePro 2.x

**2.0.0-alpha.2 is for local evaluation.** Stable requires evidence that agents
using the MCP alone produce better work on web, iOS and Android. Keep the
optional skill out of that comparison. Client agents do the reasoning and
visual inspection. URL audits remain opt-in. Managed hosting is a separate
qualification effort after local npm, standalone binaries and self-hosted HTTP.

## What changed on the development set

The same 180 distinct briefs ran against Alpha 1 and Alpha 2. Both used
snapshot `10cd62a094c3ae0f661cbec4bf0f08e30438df77c281d607a3794ea4d575030b`.
The fixture SHA-256 is `4d04f2d269b1a26148bc7f7ef57cb06bc2b46eca65769bbc3bb31dbe76ec597e`.

| Observation                                                                     | Alpha 1 | Alpha 2 |
| ------------------------------------------------------------------------------- | ------: | ------: |
| Exact task, mode, platform and surface on clear briefs                          | 149/175 | 175/175 |
| Expected pack among first three recommendation citations                        | 163/175 | 175/175 |
| Clarification on deliberately vague prompts                                     |     5/5 |     5/5 |
| Phone and wide layouts differ and phone wording passes the compact layout check |   0/180 | 180/180 |
| Valid pack provenance and response within estimated budget                      | 180/180 | 180/180 |

The fixtures informed development. The paired probe changes both audience
and layout constraints and checks text with a regular expression. It cannot
establish rendered usability, generalization or agent behavior. The catalog
snapshot is unchanged between these two runs. New guidance is authored in
the engine, including 22 application workflows, seven website families and
nine component families.

## Reproduce locally

1. In a fresh checkout run `bun ci`, `bun audit`, `bun run typecheck`,
   `bun run lint`, `bun run validate --json`, `bun run test`,
   `bun run build`, `bun run smoke:http`, `bun run smoke:oauth:local`
   and `bun run test:coverage`. Use the Keycloak compose fixture for
   `bun run smoke:oauth`. Keep all test endpoints on loopback.
2. Run `bun run eval:baseline`. To compare an earlier build, append its
   absolute path to `dist/index.js` to the same command from this checkout.
   The reports in `artifacts/alpha2/development-<version>.json` are exclusive.
   Compare fixture and snapshot hashes before comparing outcomes.
3. Run `bun run eval:inventory`. The report covers 1,007 packs. The canonical
   cue sweep reached 88 distinct packs. Of 159 app patterns, 134 lack a
   dedicated upstream phone field. Two summary pairs exceed or meet the
   0.8 token overlap threshold. Review these and 29 source contrast warnings
   manually. Prioritize cited packs for licensing, correctness, applicability
   and native review. No independent editorial approvals are recorded.
4. Run `bun run eval:performance 60` for the short serial HTTP probe or pass
   `3600` for an hour. The short local sample completed 19,232 calls per
   tool with design p95 of 0.68 ms. Resident memory started near 99 MB,
   peaked near 164 MB and ended near 157 MB. This includes both client and
   server. Long runs, concurrency, cold starts and independent processes
   remain to be measured before capacity claims.
5. Build all four targets with `bun run build:binaries:all`. Set
   `TASTEPRO_BINARY` for `bun run smoke:binary` on each corresponding
   host. Install the packed npm archive in a clean project, verify both
   imports, CLI, real stdio and discovery. Check version and content hash.
   Exercise HTTP, stdio and browser audit images locally. Repeat all checks
   on the proposed release revision and rehearse rollback.

## Reference checks

Run `bunx playwright install chromium firefox webkit` and `bun run verify:web`.
The 12 hand-built references exercise inbox, ledger, inventory, checkout,
account, analytics, exhibition, shop, editorial, public service, dialog and
finder tasks. Chromium, Firefox and WebKit each run four widths (360, 768,
1280, 1440), two appearances and two motion preferences. The narrow dark
normal-motion configuration also sets RTL and 200% root font size. The
reduced-motion runs save 288 initial captures under `artifacts/alpha2/web/`.
The separate browser audit renders submitted HTML with scripting disabled.
Inspect interaction states, localized copy, browser zoom and assistive input
separately. These are reference checks, independent of generated interfaces.

SwiftUI and Compose each include six flows and UI test source. Only Swift
syntax was checked locally. CI builds the test targets. A successful build
alone cannot qualify either platform.

1. Generate NorthDesk with XcodeGen in `examples/ios`. Run the NorthDesk
   test scheme on both an iPhone and an iPad simulator.
2. Use JDK 17, Gradle 8.13 and Android SDK 35. With a phone and tablet
   connected, run `gradle -p examples/android connectedDebugAndroidTest`.
3. Confirm draft isolation, offline recovery, a single successful retry,
   settlement undo, partial stock retry, checkout validation, a seat
   conflict and metric switching. Repeat under rotation, larger text,
   dark mode, keyboard and back navigation. Check VoiceOver and TalkBack
   labels, ordering, focus, targets and announcements.
4. Record build identity, OS, device, actions, failures and captures. Require
   platform specialist review and rerun failed checks after corrections.

## Independent client study

Start with the [local rehearsal and blind review app](rehearsal.md).
The six web jobs are separate from both rounds below. The staged HTML
workflow supports all three studies and withholds reserve assignments
until a disagreement. Use it for reviewer distribution.

Start with `bun run eval:preflight --trial`, then `bun run eval:plan --trial`
and `bun run eval:run --trial`. The last command only stages 18 private
request directories. No model or paid services are invoked. Keep
`artifacts/qualification/trial-v2/private.json` private. Omit `--trial` for
the separate 72-run pilot under `artifacts/qualification/pilot-v2/` after
the trial procedures pass. Neither round counts as held-out confirmation.

- Freeze exact candidate and 1.3.0 baseline artifacts, client and model
  versions, tools, starter fixtures, budgets and task checks first. Compare
  Codex and Claude Code in isolated workspaces with candidate MCP alone,
  legacy MCP or neither. Do not prompt tool invocation. Record natural
  invocation, guidance adoption, build and task failures. Only proceed with
  verified zero incremental cost and independent reviewers.
- For each run retain test logs and a manually checked, anonymized
  `<run-id>/review.png` for successful builds. Supply `outcomes.json` as
  an array with `id`, boolean `success` and `invoked`, numeric `seconds`,
  integer `tokens`, `costUSD` equal to zero and nonempty strings
  `clientVersion`, `model`, `fixture` and `diagnosis`. Run `bun run eval:verify`
  to validate metadata. Independently check the underlying builds and logs.
- Run `bun run eval:blind` to export aliased images with ancillary metadata
  removed. Give each of six independent reviewers only their own assignments.
  Withhold reserve assignments until primary disagreement. Check captures
  for visible identifiers and separately inspect anonymized interaction
  evidence. Judge task completion, hierarchy, legibility, platform fit,
  recovery and accessibility. Record reasons alongside the review.
- Write `votes.json` with pair `id`, assigned `reviewer` and `choice`
  (`left`, `right` or `tie`). Use `bun run eval:score` or `bun run eval:report`
  with the same trial flag. Two primary votes are required when both builds
  succeed. A third resolves disagreement by median. Failed builds lose
  to successful builds and two failures tie. Ties count as half a win.
  Inspect completion, invocation and each client/platform stratum.

## Promotion and rollback

Before beta, close build and interaction gaps, exercise the packages in
real clients and review the blinded pilot. Use the pilot to estimate
variance. Before stable, freeze fresh independent tasks, candidate, minimum
useful improvement, regression limits, sample size and analysis. Require
improvement against both controls on each claimed platform. Account for
dependence by clustering on task. Resolve material regressions and complete
editorial, accessibility and release checks. An optional skill study cannot
substitute for the MCP result.

Follow [release](release.md) only with explicit publication authorization.
Verify signatures, registry transport, installation and discovery externally.
Retain the last verified digests and client configuration. On regression,
pin npm, binaries and self-hosted deployments back to those versions.
Recheck discovery, authorization and a representative task. Discard stale
continuity objects. Move public channel tags only with authorization.
