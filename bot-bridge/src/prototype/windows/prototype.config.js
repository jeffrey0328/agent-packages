function scene(id,label){
  const render=ctx=>`<link rel="stylesheet" href="menu.css"><div id="demo" data-chat="${id}" data-state="${ctx.state}"></div><script src="menu.js"><\/script>`
  return {id,label,render,states:{empty:render,loading:render,error:render}}
}
window.PROTOTYPE={
  product:'飞书斜杠菜单',
  ends:{windows:{
    ready:true,techNote:'电脑端负责悬浮菜单和键盘交互。每个机器人按身份和权限独立发布清单。示例数据只在原型内变化，不访问飞书或电脑文件。',
    devices:[{id:'regular',label:'1120 × 760',w:1120,h:760},{id:'small',label:'860 × 660',w:860,h:660}],
    schemes:[{id:'light',label:'浅色',vars:{}}],layouts:[{id:'above',label:'输入框上方'}],
    versions:[{id:'v1',label:'第一版'}],
    pages:[scene('jokki','Jokki'),scene('dev','开发机器人'),scene('person','普通私聊')]
  }}
}
