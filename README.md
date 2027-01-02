# TastePro

TastePro gives coding agents a starting point for a UI task. The agent inspects
the existing project, requests one design direction, builds the interface and
checks the rendered result. TastePro supplies decisions, source material and
checks from a local snapshot. It runs without a database or a model.

## Try 2.0.0-beta.1

The beta adds `taste_design` for web applications, websites and components.
Native iOS and Android guidance is experimental. Install with Node.js 22 or
newer. The `next` channel tracks prereleases. Examples without a version
use the stable npm channel.

```sh
npx -y tastepro@2.0.0-beta.1 info
npx -y tastepro@2.0.0-beta.1 design "A studio website with exhibitions and workshop bookings" --platform web
codex mcp add tastepro -- npx -y tastepro@2.0.0-beta.1 --stdio
claude mcp add --transport stdio tastepro -- npx -y tastepro@2.0.0-beta.1 --stdio
```

Choose your client and check for `taste_design` after reconnecting. If
TastePro is already configured, update its command in place. For a local
source build use `bun ci`, `bun run build` and `node dist/cli.js --stdio`.

For MCP configuration use `node` as the command and the absolute path to
`dist/cli.js` followed by `--stdio` as arguments. For a self-hosted instance
start with `node dist/cli.js --http` on loopback. To opt into the companion
skill, copy `skills/design-ui-with-tastepro/` into the client's skills directory
after connecting the candidate. Installation alone cannot guarantee invocation.

The candidate covers 22 application workflows, seven website families and
nine component families. [Qualification](docs/qualification.md) separates
routing tests, working references and outstanding client and native evidence.
The impact on the quality of agent-built interfaces remains unmeasured.

## Why it exists

A support inbox needs a queue, a conversation and a reliable way to resume
a draft. A checkout needs an explicit total and recovery from interrupted
payment. TastePro starts with that distinction. Its guidance names what to
place together, what to preserve when space runs out, which states can fail
and how to exercise them. The client decides how to apply it in context.

## Stable quick start

Requirements: Node.js 22 or newer. No account, no API key, and no network access
at runtime.

```bash
npx -y tastepro info
npx -y tastepro audit ./index.html --fail-on error
```

Connect a client:

```bash
claude mcp add tastepro -- npx -y tastepro --stdio
```

Use `codex mcp add`, `opencode mcp add`, or the JSON recipes in
[install.md](docs/install.md). The server defaults to stdio and is meant to be
launched by an MCP client, not used interactively from a shell.

To expose the HTTP transport locally:

```bash
npx -y tastepro --http --host 127.0.0.1 --port 3000
curl http://127.0.0.1:3000/healthz
```

The response includes the content hash, catalog counts, quality mix, and
validation warning count.

### Development

Requirements: Bun 1.4.4 or newer.

```bash
bun ci
bun run build
bun dist/cli.js info
```

### Build a standalone binary

The binary embeds the content snapshot; users do not need Bun, Node, npm, or a
`content/` directory.

```bash
bun run build:binaries
./dist-bin/tastepro-darwin-arm64 info
./dist-bin/tastepro-darwin-arm64 --stdio
```

The target suffix matches the build host (`darwin-arm64`, `darwin-x64`,
`linux-x64`, `linux-arm64`). `bun run smoke:binary` runs the built binary over
real MCP stdio from a temporary working directory, proving the embedded content
is used.

### Install as a command

```bash
npm install -g tastepro
tastepro info
tastepro --stdio
```

With Bun: `bun add -g tastepro`. From a checkout: `bun link`.

### Connect a client

- [Install: one line per client](docs/install.md)
- [Client setup: Claude, Codex, OpenCode, Cursor, VS Code, Zed](docs/clients.md)
- [Deployment: Docker, staging, reverse proxy, auth](docs/deployment.md)
- [Content model and authoring](docs/content.md)
- [Architecture and testing](docs/architecture.md)

## What it serves

| Kind          | Count | What it is                           |
| ------------- | ----: | ------------------------------------ |
| `domain`      |    40 | Domains with authored seed playbooks |
| `direction`   |    20 | Complete visual arguments            |
| `palette`     |    56 | Token sets with contrast checks      |
| `type`        |    44 | Display/text pairings with sources   |
| `hero`        |    58 | Hero archetypes and blueprints       |
| `section`     |   185 | Section blueprints by role           |
| `motion`      |    18 | Motion recipes                       |
| `site`        |   202 | Text studies of real sites           |
| `brand`       |    84 | Brand design-system analyses         |
| `guideline`   |   104 | Web-interface audit rules            |
| `reference`   |    25 | Full reference documents             |
| `app-style`   |     7 | App visual systems                   |
| `app-shell`   |     5 | App shell blueprints                 |
| `app-pattern` |   159 | App screen and form patterns         |

