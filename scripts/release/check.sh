#!/usr/bin/env bash
# No network or publication credentials required.
set -euo pipefail
version=$(jq -er '.version' package.json)
number='(0|[1-9][0-9]*)'
[[ $version =~ ^$number\.$number\.$number(-(alpha|beta|rc)\.$number)?$ ]] || { echo "Unsupported version: $version"; exit 1; }
[[ ${1:?Missing tag} == "v$version" ]] || { echo "Expected v$version"; exit 1; }
jq -e --arg v "$version" '.version==$v and .name=="io.github.xeodus/tastepro" and
  (.packages|length==2) and
  (all(.packages[]; .transport.type=="stdio")) and
  any(.packages[]; .registryType=="npm" and .identifier=="tastepro" and .version==$v) and
  any(.packages[]; .registryType=="oci" and .identifier==("ghcr.io/xeodus/tastepro:"+$v+"-stdio") and (has("version")|not))' server.json >/dev/null
jq -e '.name=="tastepro" and .mcpName=="io.github.xeodus/tastepro"' package.json >/dev/null
grep -Fq "## $version " CHANGELOG.md
channel=latest
if [[ "$version" == *-* ]]; then channel=next; fi
printf 'version=%s\nchannel=%s\n' "$version" "$channel"
