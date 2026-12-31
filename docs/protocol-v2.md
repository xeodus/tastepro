# MCP compatibility in the 2.x candidate

The runtime imports `@modelcontextprotocol/server`. The older
`@modelcontextprotocol/sdk` remains a development dependency for interoperability
tests. The package version and MCP protocol revision are independent.

| Path               | Evidence in this checkout                                                                                                                       |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-07-28         | `tests/integration/modern.test.ts` exercises discovery and a direct design call over a stdio subprocess and the HTTP app in both session modes. |
| Legacy negotiation | `tests/integration/mcp-stdio.test.ts`, `mcp-http.test.ts` and `mcp-http-stateless.test.ts` use SDK clients, including session handling.         |
| Authorization      | `tests/production/http-oauth.test.ts` checks per-request authorization and legacy session ownership.                                            |

The HTTP handler classifies requests after host and authorization checks.
Modern calls use the SDK request handler with per-request metadata. They do
not allocate legacy sessions. Legacy clients can initialize in stateless mode
or use the optional stateful transport. The latter requires session affinity
and binds the session to its original authorization context.

For embedding, construct services through `createTasteProContext()`. It includes
`design`. Register an audit service explicitly with `createTasteProServer` if
needed. Use `createAuditService` to share capacity between submitted HTML,
rendering and deferred fetches. Custom implementations need `auditDeferred`.
Review types when upgrading from the 1.x SDK.

Run `bun run test:integration` and both local smoke commands from the source
checkout. A transport test cannot establish whether an actual coding client
will invoke the tool or use its result effectively. See [qualification](qualification.md).
