// Interactive design only. All identities, directories, updates and messages are simulated.
(() => {
  const root=document.getElementById('demo')
  const get=id=>document.getElementById(id)
  const paths={
    bot:'M12 3v3 M10 3h4 M4 10Q4 7 7 7h10q3 0 3 3v7q0 3-3 3H7q-3 0-3-3Z M2 12v3m20-3v3M9 12v2m6-2v2m-5 3h4',
    dev:'M8 6 2 12l6 6m8-12 6 6-6 6M14 4l-4 16',
    time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
    file:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6M9 16h5',
    cmd:'M4 6l6 6-6 6M12 18h8',
    brain:'M12 2 2 7.5 12 13l10-5.5zM2 12l10 5.5L22 12M2 16.5 12 22l10-5.5',
    skill:'M10 3 8 9l-6 2 6 2 2 6 2-6 6-2-6-2zM19 3v5M16.5 5.5h5M18 16v5M15.5 18.5h5',
    memory:'M4 5h16v13H9l-5 3zM8 10h8M8 14h5',
    help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 4 2.8Q12 12 12 14M12 17h.01',
    enter:'M20 5v10H4m5 5-5-5 5-5',search:'M17 10A7 7 0 1 1 3 10a7 7 0 0 1 14 0m-2 5 6 6',
    more:'M5 12h.2m6.8 0h.2m6.8 0h.2',smile:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9h.1m5.8 0h.1M8 14q4 5 8 0',
    add:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M7 12h10M12 7v10',
    pic:'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 6M15 8h.1',send:'M3 3l18 9-18 9 3-9zM6 12h15',
    check:'M4 12l5 5L20 6'
  }
  const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='more'?3:1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
  const avatar=id=>`<span class="avatar ${id}">${id==='person'?'林':id==='self'?'我':icon(id==='dev'?'dev':'bot')}</span>`
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  const common={
    model:['切换模型与思考强度','brain','模型 型号'],
    skills:['查看本机器人的技能','skill','技能'],
    memory:['查看或调整私聊记忆','memory','记忆'],
    help:['查看可用操作','help','帮助']
  }
  const chats={
    jokki:{name:'Jokki',kind:'直连机器人',models:['GPT-6.2 Sol Fast','GPT-6.3 Astra'],model:0,
      skill:[['工时','查询工时或准备登记草稿','time','工时 工时登记 hours gongshi']],
      command:[['周报','按本周记录整理工作周报','file','周报 weekly zhoubao']],
      common:['model','skills','memory','help'],add:['会议纪要','提取会议结论和待办','file','会议纪要 纪要'],
      history:[[true,'你现在用的什么模型？'],[false,'正在使用 GPT-6.2 Sol Fast，思考强度为高。']]},
    dev:{name:'开发机器人',kind:'内嵌机器人',models:['GPT-6.3 Astra','GPT-6.2 Sol Fast'],model:0,
      skill:[['review','审查这次代码改动','dev','代码 评审 审查']],
      command:[['build','构建当前项目','cmd','构建 编译'],['test','运行项目测试','check','测试']],
      common:['model','skills','help'],add:['排查','分析最近一次构建失败','search','排查 日志'],
      history:[[true,'这次先看哪些改动？'],[false,'可以从最近的代码变更开始。']]},
    person:{name:'林夏',kind:'普通聊天',history:[[false,'下午三点一起看下方案？'],[true,'好，我把整理好的内容带过来。']]}
  }
  const scenario=root.dataset.state
  let current=root.dataset.chat, choices=[],selected=0,closed=false
  for(const [id,c] of Object.entries(chats)){
    c.draft=c.common?'/':''
    c.sample=scenario!=='empty'
    c.extra=false
    c.verified=!!c.common&&!['loading','error'].includes(scenario)
    c.revision=1
  }
  root.innerHTML=`
    <div class="demo-tools">
      <div><b>斜杠菜单 · 交互原型</b><span class="notice">模拟聊天，不会发到飞书</span></div>
      <div><span class="sub" id="source"></span><button id="sample"></button><button id="sync"></button><button id="reset">重置演示</button>${window.parent===window?'<a href="review.html">批注</a>':''}</div>
    </div>
    <div class="surface">
      <nav class="contacts" aria-label="聊天列表"><div class="navhead">消息<small>切换聊天体验</small></div><div id="threads" style="display:contents"></div></nav>
      <section class="conversation">
        <header class="chat-head"><div class="identity" id="who"></div><div class="headline" aria-hidden="true">${icon('search')}${icon('more')}</div></header>
        <div class="messages" id="messages" aria-live="polite"></div>
        <div class="compose">
          <section class="pop" id="pop" hidden>
            <div class="pop-top" id="popTop"></div>
            <div class="results" id="results" role="listbox" aria-label="斜杠菜单"></div>
            <div class="tips"><span><kbd>↑</kbd> <kbd>↓</kbd> 选择</span><span><kbd>Enter</kbd> 填入</span><span><kbd>Esc</kbd> 关闭</span></div>
          </section>
          <textarea id="input" aria-label="消息输入框" aria-controls="results" aria-autocomplete="list" rows="2"></textarea>
          <div class="foot">
            <div class="tools"><button id="slash" class="trigger" title="打开斜杠菜单" aria-label="打开斜杠菜单">/</button>${icon('smile')}${icon('pic')}${icon('add')}</div>
            <div class="hint"><span id="hint"></span><button class="send" id="send" aria-label="模拟发送" title="仅在本页模拟发送">${icon('send')}</button></div>
          </div>
        </div>
      </section>
    </div>`
  const input=get('input'),pop=get('pop'),results=get('results')
  function rows(c){
    if(!c.verified)return []
    const own=(type,list)=>list.map(([name,desc,symbol,tags])=>({type,name,desc,symbol,tags,value:'/'+name}))
    return [
      ...own('skill',[...(c.sample?c.skill:[]),...(c.extra?[c.add]:[])]),
      ...own('command',c.sample?c.command:[]),
      ...own('common',c.common.map(name=>[name,...common[name]]))
    ]
  }
  function history(){
    get('threads').innerHTML=Object.entries(chats).map(([id,c])=>`
      <button class="thread ${id===current?'active':''}" data-id="${id}" aria-pressed="${id===current}">
      ${avatar(id)}<span class="copy"><strong>${c.name}</strong><small>${c.kind}</small></span></button>`).join('')
    const c=chats[current]
    get('who').innerHTML=`${avatar(current)}<strong>${c.name}</strong>${c.common?'<small>智能体</small>':''}`
    const box=get('messages')
    box.innerHTML='<div class="stamp">今天 15:30</div>'+c.history.map(([mine,text])=>
      `<div class="bubble ${mine?'me':''}">${avatar(mine?'self':current)}<p>${esc(text)}</p></div>`).join('')
    box.scrollTop=box.scrollHeight
  }
  function settings(){
    const c=chats[current]
    get('sample').hidden=get('sync').hidden=get('slash').hidden=!c.verified
    get('source').textContent=c.verified?(c.sample?'根目录示例':'仅新增内容')+' · 第 '+c.revision+' 版':
      !c.common?'普通聊天 · 不接管输入':scenario==='loading'?'正在识别，暂不显示菜单':'未验证机器人身份，已停用菜单'
    if(!c.verified)return
    if(!c.sample&&!c.extra)get('source').textContent='根目录为空'
    get('sample').textContent=c.sample||c.extra?'模拟空目录':'加入示例'
    get('sync').textContent=c.extra?'移除「'+c.add[0]+'」':'模拟新增技能'
    get('sync').className=c.extra?'focus':''
  }
  function highlight(i){
    if(!choices.length)return
    selected=(i+choices.length)%choices.length
    results.querySelectorAll('.entry').forEach((el,n)=>el.setAttribute('aria-selected',String(n===selected)))
    const el=get('option-'+selected)
    input.setAttribute('aria-activedescendant',el.id)
    el.scrollIntoView({block:'nearest'})
  }
  function draw(){
    const c=chats[current],v=input.value
    c.draft=v
    get('send').disabled=!v.trim()
    get('slash').disabled=!!v&&!v.startsWith('/')
    const modelMenu=c.verified&&c.common.includes('model')&&/^\/model +[^\n]*$/i.test(v)
    pop.hidden=closed||!c.verified||(!/^\/[^\s/]*$/.test(v)&&!modelMenu)
    input.setAttribute('aria-expanded',String(!pop.hidden))
    input.removeAttribute('aria-activedescendant')
    get('hint').textContent=!c.verified?'':!pop.hidden?'输入关键词筛选':v==='/model'?'空格选型号 · 回车查看':!v?'输入 / 查看操作':'回车模拟发送'
    choices=[]
    results.innerHTML=''
    if(pop.hidden)return
    const query=(modelMenu?v.slice(7):v.slice(1)).trim().toLowerCase()
    const list=modelMenu?c.models.map((name,i)=>({type:'model',name,desc:c.model===i?'当前使用':'切换到此型号',symbol:'brain',value:'/model '+name,tags:''})):rows(c)
    choices=list.filter(item=>[item.name,item.tags].some(s=>s.toLowerCase().includes(query)))
    get('popTop').innerHTML=`${avatar(current)}${c.name}<span class="count">${modelMenu?'选择模型':choices.length+' 项可用操作'}</span>`
    const labels={skill:'技能',command:'命令',common:'通用操作',model:'模型'}
    results.innerHTML=choices.map((item,i)=>{
      const t=item.type
      const heading=choices[i-1]?.type===t?'':`<div class="section">${labels[t]}${t==='skill'||t==='command'?`<small>${t}/</small>`:''}</div>`
      return heading+`<button class="entry ${t}" id="option-${i}" data-index="${i}" role="option" tabindex="-1" aria-selected="${i===0}">
        <span class="symbol">${icon(item.symbol)}</span><b>${t==='model'?'':'/'}${esc(item.name)}</b><span class="desc">${esc(item.desc)}</span><span class="arrow">${icon('enter')}</span></button>`
    }).join('')||'<div class="no-match">没有匹配项，试试其他关键词</div>'
    selected=0
    results.scrollTop=0
    if(choices.length)input.setAttribute('aria-activedescendant','option-0')
  }
  function open(id){
    current=id
    const c=chats[id]
    history()
    settings()
    input.value=c.draft
    input.placeholder='发送给 '+c.name
    closed=!!c.filled
    draw()
    input.focus()
  }
  function fill(i){
    if(!choices[i])return
    input.value=choices[i].value
    chats[current].filled=closed=true
    draw()
    input.focus()
  }
  function send(){
    const c=chats[current],text=input.value.trim()
    if(!text)return
    c.history.push([true,text])
    if(c.verified&&text.startsWith('/')){
      const item=rows(c).find(x=>x.value===text.split(/\s/)[0])
      let reply='当前机器人没有这个操作。'
      if(item?.name==='model'){
        const index=c.models.findIndex(m=>'/model '+m===text)
        if(index!==-1)c.model=index
        reply='当前模型：'+c.models[c.model]+'。输入 /model 再按空格可选择型号。'
      }else if(item?.name==='skills'||item?.name==='help'){
        reply=rows(c).filter(x=>item.name==='help'||x.type==='skill').map(x=>x.value).join('、')||'当前机器人根目录下没有技能。'
      }else if(item)reply='已收到 '+item.value+'。这是演示，没有执行实际操作。'
      c.history.push([false,reply])
    }
    c.draft=''
    c.filled=false
    open(current)
  }
  get('threads').onclick=e=>{
    const b=e.target.closest('[data-id]')
    if(b)open(b.dataset.id)
  }
  results.onmousedown=e=>e.preventDefault()
  results.onclick=e=>{
    const b=e.target.closest('[data-index]')
    if(b)fill(Number(b.dataset.index))
  }
  results.onmousemove=e=>{
    const b=e.target.closest('[data-index]')
    if(b&&Number(b.dataset.index)!==selected)highlight(Number(b.dataset.index))
  }
  input.oninput=()=>{chats[current].filled=closed=false;draw()}
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
    if(!pop.hidden){
      if(e.key==='Escape'){e.preventDefault();closed=true;draw();return}
      if(choices.length&&['ArrowUp','ArrowDown'].includes(e.key)){
        e.preventDefault();highlight(selected+(e.key==='ArrowUp'?-1:1));return
      }
      if(e.key==='Enter'){
        e.preventDefault()
        if(!e.repeat&&choices.length)fill(selected)
        return
      }
    }
    if(e.key==='Enter'){e.preventDefault();if(!e.repeat)send()}
  }
  get('slash').onclick=()=>{input.value='/';input.oninput();input.focus()}
  get('send').onclick=send
  get('sample').onclick=()=>{
    const c=chats[current]
    c.sample=!(c.sample||c.extra);c.extra=false;c.revision++
    settings();draw();input.focus()
  }
  get('sync').onclick=()=>{
    const c=chats[current]
    c.extra=!c.extra;c.revision++
    settings();draw();input.focus()
  }
  get('reset').onclick=()=>window.location.reload()
  get('messages').onclick=()=>{closed=true;draw()}
  open(current)
})()
