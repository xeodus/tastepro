# Local web rehearsal

The first question is whether a fresh workspace receives the assigned tool
surface and whether a reviewer can complete a blind comparison. Protocol
checks and practice votes cannot establish design effectiveness.

## Try the reviewer experience

Run `bun run eval:review demo` and open `artifacts/review-practice/index.html`.
It is a self-contained local file. Both samples are hand-built. Try the full
session in each and reserve a step-free alternative. Compare mobile and dark
views, select a preference, explain it and download a practice ballot. Practice
files are rejected by the real scoring path. Drafts use browser storage when
available. Keep the file open until download and use a private device.

Run `bun run verify:review` with the three pinned Playwright browser engines
installed. It exercises the sample pages, local downloads, blind image packets
and failure on damaged images. Test output stays under `artifacts/review-tests`.

## Operator checklist

1. Run `bun run eval:web preflight`. It checks file presence on the local
   PATH without invoking either model client. It cannot verify billing,
   account access or quotas. No command here launches a model. The additional
   spend limit is zero. Keep the real study paused until client execution
   with that guarantee is available.
2. Use a clean Linux build for the Docker architecture (`arm64` or `x64`).
   The candidate executable and checksum manifest live under
   `artifacts/alpha2/bin/tastepro-linux-<arch>` and
   `artifacts/alpha2/SHA256SUMS`. Build the legacy executable from the exact
   `v1.3.0` source at `c9f7dc5401d8e48c9339b8f6b820d12b1150304f` in a
   separate directory. Run `bun ci --ignore-scripts` there and
   `bun scripts/build-binaries.ts --target=bun-linux-arm64` for ARM64.
   Copy its executable to `artifacts/rehearsal/legacy`. Use the corresponding
   x64 target on x64. Keep the local `node:22-bookworm-slim` image available.
3. Run `bun run eval:web prepare` and `bun run eval:web probe`. Both take
   an optional architecture after the action, defaulting to the host.
   Keep the whole `artifacts/rehearsal` directory private. It holds a fresh
   randomized six-run design, both binary digests, probe and Docker image
   identities and six identical starter requests. Reruns check these inputs.
   Archive the directory before changing inputs. The 18-run trial and
   72-run pilot use separate files and assignments.
4. The probe launches disposable, non-root, network-disabled containers.
   Each has a read-only system, temporary working space and at most one
   read-only binary mount. It checks the starter, discovers tools and issues
   a real stdio call in each assisted configuration. No agent or generated
   project runs in the probe. Its discovery calls do not count as natural
   agent invocations. Reports are named `probe-<timestamp>.json`.

## Real runs and review

Before collecting real results, freeze the clients, models, time and token
limits, available tools, starter digest, target viewports and task acceptance
tests. A client executor and a separate environment for testing generated code
are still needed. Preserve the isolation and identical inputs across arms.
Start a new conversation and profile for each job. Keep the private manifest,
other jobs, grading code, personal data, credentials and companion skill out
of the workspace. Never give an agent access to the Docker socket. Log tool
invocation and use separately from the probe. Retain the exact outputs,
test logs, failures and observed costs. Verify task completion independently.

For the web task, check both desktop and phone layouts, full-session recovery,
step-free access information, a successful selection and keyboard operation.
Keep manually inspected captures from matched viewport sizes and states.
Remove visible identifying information before packaging. The packet writer
removes PNG metadata and does not embed generated scripts. Still images can
support visual review only. Retain behavioral evidence separately.

- Use the [outcomes schema](qualification.md#independent-client-study) for all
  six jobs in `artifacts/rehearsal/outcomes.json`. Each successful job needs
  `<run-id>/review.png`. Optional matched views are `mobile.png`, `dark.png`,
  `full.png` and `recovery.png`. Each image has an 8 MB limit.
- Run `bun run eval:review primary web`. Give each assigned independent reviewer
  only their own `primary/rN.html`. Use six distinct people for the panel,
  with two primary votes per successful pair. Do not share the parent directory.
  Place the downloaded JSON ballots in `primary/returned/`.
- Run `bun run eval:review reserve web`. Only disagreements produce reserve
  packets. Use the assigned third reviewer and place returned JSON in
  `reserve/returned/`. Run `bun run eval:review score web`. This verifies
  panel membership, pair identities, complete choices, reasons and matching
  packet fingerprints before writing `votes.json` and `summary.json`.
  Fingerprints detect mismatched files. They do not authenticate people.
- The same three commands accept `trial` or `pilot` instead of `web` for
  the corresponding full study. The older raw `eval:blind` export includes
  reserve assignments, so use the staged HTML workflow for distribution.

Record founder feedback separately unless the founder is a preassigned
independent reviewer. Do not pool this rehearsal with later rounds or draw
a general quality conclusion from one web task.
