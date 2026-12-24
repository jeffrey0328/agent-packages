# 飞书斜杠菜单 · 本机协议 1

桌面程序按 Windows 用户安装一次。直连和内嵌机器人各自发布清单，桌面程序不扫描机器人目录，也不连接机器人后台。每个应用必须使用自己的独立工作根目录、创建者和权限配置。

桌面根据 `permissions` 中的 `skill`、`command` 分别生成 `/skill ›`、`/command ›` 二级入口。机器人只需发布实际条目，无需另发分类入口。空目录保留入口，取消相应权限则隐藏入口。选定条目时填入 `/名称`，和直接搜索的结果相同。

## 接入顺序

1. 机器人核实飞书应用身份、创建者和私聊事件。在机器人自己的进程使用 `slash.cjs` 导出的 `discovery`，或按下面的格式发布清单。`appId`、`owner`、`name`、`profile`、`root`、`grants` 为必填项。`profile` 是飞书私聊标题旁简介按钮的完整无障碍名称。`kind` 用 `direct` 或 `harness`。Jokki 的接入示例在 `feishu-ai-bot\bot.cjs`。
2. 长连接就绪时调用 `start(loadModels)`，异步加载函数返回 `{models,current}`。模型切换核验成功后调用 `changed(current)`。断线或退出时调用 `stop()`。接入层只提供元数据，权限由机器人在每条消息执行前重新校验。
3. 收到本人单聊 `/pair` 时，回一条纯文本 `斜杠菜单配对 · ` 加随机 UUID。只有飞书确认回复成功且回执的会话编号与请求相同，才调用 `paired(chatId,receipt,proof)`。绑定与应用、创建者、根目录、名称和简介关联。变更后重新配对。
4. 对所有以 `/` 开头的消息调用 `resolve(text)`。`reply` 直接回复，`local` 为本机器人此刻仍存在且获授权的条目，`arg` 为参数，`verb` 为获准的通用操作。未知命令不得转给默认助手。内嵌实现同样必须阻断全局技能发现，不能将本地说明直接交给系统命令行。桌面不执行命令、不代发消息。

## 清单字段

路径为 `%LOCALAPPDATA%\Blackbean\Slash\v1\<id>.json`，编码 UTF-8。先写临时文件，再同目录改名替换。每 2.5 秒刷新；时间均为毫秒时间戳。桌面忽略过期、身份不明、重名或未获授权的清单。没有开放模型切换时提供空模型列表。

| 字段 | 内容 |
|---|---|
| `protocol`, `scope`, `kind` | 数字 `1`、`owner-p2p`、`direct` 或 `harness` |
| `id` | 对 `[appId,owner]` 的紧凑 JSON 文本做 SHA-256，取小写十六进制 |
| `name`, `profile` | 飞书私聊标题、简介按钮的精确名称 |
| `permissions` | 字符串数组，`skill` 和 `command` 分开授权；通用操作逐项列出，例如 `model`、`skills`、`pair`、`help` |
| `items` | 数组，每项 `type` 为 `skill`、`command` 或 `common`，`name` 不带斜杠，`description` 为简短说明。按展示顺序排列 |
| `models`, `current` | 每项包含 `providerID`、`id`、`name`、`levels` 字符串数组；当前型号为 `提供方/型号#强度`，强度可省略 |
| `revision`, `expires` | 能力变化时更新的版本字符串；有效期为发布后 12 秒 |
| `pair` | 未配对为 `null`，配对后含 `chat`（会话编号的 SHA-256 小写十六进制）、`proof`（对应回执文本）、`at`（配对时间） |

只有当前飞书前台私聊输入框、标题、简介和配对回执匹配时才首次启用。输入框或聊天改变时重新核实。菜单不出现时先确认机器人在线、飞书显示中文且使用主窗口，在该机器人单聊重新发送 `/pair` 可更新回执。诊断程序 `Blackbean.exe --probe` 将控件类型和匹配结果记录在 `%LOCALAPPDATA%\Blackbean\Slash\probe.txt`。桌面登录任务为 `Blackbean Feishu Slash`。