Quality mix: 709 verified, 288 reference, 10 incomplete. Incomplete packs are
excluded by default. These labels describe catalog checks. Independent design
review and platform qualification are tracked separately.

The content is committed under `content/generated/`, so the server works
offline. It is generated from the pinned sources by `bun run ingest`; do not
hand-edit generated files.

## Tools

### `taste_design` (2.x)

```json
{
  "brief": "Triage a support inbox and retry a failed reply",
  "platform": "android",
  "surface": "application",
  "mode": "extend",
  "context": {
    "stack": "Jetpack Compose",
    "components": ["ThreadRow"],
    "constraints": ["Keep drafts separate by ticket"]
  }
}
```

Only `brief` is required. Supply one platform per call (`web`, `ios` or
`android`). Use `website`, `application`, `screen`, `component` or
`design-system` for the surface. Modes are `create`, `extend`, `review` and
`redesign`. Use sanitized context, including audience, domain ID and semantic
tokens. Never submit secrets or customer records.

Read assumptions, conflicts and clarification before using the layout, states,
tokens and checks. Fetch selected evidence IDs with `taste_get`. Send
`previous: { snapshot, ids }` on related requests to preserve a compatible style.
Pass `alternatives: true` to request another approach. The default budget is
1,800 estimated tokens, with a range of 512 to 24,000. If required context
cannot fit, shorten it or raise the budget.

### `taste_search`

Search the catalog by product, audience, domain, mood, kind, quality, or source.
Returns compact cards with ids. Defaults: 12 results, 1,400-token budget.

```json
{
  "query": "fintech dashboard",
  "domain": "fintech-payments",
  "kind": "direction",
  "limit": 5
}
```

Search combines all-term retrieval, inferred domain playbooks and an application
pattern when the brief matches a supported workflow. This keeps a query such as
`dark developer tool` from returning a generic portfolio. If the query lands
only on domains without authored playbooks, the response adds same-family
playbooks and lists them in `familyFallback`; these are references, not
domain-specific playbooks.

### `taste_get`

Fetch one or more packs by id.

```json
{
  "ids": ["domain/fintech-payments", "direction/quiet-instrument"],
  "format": "brief"
}
```

Formats:

- `brief` — decision-oriented projection. Default.
- `full` — the complete pack.
- `markdown` — implementation-oriented document.
- `json` — raw JSON.

`includeBody: true` returns the full body of a reference pack instead of a
1,200-character excerpt. The default budget is 2,400 tokens; `includeBody`
raises the default to the 24,000-token maximum unless you pass an explicit
`maxTokens`.

### `taste_guidelines`

Query the 104-rule web-interface audit rubric.

```json
{
  "query": "focus",
  "severity": "error",
  "format": "markdown",
  "limit": 10
}
```

Use `severity: "error"` for must-fix issues. The Markdown format is a
copy-paste checklist with rule ids and source lines. Rules are pinned to the
Vercel Web Interface Guidelines commit recorded in `sources.lock.json`.

### `taste_audit`

Audit submitted HTML against the rubric. Findings cite a `guidelineId`,
`severity`, `category`, `evidence`, and a `fix`; the response also lists
`checked` (rules actually evaluated) and `notVerified` (rendered layout,
runtime behavior, external stylesheets, and copy quality are out of scope for
a static audit).

```json
{
  "html": "<html><body><img src='/hero.png'></body></html>",
  "target": "landing page"
}
```

- `url` input requires `TASTEPRO_AUDIT_ALLOW_URL_FETCH=true`; the fetch is
  SSRF-guarded (private, loopback, and link-local addresses are refused, with
  redirect, size, and timeout caps).
- `mode: "browser"` requires `TASTEPRO_AUDIT_BROWSER=playwright` and the optional
  `Dockerfile.audit` image. It renders with JavaScript disabled, blocks service
  workers, aborts every subresource request, adds a layout-overflow check, and
  is bounded by hard timeouts and a concurrency/queue gate.
- On hosted deployments the tool requires the `tastepro:audit` OAuth scope.
  Anonymous endpoints do not expose it.
- Submitted documents are never stored, logged, or echoed; only short evidence
  snippets appear in the response.

## Resources and prompts

Static resources:

- `tastepro://catalog` — stats, sources, and domain index.
- `tastepro://taxonomy/domains` — the 40 domains and authored playbooks.
- `tastepro://stats` — build stats and validation warnings.
- `tastepro://skill` — the agent-facing skill guide.

Resource templates:

- `tastepro://pack/{+id}` — any pack as JSON. References include the full body.
- `tastepro://guideline/{+id}` — one guideline rule as JSON.

