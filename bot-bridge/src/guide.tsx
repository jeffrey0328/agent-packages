export default function Guide() {
  return (
    <article class="bot-bridge-guide" lang="zh-CN">
      <h2>在飞书里使用斜杠菜单</h2>
      <p>先在这台电脑上启动机器人和桌面菜单。两者需要使用同一个 Windows 账户。</p>
      <ol>
        <li>用创建者账号私聊机器人，发送 <code>/pair</code>，等它回复配对回执。</li>
        <li>在空输入框中输入半角 <code>/</code>，继续打字可搜索。</li>
        <li>点击条目，或用方向键选择、回车确认。按 Esc 返回上一级。</li>
      </ol>
      <p class="bot-bridge-note">选中后只会填入草稿。核对内容后，再手动发送。</p>
      <h3>常用菜单</h3>
      <dl>
        <dt><code>/model</code></dt><dd>选择模型和思考强度</dd>
        <dt><code>/skill</code></dt><dd>查找这个机器人的技能</dd>
        <dt><code>/command</code></dt><dd>查找这个机器人的命令</dd>
      </dl>
      <details>
        <summary>第一次安装桌面菜单</summary>
        <p>安装 .NET 9 SDK，在扩展的 <code>src\feishu</code> 目录打开 PowerShell，运行：</p>
        <pre>powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1</pre>
        <p>每个 Windows 账户只需安装一次。添加机器人时，单独发送 <code>/pair</code> 即可。</p>
      </details>
      <details>
        <summary>输入 / 后没有出现菜单？</summary>
        <p>在中文版飞书主窗口中打开机器人私聊，确认机器人在线并发布了本机清单。重新发送 <code>/pair</code>，让回执留在画面中，再试一次。</p>
        <p>如果只有某一类条目缺失，请检查这个机器人的权限和工作目录中的 <code>skill</code>、<code>command</code> 文件夹。</p>
      </details>
    </article>
  )
}
