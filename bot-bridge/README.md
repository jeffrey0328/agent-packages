# Bot Bridge

[English](README-EN.md)

黑豆扩展提供飞书配对和斜杠菜单的使用说明。飞书里的悬浮菜单由独立的 Windows 程序提供，需要本机机器人发布能力清单。

## 打开说明面板

将本目录的绝对路径作为一项添加到黑豆全局配置的 `plugins` 数组，保留原有条目。重新加载后在「设置 → 扩展」中确认 `bot-bridge`，打开任意会话，从侧栏的「+」选择「飞书机器人指南」，或在命令面板中搜索「打开飞书机器人指南」。

仓库包含 `dist/gui-experimental.cjs`。修改面板源码后，在此目录依次运行 `npm ci` 和 `npm run build`。

## 在飞书中使用

按[安装与换机说明](docs/setup-windows.md)安装菜单，私聊机器人发送 `/pair`。收到回执后，在空输入框输入 `/`。选择只会补全草稿，确认后自行发送。停用说明面板不会停止桌面菜单或机器人。

机器人接入见[协议概览](docs/protocol/overview.md)、[模型](docs/protocol/models.md)、[技能](docs/protocol/skills.md)、[命令](docs/protocol/commands.md)和[权限](docs/protocol/permissions.md)。目前仅提供飞书的 Windows 适配器。
