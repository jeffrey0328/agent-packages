# 在另一台 Windows 电脑启用飞书斜杠菜单

菜单只读取当前 Windows 用户的本机清单。Jokki 如果仍在旧电脑运行，新电脑可以在飞书里收发消息，但仅安装菜单无法跨机器发现它。要在新电脑使用悬浮菜单，机器人和桌面程序需要在新电脑的同一用户下运行。

## 新电脑已有能正常回复的本机机器人

1. 安装并登录飞书桌面版，使用中文主窗口。准备 .NET 9 SDK（安装脚本要编译程序，仅装运行时不够）。
2. 复制整个 `bot-bridge` 文件夹，可以放在其他盘。在 `src\feishu` 中打开 PowerShell，执行 `powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1`。该脚本只给当前用户安装桌面程序并登记登录任务 `Blackbean Feishu Slash`。后续接入新机器人不用重装。黑豆里的说明面板可按[扩展说明](../README.md)另行启用。
3. 确认机器人实现了[接入协议](protocol/overview.md)，并已在本机发布清单。在机器人私聊发送 `/pair`，收到配对回执后点空白输入框，输入半角 `/`。每个机器人分别配对。
4. 点 `/model`，选中型号后检查指令是否只填入草稿。需要切换时才发送。`/skill` 和 `/command` 只列当前机器人目录的内容。

## 要把原来的 Jokki 也迁过去

先准备好下面三份内容，再按上面步骤安装菜单：

| 内容 | 如何定位 | 迁移方式 |
|---|---|---|
| 桌面菜单和协议 | 本仓库的 `bot-bridge` | 复制整个目录，可跳过 `node_modules`、`src\feishu\bin` 和 `src\feishu\obj` |
| 机器人主程序 | `Jokki Feishu Bot` 计划任务中 `bot.cjs` 所在目录 | 复制程序和依赖清单，排除 `.local`、`node_modules` 和授权二维码。程序目录内的 `slash.cjs` 是已部署的协议副本 |
| Jokki 工作目录 | 主程序 `workspace.json` 的 `directory` 字段 | 保留 `.agents`、`skill`、`command`；路径变化时更新 `directory` |

1. 在新电脑安装 Node.js（本机验证版本 24）和 OpenCode 桌面版，登录模型服务。在机器人主程序目录执行 `npm ci` 恢复依赖。
2. **原应用凭证需要在新机重新绑定。** 旧机的 `.local\app.dpapi` 由旧 Windows 用户加密，不能作为可移植凭证。沿用原飞书应用的应用 ID、应用密钥和该应用下创建者的 `open_id`，由新电脑当前用户在本地通过 `vault.cjs` 的 `save` 保存。现有程序没有「导入已有应用」向导，这一步需要单独配置。`register.cjs` 只会创建新应用，`authorize.cjs` 依赖已保存的凭证。不要把密钥发到聊天里。
3. 在新机主程序目录执行 `node check.cjs`，核对返回的应用名是 Jokki。使用飞书项目或工时功能时按主程序的《使用说明》重新登录这些服务。
4. 正式切换前先禁用旧电脑的 `Jokki Feishu Bot` 登录任务，再双击旧机的 `停止机器人.cmd`，确认日志显示「已停止」。在新机双击 `启动机器人.cmd`，等 `.local\status.log` 出现「飞书长连接已就绪」。私聊发 `/ping` 检验收发，再执行上面的菜单安装和 `/pair`。
5. 新机如需机器人登录自启，另建 `Jokki Feishu Bot` 任务，触发器为当前用户登录，程序选新机 `node.exe`，参数为加引号的 `bot.cjs` 完整路径，起始目录为机器人主程序目录，已有实例时不启动新实例。桌面安装脚本不会创建机器人任务。新机的 OpenCode 会话和模型设置请用 `/model current` 核对。

## 文件分工

- `src\feishu`：桌面菜单源码、安装脚本、输入框匹配和协议读取端。`src\prototype\windows` 是交互演示。
- `src\slash.cjs` 为发布端源文件。修改后需同步到接入它的机器人主程序目录并重启机器人。`docs\protocol` 只说明协议字段，不是机器人共享目录。
- 安装后程序位于 `%LOCALAPPDATA%\Blackbean\Slash\app`；配对和清单由本机机器人生成，不要从旧机器复制。
