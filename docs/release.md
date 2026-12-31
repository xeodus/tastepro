# Release

## Before tagging

Review [qualification](qualification.md) and obtain publication approval for
the exact commit and channel. A local build or successful CI run alone does
not authorize publication. Tagging starts verification. Publication requires
a matching approval even when npm is disabled.

- Protect the `tastepro-publication` environment with required reviewers and
  restrict who can create release tags and change workflow files. Set its
  `TASTEPRO_APPROVED_SHA` to the full approved commit hash. For stable tags,
  record independent qualification first and set `TASTEPRO_QUALIFIED_SHA` to
  that same hash. Leave both unset by default and clear them after release.
  These variables are maintainer attestations. The workflow cannot independently
  establish review quality or configure repository protection.
- The verified npm artifact expires after seven days. If it expires, repeat
  verification and approval before attempting publication.

- Align the changelog, package version and both package entries in
  `server.json`. The OCI tag ends in `-stdio`. Update the lockfile when needed.
- Configure the repository's npm trusted publisher for `release.yml` and enable
  `NPM_PUBLISH` only for an intended npm release. The workflow uses OIDC.
- Enable `MCP_REGISTRY_PUBLISH` for an approved stable release only. Confirm
  public access to the exact signed image and package.
- Review the exact diff, clean install, rollback version and evidence.
  An authorized maintainer can then push a `v<package version>` tag.
  Prereleases use npm `next` and the GitHub prerelease flag. Stable versions
  use `latest`. The official registry job skips prereleases.

## What the workflow does

- **verify** calls CI for the tag, including reference builds, browser checks,
  Docker smokes, clean tarball install, coverage, `bun ci`, `bun audit`, typecheck, lint, content validation, tests,
  build, HTTP smoke, local-JWKS OAuth smoke, and `npm pack --dry-run`.
- **oauth:** starts the reference Keycloak realm and runs `bun run smoke:oauth`.
- **binaries:** builds macOS arm64/x64 and Linux arm64/x64, smokes the Linux
  binary, writes `SHA256SUMS`, signs it with cosign, and publishes a GitHub
  Release.
- **image:** builds separate multi-arch HTTP and stdio images, pushes to GHCR with SBOM
  and provenance, and signs the digest.
- **audit-image:** builds the Node/Playwright audit image for `linux/amd64`,
  pushes the `-audit` tag, and signs it.
- **npm:** downloads the exact archive installed in CI and publishes it to npmjs
  with provenance through trusted publishing. Gated by `NPM_PUBLISH=true`.
- **registry:** installs `mcp-publisher`, validates `server.json`, authenticates
  with GitHub OIDC, and publishes to the official MCP Registry. Gated by
  `MCP_REGISTRY_PUBLISH=true`; requires npm, both image jobs and the binary job to succeed.

`server.json` must list the exact npm version and the OCI image tag for the
release. The package test enforces version parity; the registry rejects
mismatches.

## Verify a release

```bash
gh release download v1.2.3 --pattern 'tastepro-*' --pattern 'SHA256SUMS*'
sha256sum -c SHA256SUMS
cosign verify-blob SHA256SUMS \
  --bundle SHA256SUMS.bundle \
  --certificate-identity-regexp 'https://github.com/<owner>/tastepro' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com

docker pull ghcr.io/<owner>/tastepro:1.2.3
cosign verify ghcr.io/<owner>/tastepro:1.2.3 \
  --certificate-identity-regexp 'https://github.com/<owner>/tastepro' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com

npm view tastepro version
npm audit signatures
curl -fsS "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.xeodus/tastepro" \
  | jq -e '.servers | length > 0'
```

Run the container with `TASTEPRO_ALLOWED_HOSTS` set; the image binds `0.0.0.0`
and fails closed without it.

For the audit image, run with `--shm-size=1g --memory=2g --cpus=2` and call
`taste_audit` with `mode: "browser"`.

## Rollback

Deploy the previous image tag or binary. Content is immutable per artifact, so
rollback also rolls back the catalog and content hash. If you use an external
`TASTEPRO_CONTENT_DIR`, roll that back at the same time.
