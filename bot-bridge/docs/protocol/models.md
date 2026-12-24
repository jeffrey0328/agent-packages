# 型号与强度

授予 `model` 后，机器人发布 `models` 和 `current`。每个型号包含 `providerID`、`id`、`name` 和可用强度 `levels`。`current` 使用 `提供方/型号#强度`，未指定强度时省去 `#强度`。

菜单打开 `/model` 时先显示当前型号，选中后填入完整指令。机器人执行切换、核实自己的会话，再调用 `changed(current)` 更新清单。
