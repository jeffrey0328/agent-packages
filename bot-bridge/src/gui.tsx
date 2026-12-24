import { Command, MenuItem, Panel, Plugin, Style, type PanelTab } from "@opencode/plugin/gui"
import Guide from "./guide"
import css from "./guide.css?inline"

export default Plugin.define({
  setup(ctx) {
    ctx.add(Style, css)
    const tab: PanelTab = { id: "main", title: "飞书机器人指南", closable: "compact" }
    const open = () => {
      const session = ctx.sessions.current()
      if (session) ctx.layout.open(`${ctx.id}:main`, session)
    }

    ctx.add(Panel, {
      id: "main",
      region: "side",
      list: (input) => (input.open.includes("main") ? [tab] : []),
      render: () => <Guide />,
    })
    ctx.add(Command, (): Command => ({ id: "open", title: "打开飞书机器人指南", run: open }))
    ctx.add(MenuItem, (): MenuItem | undefined => {
      const session = ctx.sessions.current()
      if (!session) return undefined
      return {
        menu: "session.panel",
        id: "open",
        title: tab.title,
        icon: "help",
        keybind: `${ctx.id}.open`,
        opened: ctx.layout.state(`${ctx.id}:main`, session) !== "closed",
        run: open,
      }
    })
  },
})