Templates are not enumerated in `resources/list`; listing every pack would cost
roughly 77k tokens. Use `taste_search` to discover ids, or URI completion on the
template. `resources/list` returns only the four static resources above.

Prompts:

- `design_brief` — turn a project description into a concrete brief.
- `design_audit` — turn a URL, file, or component into a prioritized audit
  plan. The prompt tells the agent not to claim it inspected a page it could
  not load.

## HTTP transport

The HTTP transport uses the MCP Streamable HTTP protocol at `POST /mcp`.
**Stateless is the production default**: every request is independent, so any
replica can serve it and no session store is needed. `--stateful` (or
`TASTEPRO_HTTP_MODE=stateful`) enables sessions for SSE (`--sse`) and
resumability. In stateless mode `GET`/`DELETE` return `405` and
`--sse` is rejected at startup.

```bash
TASTEPRO_API_KEY="$(openssl rand -hex 32)" \
  node dist/cli.js --http --host 0.0.0.0 --port 3000
```

With an API key set, every `/mcp` request needs:

```http
Authorization: Bearer <token>
```

Health, readiness, and root metadata stay anonymous:

- `GET /healthz`
- `GET /readyz`
- `GET /`

Other hardening:

- A non-loopback bind requires auth — OAuth (`TASTEPRO_OAUTH_ISSUER` plus
  `TASTEPRO_PUBLIC_URL`) or `TASTEPRO_API_KEY` — and
  `TASTEPRO_ALLOWED_HOSTS`; anonymous hosting needs the explicit
  `TASTEPRO_ALLOW_ANONYMOUS=true` opt-in and never exposes `taste_audit`.
