# Releasing TastePro

The [release workflow](../.github/workflows/release.yml) runs on version tags.
The distribution targets are npm, signed standalone binaries and self-hosted
GHCR images. Managed hosting is separate. Use a protected main branch, tag
rules for `v*` and a restricted `tastepro-publication` environment. Restrict
workflow edits and publisher administration to trusted maintainers.

## Prepare the candidate

1. Align `package.json`, both entries in `server.json`, the changelog,
   `release-notes.md` and install examples. Run
   `bash scripts/release/check.sh "v$(jq -r .version package.json)"`.
   Only stable, alpha, beta and rc versions are accepted. A beta uses npm
   `next`, versioned images and a GitHub prerelease. Stable uses `latest`
   and also updates the HTTP minor tag. The MCP Registry job is stable-only.
2. Check [qualification](qualification.md), inspect the combined diff, and
   verify `actionlint .github/workflows/*.yml` and `shellcheck scripts/release/*.sh`.
   Open a PR and wait for checks, including native build results, before
   merging. Native guidance is experimental throughout this beta.
3. Configure npm trusted publishing for `xeodus/tastepro`, workflow
   `release.yml`, with no environment on the npm job. Use GitHub-hosted
   runners, Node 24 and npm 11.5.1 or newer. Set the repository variable
   `NPM_PUBLISH=true`. A missing opt-in blocks all publishers. Keep GHCR
   public and connected to this repository. For stable registry publishing
   also set `MCP_REGISTRY_PUBLISH=true`.
4. Confirm the approved tag and channel. Set environment variable
   `TASTEPRO_APPROVED_SHA` in the GitHub Actions environment to the exact
   merged main commit. For stable releases only, attest completion of the
   agreed platform checks by setting `TASTEPRO_QUALIFIED_SHA` to the same
   value. These variables are maintainer decisions. They cannot validate
   design quality. Clear approvals after the run.
5. Tag that exact SHA once. Never move a public tag. Use an authorized
   maintainer account and push only the release tag. Watch the run through
   completion. The approval gate checks both the remote tag and main.

## Artifact flow

CI builds the tarball once and checks its version and integrity using the
real npm publish command in offline dry-run mode. It then installs the
archive in a fresh consumer and checks the
public imports, CLI, static audit, MCP stdio and snapshot hash. CI builds all
four binaries once and runs the downloaded targets on Linux and macOS across
ARM64 and x64. Keep artifact checksums with the tested bytes. CI also checks
project tests, coverage, content, HTTP, browser examples, native compilation
and local OAuth. The release adds a real Keycloak exercise.

After approval, native Linux runners build each image variant with provenance
and SBOMs. They push by digest, pull and test the exact images, including
stdio discovery, HTTP auth and Chromium overflow detection. The signing job
assembles both architectures for each variant, signs and verifies the indexes,
then binds the image digests, npm archive, binaries and commit to signed
checksums. Release jobs verify this bundle before promotion. Staging indexes
use unique run IDs and are never the recommended install tags.

npm publishes the verified tarball using OIDC and checks registry integrity
and channel. The image job promotes the signed digests, then GitHub uploads
assets to a draft, publishes it and downloads them again for verification.
Stable registry publication uses a verified publisher binary. Check public
access from a clean consumer before announcing.

## Verify an external release

Use a clean directory and the intended version. The commands below use
the beta. Verify the signature before relying on the checksums.

```bash
version=2.0.0-beta.2
tag="v$version"
repo=xeodus/tastepro
identity="https://github.com/$repo/.github/workflows/release.yml@refs/tags/$tag"
issuer=https://token.actions.githubusercontent.com
gh release download "$tag" --repo "$repo"
cosign verify-blob --bundle SHA256SUMS.bundle --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" SHA256SUMS
shasum -a 256 -c SHA256SUMS
test "$(cat revision.txt)" = "$(gh api "repos/$repo/commits/$tag" --jq .sha)"
while read -r name ref; do
  cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" "$ref"
  test "$(docker buildx imagetools inspect "$name" --format '{{json .Manifest}}' | jq -r .digest)" = "${ref#*@}"
done < images.txt
npm view tastepro dist-tags --json
npm view "tastepro@$version" dist.integrity dist.attestations --json
npx --yes "tastepro@$version" info
```

Check `taste_design` and a real stdio call from a separate client project.
Use `-stdio` for MCP over Docker stdin. Use the unsuffixed image for HTTP,
with allowed hosts and auth configured. See [install](install.md).

## Recovery

Distribution services cannot commit atomically. Check the failed job and
public state before retrying. Re-run failed jobs within seven days to reuse
the original signed files. The npm step accepts an already-published version
only when registry integrity and the expected channel agree. A conflicting
versioned image stops promotion. If the GitHub release is already public the
job checks its downloads instead of replacing them.

For a partial rollout, keep clients on the prior verified version and digest.
If an immutable version differs, an artifact expired, or code must change,
issue a new version and repeat qualification. Never delete a published
version as a retry mechanism. Only move public channels or deprecate a bad
package with authorization. After rollback, recheck discovery, auth, content
hash and representative calls. Roll back external content overrides together
with the executable and discard incompatible continuity data.
