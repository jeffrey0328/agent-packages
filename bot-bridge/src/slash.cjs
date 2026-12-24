const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')

const hash=s=>crypto.createHash('sha256').update(s).digest('hex')
const valid=/^[a-zA-Z0-9\u3400-\u9fff][a-zA-Z0-9_\u3400-\u9fff-]{0,62}$/
const common={
  model:'切换模型与思考强度',skills:'查看本机器人根目录的技能',memory:'查看或调整私聊记忆',
  help:'查看可用操作',recall:'按关键词检索自己的私聊',cancel:'取消待确认操作',
  reset:'开始新会话并取消待确认操作',workspace:'查看当前工作目录',ping:'检查飞书连接',pair:'关联本机斜杠菜单'
}
const reserved=[...Object.keys(common),'skill','confirm']
function safe(p,folder){
  const stat=fs.lstatSync(p)
  return !stat.isSymbolicLink()&&!path.relative(p,fs.realpathSync.native(p))&&
    (folder?stat.isDirectory():stat.isFile()&&stat.nlink===1&&stat.size<=40000)
}
function entry(dir,type,file){
  const folder=path.join(dir,file)
  const flat=/\.md$/i.test(file)
  const base=flat?file.slice(0,-3):file
  if(!valid.test(base)||(!flat&&!safe(folder,true)))return
  const target=flat?folder:path.join(folder,type==='skill'?'SKILL.md':'COMMAND.md')
  if(!safe(target,false))return
  let body=fs.readFileSync(target,'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').trim()
  if(!safe(target,false)||!body||body.includes('\0'))return
  const meta={}
  if(body.startsWith('---\n')){
    const m=body.match(/^---\n([\s\S]+?)\n---\n([\s\S]+)$/)
    if(!m)return
    for(const line of m[1].split('\n')){
      const pair=line.match(/^(name|description):\s*(.+)$/)
      if(!pair)continue
      if(Object.hasOwn(meta,pair[1]))return
      const value=pair[2].trim()
      meta[pair[1]]=value.startsWith('"')?JSON.parse(value):value.replace(/^'(.*)'$/,'$1')
    }
    body=m[2].trim()
  }
  const name=meta.name??base
  if(!body||typeof name!=='string'||!valid.test(name)||reserved.includes(name.toLowerCase()))return
  const description=meta.description|| (type==='skill'?'本地技能':'本地命令')
  if(typeof description!=='string'||/[\r\n\0]/.test(description))return
  return {type,name,description:description.slice(0,120),body}
}
function catalog(root,grants){
  const items=[],seen=new Map()
  for(const type of ['skill','command']){
    if(!grants.includes(type))continue
    try{
      const dir=path.join(root,type)
      if(!safe(root,true)||!safe(dir,true))continue
      for(const file of fs.readdirSync(dir).sort()){
        try{
          const item=entry(dir,type,file)
          if(!item)continue
          const key=item.name.toLowerCase()
          seen.set(key,seen.has(key)?null:item)
        }catch{} // An invalid entry never masks a valid sibling.
      }
    }catch{} // Missing, redirected or unreadable root: no entries.
  }
  for(const item of seen.values())if(item)items.push(item)
  for(const [name,description] of Object.entries(common))
    if(grants.includes(name))items.push({type:'common',name,description})
  return items
}
function discovery({appId,owner,name,profile,root,grants,kind='direct',dir=path.join(process.env.LOCALAPPDATA,'Blackbean','Slash','v1'),record=()=>{}}){
  if(!appId||!owner||!name||!profile||!path.isAbsolute(root)||!Array.isArray(grants))throw Error('invalid binding')
  const id=hash(JSON.stringify([appId,owner]))
  const file=path.join(dir,id+'.json')
  const binding=path.join(dir,'bindings',id+'.json')
  let pair=null,models=[],current='',timer,refreshing=false,warning=false,stopped=false
  try{
    if(grants.includes('pair')&&safe(binding,false)){
      const saved=JSON.parse(fs.readFileSync(binding,'utf8'))
      if(saved.id===id&&saved.name===name&&saved.profile===profile&&saved.root===hash(root)&&
        /^[a-f0-9]{64}$/.test(saved.pair?.chat)&&/^斜杠菜单配对 · [a-f0-9-]{36}$/.test(saved.pair.proof))
        pair=saved.pair
    }
  }catch{}
  const list=()=>catalog(root,grants)
  function snapshot(){
    const items=list().map(({type,name,description})=>({type,name,description}))
    const data={protocol:1,id,name,profile,kind,scope:'owner-p2p',permissions:grants,items,
      models:grants.includes('model')?models:[],current:grants.includes('model')?current:''}
    return {...data,revision:hash(JSON.stringify(data)),pair,expires:Date.now()+12000}
  }
  function publish(){
    if(stopped)return
    try{
      fs.mkdirSync(dir,{recursive:true})
      if(!safe(dir,true))throw Error('unsafe directory')
      const tmp=file+'.'+crypto.randomUUID()+'.new'
      fs.writeFileSync(tmp,JSON.stringify(snapshot()),{flag:'wx'})
      fs.renameSync(tmp,file)
      warning=false
    }catch{
      if(!warning)record('桌面斜杠菜单清单发布失败')
      warning=true
    }
  }
  function paired(chat,receipt,proof){
    if(!grants.includes('pair')||!chat||!receipt?.message_id||receipt.chat_id!==chat||
      !/^斜杠菜单配对 · [a-f0-9-]{36}$/.test(proof))return false
    pair={chat:hash(chat),proof,at:Date.now()}
    try{
      fs.mkdirSync(path.join(dir,'bindings'),{recursive:true})
      if(!safe(path.join(dir,'bindings'),true))throw Error('unsafe directory')
      const tmp=binding+'.'+crypto.randomUUID()+'.new'
      fs.writeFileSync(tmp,JSON.stringify({id,name,profile,root:hash(root),pair}),{flag:'wx'})
      fs.renameSync(tmp,binding)
    }catch{record('桌面配对只在本次运行中有效')}
    publish()
    return !warning
  }
  function start(load){
    stopped=false
    clearInterval(timer)
    let next=0
    const tick=()=>{
      publish()
      if(!load||!grants.includes('model')||refreshing||Date.now()<next)return
      refreshing=true
      load().then(data=>{
        models=data.models
        current=data.current
      }).catch(()=>{models=[];current=''}).finally(()=>{
        refreshing=false;next=Date.now()+120000;publish()
      })
    }
    tick()
    timer=setInterval(tick,2500)
  }
  function stop(){
    stopped=true
    clearInterval(timer)
    try{fs.unlinkSync(file)}catch{}
  }
  function resolve(text){
    const items=list()
    const verb=text.split(/\s/)[0].slice(1).toLowerCase()
    const found=items.find(x=>x.name.toLowerCase()===verb)
    if(!found)return {reply:'本机器人没有这个斜杠操作。发送 /help 查看当前可用项。'}
    const arg=text.slice(verb.length+1).trim()
    if(found.type!=='common')return {local:found,arg}
    if(verb==='help'||verb==='skills'){
      const result=items.filter(x=>verb==='help'||x.type==='skill').map(x=>'/'+x.name+'  '+x.description)
      return {reply:result.join('\n')||'本机器人根目录下还没有可用技能。'}
    }
    if(arg&&!['model','memory','recall'].includes(verb))return {reply:'请单独发送 /'+verb+'。'}
    return {verb,arg}
  }
  return {start,stop,paired,snapshot,resolve,changed(model){current=model;publish()}}
}
module.exports={catalog,discovery,common}
