#!/usr/bin/env bash
# Only publish the byte-for-byte CI-tested archive. A retry may observe a prior successful PUT.
set -euo pipefail
version=$(jq -er .version package.json)
channel=$(bash scripts/release/check.sh "$GITHUB_REF_NAME" | sed -n 's/^channel=//p')
[[ "$channel" == next || "$channel" == latest ]]
tarball="./verified/tastepro-$version.tgz"
(cd verified && sha256sum -c npm.sha256)
expected="sha512-$(openssl dgst -sha512 -binary "$tarball" | openssl base64 -A)"
registry=https://registry.npmjs.org
# A bare "directory/name.tgz" can resolve as GitHub shorthand in npm.
publish=(npm publish "$tarball" --registry "$registry" --access public --ignore-scripts --tag "$channel")
case "${1:-}" in
  --dry-run)
    "${publish[@]}" --offline --dry-run --provenance=false --json |
      jq -e --arg v "$version" --arg sri "$expected" '(.tastepro // .) | .name=="tastepro" and .version==$v and .integrity==$sri'
    exit 0
    ;;
  --publish) ;;
  *) echo "Specify --dry-run or --publish" >&2; exit 1 ;;
esac
metadata=$(mktemp)
trap 'rm -f "$metadata"' EXIT
lookup() {
  curl -sS --max-time 20 --retry 3 -w '%{http_code}' -o "$metadata" "$registry/tastepro/$version"
}
case "$(lookup)" in
  404) "${publish[@]}" --provenance ;;
  200) echo "Existing version, verifying integrity before continuing" ;;
  *) echo "Could not establish registry state"; exit 1 ;;
esac
for _ in {1..30}; do
  if [[ $(lookup) == 200 ]]; then
    jq -e --arg sri "$expected" '.dist.integrity==$sri' "$metadata" >/dev/null || { echo "Immutable version has different bytes"; exit 1; }
    if curl -fsS --max-time 20 "$registry/tastepro/$channel" | jq -e --arg v "$version" '.version==$v' >/dev/null; then
      echo "Verified tastepro@$version ($channel) $expected"
      exit 0
    fi
  fi
  sleep 5
done
echo "Package or channel verification failed"
exit 1
