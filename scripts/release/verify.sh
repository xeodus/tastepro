#!/usr/bin/env bash
set -euo pipefail
cd verified
cosign verify-blob --bundle SHA256SUMS.bundle --certificate-identity "https://github.com/$GITHUB_WORKFLOW_REF" --certificate-oidc-issuer https://token.actions.githubusercontent.com SHA256SUMS
sha256sum -c SHA256SUMS
test "$(cat revision.txt)" = "$GITHUB_SHA"
