#!/usr/bin/env bash
set -euo pipefail
version=$(jq -er .version package.json)
bash scripts/release/check.sh "$GITHUB_REF_NAME" >/dev/null
repo=ghcr.io/xeodus/tastepro
identity="https://github.com/xeodus/tastepro/.github/workflows/release.yml@refs/tags/$GITHUB_REF_NAME"
issuer=https://token.actions.githubusercontent.com
# Build each architecture natively. Keep manifests untagged until smoke checks pass.
case "$1" in
  build)
    arch=${2:?Missing architecture}
    [[ "$arch" == arm64 || "$arch" == amd64 ]]
    mkdir -p digests
    for variant in http stdio audit; do
      opts=(--target "$variant")
      if [[ "$variant" == audit ]]; then opts=(-f Dockerfile.audit); fi
      docker buildx build "${opts[@]}" --platform "linux/$arch" --sbom=true --provenance=true \
        --label "org.opencontainers.image.source=https://github.com/$GITHUB_REPOSITORY" \
        --label "org.opencontainers.image.revision=$GITHUB_SHA" \
        --output "type=image,name=$repo,push-by-digest=true,name-canonical=true,push=true" \
        --metadata-file "$RUNNER_TEMP/build.json" .
      digest=$(jq -er '."containerimage.digest"|select(test("^sha256:[a-f0-9]{64}$"))' "$RUNNER_TEMP/build.json")
      ref="$repo@$digest"
      docker pull "$ref"
      runtime=bun
      if [[ "$variant" == audit ]]; then runtime=node; fi
      test "$(docker run --rm --network none "$ref" "$runtime" dist/cli.js --version)" = "$version"
      docker run --rm --network none "$ref" "$runtime" dist/cli.js info --json |
        jq -e --arg sha "$(jq -r .contentHash content/generated/stats.json)" '.stats.contentHash==$sha'
      if [[ "$variant" == stdio ]]; then
        printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' |
          docker run --rm -i --network none "$ref" | jq -es 'any(.[]; any(.result.tools[]?; .name=="taste_design"))'
      else
        id=$(docker run -d --rm -p 127.0.0.1::3000 --shm-size=1g -e TASTEPRO_API_KEY=smoke -e TASTEPRO_ALLOWED_HOSTS=localhost,127.0.0.1 "$ref")
        trap 'docker rm -f "$id" >/dev/null 2>&1 || true' EXIT
        url="http://$(docker port "$id" 3000/tcp |head -1)"
        for _ in {1..30}; do
          if curl -fsS --max-time 3 "$url/readyz" >/dev/null 2>&1; then break; fi
          sleep 1
        done
        curl -fsS --max-time 5 "$url/readyz" | jq -e --arg v "$version" '.status=="ok" and .version==$v'
        test "$(curl -so /dev/null -w '%{http_code}' -X POST "$url/mcp" -H 'Content-Type: application/json' -d '{}')" = 401
        if [[ "$variant" == audit ]]; then
          curl -fsS "$url/mcp" -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -H 'Authorization: Bearer smoke' \
            -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"taste_audit","arguments":{"mode":"browser","html":"<div style=\"width:5000px\">Wide</div>"}}}' |
            jq -e '.result.structuredContent.findings | any(.rule=="horizontal-overflow")'
        fi
        docker rm -f "$id"
        trap - EXIT
      fi
      echo "$digest" >"digests/$variant-$arch"
    done
    ;;
  sign)
    for variant in http stdio audit; do
      refs=()
      for arch in amd64 arm64; do
        digest=$(cat "digests/$variant-$arch")
        [[ $digest =~ ^sha256:[a-f0-9]{64}$ ]]
        refs+=("$repo@$digest")
      done
      stage="$repo:stage-$GITHUB_RUN_ID-$variant"
      docker buildx imagetools create -t "$stage" "${refs[@]}"
      digest=$(docker buildx imagetools inspect "$stage" --format '{{json .Manifest}}' | jq -er '.digest')
      [[ $digest =~ ^sha256:[a-f0-9]{64}$ ]]
      ref="$repo@$digest"
      docker buildx imagetools inspect --raw "$ref" | jq -e '[.manifests[].platform|select(.os=="linux")|.architecture]|sort==["amd64","arm64"]'
      cosign sign --yes "$ref"
      cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" "$ref" >/dev/null
      suffix="-$variant"
      if [[ "$variant" == http ]]; then suffix=; fi
      echo "$repo:$version$suffix $ref" >>images.txt
    done
    ;;
  promote)
    test "$(wc -l <images.txt)" -eq 3
    while read -r tag ref; do
      [[ "$tag" == "$repo:$version" || "$tag" == "$repo:$version-stdio" || "$tag" == "$repo:$version-audit" ]]
      [[ "$ref" == "$repo@sha256:"* ]]
      cosign verify --certificate-identity "$identity" --certificate-oidc-issuer "$issuer" "$ref" >/dev/null
      if docker buildx imagetools inspect "$tag" > /dev/null 2>lookup.log; then
        test "$(docker buildx imagetools inspect "$tag" --format '{{json .Manifest}}' | jq -r .digest)" = "${ref#*@}" || { echo "Refusing to replace $tag"; exit 1; }
      else
        grep -Ei 'not found|manifest unknown|404' lookup.log || exit 1
        docker buildx imagetools create -t "$tag" "$ref"
      fi
      test "$(docker buildx imagetools inspect "$tag" --format '{{json .Manifest}}' | jq -r .digest)" = "${ref#*@}"
      if [[ "$version" != *-* && "$tag" == "$repo:$version" ]]; then
        docker buildx imagetools create -t "$repo:latest" -t "$repo:${version%.*}" "$ref"
      fi
    done <images.txt
    ;;
  *) exit 1 ;;
esac