- With OAuth configured, `/mcp` verifies JWT access tokens (issuer, audience,
  expiry, signature via the IdP's JWKS or OIDC discovery) and serves
  `/.well-known/oauth-protected-resource` metadata. OAuth and a static API key
  cannot be combined. Stateless mode applies the token's scopes per request.
- `TASTEPRO_ALLOWED_HOSTS` rejects unexpected `Host` headers.
- Browser origins are deny-by-default; an untrusted `Origin` is rejected before
  a request is handled.
- Request bodies are capped at 1 MiB.
- Stateful sessions expire after 30 minutes idle and are capped; stateless mode
  has no sessions.
- `taste_audit` is bounded by a concurrency/queue gate. Browser mode blocks all
  subresource requests and uses hard timeouts.
- `SIGINT`/`SIGTERM` close sessions and drain the HTTP server.

For a production-shaped self-host deployment, use
`deploy/production.compose.yml` with `deploy/production.env.example`.

### OAuth with Keycloak

For a local OAuth check without Docker, run:

```bash
bun run smoke:oauth:local
```

The repository also includes a reference Keycloak realm and an end-to-end
smoke:

```bash
docker compose -f deploy/keycloak.compose.yml up -d
bun run smoke:oauth
docker compose -f deploy/keycloak.compose.yml down -v
```

It checks a real token, the `tastepro:audit` scope, scope denial, and audience
rejection. See [docs/deployment.md](docs/deployment.md) for the production IdP
setup.

## Configuration

| Variable                         | Default            | Purpose                                             |
| -------------------------------- | ------------------ | --------------------------------------------------- |
| `TASTEPRO_CONTENT_DIR`           | package `content/` | Content directory                                   |
| `TASTEPRO_HOST`                  | `127.0.0.1`        | HTTP bind host                                      |
| `TASTEPRO_PORT`                  | `3000`             | HTTP port                                           |
| `TASTEPRO_API_KEY`               | unset              | Require static bearer auth on `/mcp`                |
| `TASTEPRO_OAUTH_ISSUER`          | unset              | OAuth issuer URL; enables OAuth on `/mcp`           |
| `TASTEPRO_OAUTH_AUDIENCE`        | `<public-url>/mcp` | Expected OAuth audience                             |
| `TASTEPRO_OAUTH_JWKS_URI`        | OIDC discovery     | JWKS endpoint                                       |
| `TASTEPRO_PUBLIC_URL`            | unset              | Public origin; required with OAuth                  |
| `TASTEPRO_HTTP_MODE`             | `stateless`        | `stateful` enables sessions and SSE                 |
| `TASTEPRO_ALLOW_ANONYMOUS`       | `false`            | Explicit opt-in for unauthenticated non-loopback    |
| `TASTEPRO_CORS_ORIGIN`           | unset (deny)       | Comma-separated browser origins, or `*`             |
| `TASTEPRO_ALLOWED_HOSTS`         | unset              | Comma-separated `Host` allowlist                    |
| `TASTEPRO_AUDIT_ENABLED`         | `true`             | Set `false` to remove the `taste_audit` tool        |
| `TASTEPRO_AUDIT_ALLOW_URL_FETCH` | `false`            | Allow the SSRF-guarded `url` input on `taste_audit` |
| `TASTEPRO_AUDIT_BROWSER`         | unset              | `playwright` enables browser rendering (JS off)     |
| `TASTEPRO_AUDIT_MAX_CONCURRENCY` | `2`                | Maximum in-flight audits                            |
| `TASTEPRO_AUDIT_MAX_QUEUE`       | `8`                | Maximum queued audits before returning busy         |
| `TASTEPRO_LOG_LEVEL`             | `info`             | `debug`, `info`, `warn`, `error`, `silent`          |

CLI flags override environment variables. Run `node dist/cli.js --help` for the
full list.

## Content and provenance

The content pipeline is reproducible:

```bash
bun run ingest            # fetch pinned sources, transform, write content/generated
bun run ingest:offline    # use the local source cache only
bun run validate          # validate schemas, counts, hash, provenance, licenses
bun run sources:update    # check the source pins for newer commits
```

Every pack carries:

```json
{
  "provenance": {
    "source": "taste-skill",
    "repo": "https://github.com/Leonxlnx/taste-skill",
    "commit": "12af471f627f866411b4bd785b19646d3672784c",
    "path": "skills/taste-skill/library/directions.json",
    "license": "MIT",
    "authors": ["Leonxlnx"],
    "transformations": ["..."]
  }
}
```

The `contentHash` in `content/generated/stats.json` covers the catalog, every
full pack file, reference bodies, and source commits. `bun run validate`
recomputes it from the served files and fails if the committed content drifts.

See [docs/content.md](docs/content.md) for the content model and authoring
rules.

## Development

```bash
bun run typecheck        # TypeScript strict check
bun run lint             # Biome
bun run format           # Biome format
bun run test                 # all tests
bun run test:integration # real stdio/HTTP MCP clients
bun run validate         # content and provenance validation
bun run build            # compile to dist/
bun run smoke:http       # real HTTP MCP smoke test with auth
```

Tests are organized in tiers:

- `tests/unit/` — parsers, schema, budget, search, get, guidelines, loader.
- `tests/integration/` — real stdio and HTTP MCP clients.
- `tests/production/` — committed content, CLI lifecycle, HTTP hardening.

The HTTP tests bind to an ephemeral localhost port. The stdio tests spawn the
real CLI and speak JSON-RPC over pipes. No network is required for the test
suite.

## Docker

```bash
docker compose up --build
curl http://127.0.0.1:3000/healthz
```

The image runs as a non-root user, uses a multi-stage build, and ships the
committed content. For a staging deployment with Caddy and TLS, see
[deploy/staging.compose.yml](deploy/staging.compose.yml) and
[docs/deployment.md](docs/deployment.md).

## Security

TastePro is read-only. It has no write tools, no database, no user accounts,
and no server-side LLM calls. The main risks are content-path traversal,
resource exhaustion, and exposing an unauthenticated hosted endpoint.

Mitigations in the current build:

- Content paths are resolved and checked against the content directory.
- Reference bodies are validated at build time and at read time.
- HTTP request bodies are capped at 1 MiB.
- Stateless HTTP keeps no sessions; stateful mode has an idle TTL and a
  concurrent-session cap.
- Audit requests are bounded by a concurrency/queue gate.
- Host allowlists and CORS controls are available.
- Bearer auth is supported for hosted read-only access.
- Logs go to stderr, never stdout, so stdio JSON-RPC stays clean.

Report a vulnerability privately; see [SECURITY.md](SECURITY.md). Do not open a
public issue for an unfixed vulnerability.

## Licensing and attribution

TastePro's original code and content are Apache-2.0. Upstream-derived content
remains under its source license:

- Taste Skill — MIT
- Awesome DESIGN.md — MIT
- Vercel Web Interface Guidelines — MIT
- Microsoft Playwright CLI — Apache-2.0

See [ATTRIBUTION.md](ATTRIBUTION.md), [NOTICE](NOTICE), and the full license
texts in `content/sources/licenses/`. Brand packs are reference analyses, not
templates to clone. Do not impersonate a brand or reuse its logo, copy, or
assets.

## Roadmap

Qualify the local package, signed binaries and self-hosted HTTP together.
Require native device evidence and blind comparisons before making a
production quality claim. A managed service requires separate qualification.
See [release gates](docs/qualification.md).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). In short: keep changes deterministic,
add tests, preserve provenance, never add third-party screenshots or logos, and
run `bun run typecheck && bun run lint && bun run validate && bun run test` before
opening a pull request.
