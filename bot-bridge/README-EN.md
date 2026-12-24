# Bot Bridge

[中文](README.md)

This BlackBean extension explains pairing and slash commands. The popup in Feishu runs as a separate Windows application and requires a local bot that publishes a capability manifest.

## Open the guide

Append the absolute path of this directory to `plugins` in the desktop configuration, keeping existing entries. Reload and check for `bot-bridge` under Settings → Extensions. Open a session and choose “飞书机器人指南” from the side panel’s **+** menu or search for “打开飞书机器人指南” in the command palette.

The repository includes `dist/gui-experimental.cjs`. After editing the panel, run `npm ci` followed by `npm run build` in this directory.

## Use the Feishu menu

Follow the [Windows setup and migration guide](docs/setup-windows.md), then send `/pair` in a direct message to the bot. After the receipt arrives, type `/` in the empty input. Selecting an item only completes the draft. Send it yourself after reviewing it. Disabling the guide leaves the popup and bot running.

See the [protocol](docs/protocol/overview.md), [models](docs/protocol/models.md), [skills](docs/protocol/skills.md), [commands](docs/protocol/commands.md) and [permissions](docs/protocol/permissions.md). Only Feishu on Windows is supported.
