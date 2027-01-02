TastePro 2 adds offline design guidance for web interfaces. Native iOS and Android guidance is experimental. The client handles visual inspection and implementation. URL fetching and browser audits require explicit opt-in.

## Try the beta

Use Node.js 22 or newer. Register one server per client.

```sh
npx -y tastepro@2.0.0-beta.1 info
codex mcp add tastepro -- npx -y tastepro@2.0.0-beta.1 --stdio
claude mcp add --transport stdio tastepro -- npx -y tastepro@2.0.0-beta.1 --stdio
```

The npm beta channel is `next`. Unversioned installs remain on the stable channel. Existing 1.x embedders should review the [migration notes](https://github.com/xeodus/tastepro/blob/v2.0.0-beta.1/docs/protocol-v2.md).

## Packages

- Standalone binaries for macOS and Linux on arm64 and x64 are attached below. After verifying the download, use `chmod +x` and launch with `--stdio`.
- Use `ghcr.io/xeodus/tastepro:2.0.0-beta.1` for self-hosted HTTP. Append `-stdio` for local MCP clients or `-audit` for the optional browser image.
- See [installation](https://github.com/xeodus/tastepro/blob/v2.0.0-beta.1/docs/install.md) and [release verification](https://github.com/xeodus/tastepro/blob/v2.0.0-beta.1/docs/release.md).

Please report the task, client, tool behavior and expected result without sharing credentials or private project files.
