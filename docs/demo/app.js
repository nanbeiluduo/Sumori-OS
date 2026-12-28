'use strict'
const art='art/', mem='sumori-lab-os-v1'
const sumoriMark='<img class="sumoriMark" src="../media/Sumori-OS.svg" width="212" height="46" alt="Sumori OS">'
const defaults={...deviceDefaults,name:'阿禾',book:'s0',battery:82,charge:true,wifi:true,bt:false,linked:false,auto:true,card:0,stand:0,refresh:1,clock:0,date:0,bat:1,net:true,time:true,showDate:true,pct:true,fontsize:33,spacing:1,margin:1,indent:2,font:'内置',filter:0,grid:false,sort:0,pos:{},fav:[],marks:{},renamed:{},hidden:[],history:{},update:0,freq:2,version:'1.0.0',nextCheck:0,flip:false,private:true,showFoot:true,reverse:false,apps:[true,true,true,true,true,true,true,true]}
let st=structuredClone(defaults)
try{Object.assign(st,JSON.parse(localStorage.getItem(mem))||{})}catch{}
function save(){try{localStorage.setItem(mem,JSON.stringify(st))}catch{toast('偏好无法保存，请检查浏览器权限')}}
const stories=['那年冬天，最后一班渡船靠岸的时候，天还没有全黑。潮水漫过最低的一级石阶，灯塔亮了起来。','邮差在岸边等我。他从帆布包里取出一封信，信封的一角皱了，像一只收起翅膀的海鸟。','信纸很薄，背面画了一座房子和两把并排的椅子。窗外是辽阔的海。我把信折回去的时候，忽然听见远处传来两声汽笛。','许多年以后，我还记得那天的海风，记得一小片白色的月亮，在屋顶上空慢慢地升起来。','天色渐暗，街上的人开始往家走。我跟着他们，在灯火刚刚亮起的时候，穿过了那条很长的街。','镇上的书店依旧开着门，一只白猫坐在门槛上。老人摊开手中的地图，指了指海峡对岸的灯。','我想起那个没有雨的春天，我们第一次乘船出海。那天的风轻得像一封没有署名的信。','灯塔下面有一条很窄的小路。每个清晨，沿着那条路走下去，就会在石阶上遇见来收网的人。']
const seed=['海边来信','群山之间','月球旅行','野花图鉴','日光列车','候鸟以北'].map((title,i)=>({id:'s'+i,title,author:['林舟','方原','徐岸','夏白','舒云','陈北'][i],format:i===1?'TXT':'EPUB',cover:art+'book'+i+'.png',parts:['起风','灯火','晚潮','归途','出发','远方'].map((n,j)=>({title:'第'+'一二三四五六'[j]+'章　'+n,text:Array.from({length:22},(_,k)=>stories[(k+i+j*3+2)%8]).join('\n')}))}))
const standNames=['时钟','阅读小票','书封','书墙','自选图片','极简日历','热搜','AI 余额','风景海报','荐书','语录','翻页时钟']
const cardNames=['已挂载 · FAT32','未插卡','exFAT · 未支持','读取超时','只读']
const paths=['home','shelf','stats','apps','settings']
let screen='home',stack=[],popup='',query='',searchMode=false,cursor='',items=[],selected='',fontlist={},images={},kind='',zoom=1,zoomFit=true,held=false,timerPress,toastTimer,stage=0,disabled=false,sleepMode='',sheet='',tab=0,pending='',tempPIN='',secret='',bad=0,cooldown=0,seen=0,clickAt=0,fold=0,rate=2,day=-1,pages=[],pageno=0,dirty=true,baseFont='',demoFont=0,statBook='',readAt=0,refreshCount=0,steps=[],goban=[],round=0,clockEnd=0,seconds=1500,timerLen=25,alarms='',goal=30,reading=null
const inserted=()=>[0,4].includes(st.card)
const library=()=>inserted()?[...items,...seed].filter(x=>!st.hidden.includes(x.id)):seed.slice(0,1)
const current=()=>library().find(x=>x.id===st.book)||library()[0]||seed[0]
const getBook=id=>library().find(x=>x.id===id)||current()
const cover=x=>inserted()&&images['cover'+x.id]||x.cover||''
const face=()=>inserted()&&images.avatar||art+'avatar.png'
const pos=x=>st.pos[x.id]||{ch:x.id==='s0'?2:0,at:0}
const pct=x=>st.pos[x.id]?.progress??({s0:38,s1:12,s2:100}[x.id]||0)
function toast(t){clearTimeout(toastTimer);$('toast').textContent=t;toastTimer=setTimeout(()=>$('toast').textContent='',2400)}
function stamp(){let d=deviceDate(),n=t=>String(t).padStart(2,'0');return {time:(st.clock?(d.getHours()%12||12):n(d.getHours()))+':'+n(d.getMinutes())+(st.clock?d.getHours()>=12?' PM':' AM':''),date:[n(d.getMonth()+1)+'/'+n(d.getDate())+' 周'+'日一二三四五六'[d.getDay()],(d.getMonth()+1)+'月'+d.getDate()+'日',d.getFullYear()+'/'+n(d.getMonth()+1)+'/'+n(d.getDate())][st.date]}}
function battery(i=st.bat){return `<span class="battery">${i<2?st.battery+'%':''}${i?'<span class="cell">'+(i===2?st.battery:'<i style="width:'+st.battery+'%"></i>')+'</span>':''}${i===3?st.battery:''}</span>`}
function status(){const d=stamp();return `<button type="button" class="bar" data-a="center" aria-label="下拉控制中心"><b>${st.time?d.time:''}</b>${st.showDate?d.date:''}<div class="push"></div>${st.bt&&st.net?icon('Bluetooth',14):''}${st.net&&st.wifi?icon('Wifi',15):''}${st.pct?battery():''}${st.charge?icon('Zap',13):''}</button>`}
const poster=(x,cl='')=>cover(x)?img(cover(x),cl):`<div style="background:#ddd;display:grid;align-content:center;text-align:center;font-size:13px;padding:6px;height:100%;overflow:hidden;overflow-wrap:anywhere">${esc(x.title)}</div>`
function home(){
 const x=current(),second=library().find(y=>y!==x),d=today()
 return title('晚上好，'.replace('晚上',deviceDate().getHours()<12?'上午':deviceDate().getHours()<18?'下午':'晚上')+st.name,b('go:profile',img(face(),'face'),'','机主资料'))+
 b('read:'+x.id,`${x.id.startsWith('s')?img(art+'coast.png'): '<div style="height:141px;background:#eee;display:flex;justify-content:center"><div style="width:103px;height:141px">'+poster(x)+'</div></div>'}
 <div class="flex muted" style="margin-top:18px">正在阅读 <b>${pct(x)}%</b></div>
 <div class="detail flex"><div style="min-width:0"><h2 class="ellipsis">${esc(x.title)}</h2><div class="ellipsis muted" style="margin-top:4px">${esc(x.author)}　 /　 ${esc(x.parts[pos(x).ch]?.title)}</div></div><span class="round">${icon('ArrowRight',21)}</span></div>${progress(pct(x))}`,'hero','继续阅读')+
 b('nav:2',`<div><div class="muted">今日阅读</div><span class="num">${d}</span>分钟</div><div><div class="muted">连续阅读</div><span class="num">14</span>天</div>`,'metrics')+
 (second?bookRow(second,true):big('go:card','插入存储卡'))
}
function bookRow(x,mini=false){return `<div class="shelf" style="${mini?'height:76px;border:0':''}">${b('read:'+x.id,`<div style="width:${mini?35:50}px;flex:none;height:${mini?50:71}px">${poster(x)}</div><div style="min-width:0;flex:1"><strong class="ellipsis" style="font-size:15px">${esc(x.title)}</strong><div class="muted ellipsis" style="margin:5px 0">${mini?'另一本在读':esc(x.author)+'　 /　 '+x.format}</div>${mini?'':'<div class="flex">'+progress(pct(x))+'<small>'+pct(x)+'%</small></div>'}</div>${mini?pct(x)+'%'+icon('ChevronRight',15):''}`)}${mini?'':ib('detail:'+x.id,'Ellipsis','书籍详情')}</div>`}
function shelf(){
 let list=library().filter(x=>!st.filter||(st.filter===1?pct(x)>0&&pct(x)<100:st.fav.includes(x.id))).filter(x=>ime.matches(x.title,query)||ime.matches(x.author,query))
 if(st.sort===0)list.sort((a,b)=>(st.pos[b.id]?.time||0)-(st.pos[a.id]?.time||0))
 if(st.sort===1)list.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'))
 if(st.sort===2)list.sort((a,b)=>a.author.localeCompare(b.author,'zh-CN'))
 return title('书架',ib('find','Search','搜索书籍')+ib('import','Plus','导入书籍'))+(searchMode?'<input id="search" placeholder="搜索书名或作者" value="'+esc(query)+'">':'')+
 seg('filter',['全部 '+library().length,'在读 '+library().filter(x=>pct(x)>0&&pct(x)<100).length,'收藏 '+library().filter(x=>st.fav.includes(x.id)).length],st.filter)+
 `<div class="flex muted">${b('sort',['最近阅读','书名排序','作者排序','添加时间'][st.sort]+icon('ChevronDown',13))}${ib('toggle:grid',st.grid?'List':'LayoutGrid','切换展示方式')}</div>`+(!inserted()?big('go:card','存储卡不可用 · 查看详情',false):'')+
 (!list.length?'<div class="blank">没有匹配的书籍</div>':st.grid?'<div class="grid">'+list.map(x=>b('detail:'+x.id,'<div style="height:132px;margin-bottom:6px">'+poster(x)+'</div><span class="ellipsis">'+esc(x.title)+'</span>')).join('')+'</div>':list.map(x=>bookRow(x)).join(''))
}
function detail(){
 const x=getBook(selected)
 return title('书籍详情','',true)+'<div class="center"><div style="width:126px;height:180px;margin:12px auto">'+poster(x)+'</div><h3 style="overflow-wrap:anywhere">'+esc(x.title)+'</h3><p>'+esc(x.author)+' / '+x.format+' / '+pct(x)+'%</p></div>'+big('read:'+x.id,'继续阅读')+row('fav','Bookmark',st.fav.includes(x.id)?'取消收藏':'收藏本书')+row('choose:cover','Image','更换封面')+row('clearpos','RotateCcw','清空进度')+row('remove','Trash2','移除书籍')
}
function today(){return 48+Math.floor((st.history[deviceDate().toDateString()]||0)/60)}
function report(){
 const {start,until,total}=statsPeriod(),period=rate===0?'今日阅读':'区间阅读'
 const c=document.createElement('canvas');c.width=1080;c.height=1440;let x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,1080,1440);x.drawImage($('sky'),0,320,1080,510);x.fillStyle='#151515'
 for(let [s,y,z] of [['Sumori OS　 /　 '+period,155,60],[dateISO(start)+'  —  '+dateISO(until),245,38],[total+' 分钟',1100,150],['我的阅读日记　 /　 含演示数据',1320,36]]){x.font='bold '+z+'px Pico, sans-serif';x.fillText(s,75,y)}
 const a=document.createElement('a');a.download=period+'.png';a.href=c.toDataURL();a.click()
}

function typography(){return 'font-size:'+st.fontsize/2+'px;line-height:'+[1.48,1.79,2][st.spacing]+';font-family:'+(inserted()&&fontlist[st.font]||'Pico')+',Pico,sans-serif'}
function buildPages(){
 const x=current(),p=pos(x),part=x.parts[p.ch]||x.parts[0],id=[x.id,p.ch,typography(),st.margin,st.indent,st.capital].join('|')
 if(baseFont===id&&!dirty)return
 baseFont=id;dirty=false
 const w=(st.wide?608:342)-2*[12,19,28][st.margin],indent='　'.repeat(st.indent)
 let probe=document.createElement('div')
 probe.style.cssText='position:fixed;left:-9999px;top:0;height:491px;overflow:hidden;white-space:pre-wrap;word-break:break-word;overflow-wrap:anywhere;width:'+w+'px;'+typography()
 const height=st.wide?225:491
 probe.style.height=height+'px'
 document.body.append(probe)
 const full=part.text||part.title
 let loc=Math.min(p.at,full.length-1),start=Math.max(0,Math.floor(loc/16000)*16000)
 pages=[]
 const limit=Math.min(full.length,start+16000)
 function sample(a,b){return ((!a||full[a-1]==='\n')?indent:'')+full.slice(a,b).replace(/(^|\n)([ \t]*)([a-z])/g,(s,n,z,l,i)=>st.capital&&(i||a===0||full[a-1]==='\n')?n+z+l.toUpperCase():s).replace(/\n/g,'\n'+indent).trimEnd()}
 do{
 let lo=start+1,hi=Math.min(start+1500,limit)
 while(lo<hi){let m=Math.ceil((lo+hi)/2);probe.textContent=sample(start,m);if(probe.scrollHeight>height)hi=m-1;else lo=m}
 if(lo<limit&&/[\uDC00-\uDFFF]/.test(full[lo]))lo--
 if(lo<limit&&/[，。！？、：；”）》】]/.test(full[lo])&&lo>start+3)lo--
 if(lo<=start)lo=start+1
 pages.push({at:start,text:sample(start,lo),next:lo});start=lo
 }while(start<limit)
 probe.remove();pageno=Math.max(0,pages.findLastIndex(v=>v.at<=loc))
}
function setPos(ch,at=0,redo=true){
 let x=current(),total=x.parts.reduce((a,p)=>a+p.text.length,0),done=x.parts.slice(0,ch).reduce((a,p)=>a+p.text.length,0)+at
 st.pos[x.id]={ch,at,time:Date.now(),progress:Math.min(100,Math.floor(done*100/Math.max(1,total)))}
 sheet='';dirty=redo;save();render()
}
function turn(step){
 if(sheet){sheet='';return render()}
 let x=current(),p=pos(x),ch=p.ch,text=x.parts[ch].text
 let next=pageno+step,chars=pages[pageno].text.replace(/\s/g,'').length
 if(pages[next]){pageno=next;setPos(ch,pages[next].at,false)}
 else if(step>0&&pages[pageno].next<text.length)setPos(ch,pages[pageno].next)
 else if(step<0&&pages[0].at>0)setPos(ch,pages[0].at-1)
 else if(x.parts[ch+step])setPos(ch+step,step>0?0:Math.max(0,x.parts[ch-1].text.length-1))
 else{if(step>0){st.pos[x.id]={...p,progress:100,time:Date.now()};save();render()}toast(step<0?'已经是第一页':'已读完本书');return}
 countTurn(step,chars)
 if(st.refresh===0||st.refresh===1&&++refreshCount%14===0)flash()
}
function markList(all=false){
 let rows=[]
 for(let x of all?library():[current()])for(let [i,m] of (st.marks[x.id]||[]).entries())rows.push(b('locate:'+x.id+':'+i,'<div style="min-width:0;flex:1"><b class="ellipsis">'+esc(x.title)+' · '+esc(x.parts[m.ch]?.title)+'</b><small class="ellipsis">'+esc(m.quote)+'</small></div>','row'))
 return rows.join('')||'<div class="blank">暂无书签</div>'
}
function reader(){
 buildPages()
 let x=current(),p=pos(x),m=(st.marks[x.id]||[]).some(i=>i.ch===p.ch&&i.at>=pages[pageno].at&&i.at<pages[pageno].next)
 let s=`<div class="read" style="padding:0 ${[12,19,28][st.margin]}px">
 <div class="readfoot">${ib('back','ArrowLeft','退出阅读',16)}<button class="ellipsis" data-a="center" aria-label="控制中心">${esc(x.parts[p.ch].title)}</button>${ib('mark',m?'BookMarked':'Bookmark',m?'删除书签':'添加书签',18)}</div>
 <div class="paper" tabindex="0" role="button" aria-label="正文" style="${typography()}">${esc(pages[pageno].text)}</div>
 ${progress(pct(x))}<button class="readfoot" data-a="toggle:showFoot">${st.showFoot?'<b>'+pct(x)+'%</b><span class="ellipsis">'+esc(x.title)+'</span><span style="white-space:nowrap">'+(pageno+1)+' / '+pages.length+(x.parts[p.ch].text.length>16000?' 段内':'')+'</span>':''}</button></div>`
 if(!sheet)return s
 let inner=[x.parts.map((a,i)=>b('ch:'+i,`<span class="ellipsis" style="margin:0;text-align:left;color:black">${esc(a.title)}</span>${p.ch===i?icon('Check'):''}`,'row')).join(''),
 row('go:fonts','Type','阅读字体',esc(inserted()?st.font:'内置'))+
 [['字号',seg('fontStep',['−',st.fontsize,'＋'],1)],['行距',seg('spacing',['紧凑','标准','疏朗'],st.spacing)],['边距',seg('margin',['窄','适中','宽'],st.margin)],['首行缩进',seg('indent',['无','1 字','2 字'],st.indent)]].map(([t,v])=>'<div class="flex"><b>'+t+'</b>'+v+'</div>').join('')+toggle('capital','Type','英文段首大写',st.capital)+big('sheetClose','完成'),
 big('mark',m?'移除当前书签':'添加当前书签',false)+markList(),
 toggle('wide','RotateCw','横屏阅读',st.wide)+row('go:display','Sun','显示设置')+toggle('reverse','ArrowUpDown','交换翻页区域',st.reverse)+row('flash','RefreshCw','清除残影')+row('nav:0','House','返回主页')][tab]
 return s+'<div class="sheet"><div class="flex">'+seg('tab',['目录','排版','书签','更多'],tab)+ib('sheetClose','X','关闭')+'</div>'+inner+'</div>'
}
const apps=['传书','番茄钟','翻页钟','五子棋','推箱子','画廊','闹钟','摘录','令牌']
const appLinks=['import','go:timer','deskclock','go:game','go:box','go:gallery','go:alarm','go:marks','go:otp']
function clockTime(){let n=clockEnd?Math.max(0,Math.ceil((clockEnd-Date.now())/1000)):seconds;return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')}
function appsPage(){return title('应用',b('go:manage','管理'))+(st.apps[1]?b('go:timer','<div style="text-align:left">番茄钟<div id="clock" style="font-size:32px;font-weight:650">'+clockTime()+'</div></div>'+icon(clockEnd?'Pause':'Play',26),'big solid').replace('class="big solid"','class="big solid" style="height:110px;justify-content:space-between;padding:18px;border-radius:12px"'):'')+label('所有应用')+'<div class="appgrid">'+apps.map((t,i)=>st.apps[i]?b(appLinks[i],'<i>'+icon(['Upload','Timer','Clock','Grid3x3','Box','Images','AlarmClock','NotebookPen','KeyRound'][i],24)+'</i>'+t):'').join('')+'</div>'}
function board(){
 let squares=Array.from({length:121},(_,i)=>b('stone:'+i,goban[i]?(goban[i]===1?'●':'○'):'','point','落子 '+(i+1))).join('')
 return title('五子棋','',true)+'<p>'+ (round?'本局结束':(steps.length%2?'白':'黑')+'方落子 · 双人对弈')+'</p><div style="display:grid;grid-template-columns:repeat(11,1fr);border:1px solid">'+squares+'</div>'+big('undo','悔棋',false)+big('newGame','重新开始')
}
let man=30,crate=24
function boxGame(){
 return title('推箱子','',true)+'<p>把方块推到空心圆上。</p><div style="display:grid;grid-template-columns:repeat(7,1fr)">'+Array.from({length:49},(_,i)=>'<div style="height:39px;border:1px solid #eee;display:grid;place-items:center;background:'+(wall(i)?'#333':'white')+'">'+(i===man?icon('User'):i===crate?icon('Box',25):i===11?'◎':'')+'</div>').join('')+'</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px"><span></span>'+ib('move:-7','ChevronUp','向上')+'<span></span>'+ib('move:-1','ChevronLeft','向左')+ib('move:7','ChevronDown','向下')+ib('move:1','ChevronRight','向右')+'</div>'+big('newBox',crate===11?'已完成 · 再玩一次':'重来',false)
}
const wall=i=>i%7===0||i%7===6||i<7||i>=42||i===16
function sleepPage(mode){
 const x=current(),d=stamp()
 let s=''
 if(mode==='off')return offPage()
 if(mode==='locked'||mode==='pin'||mode==='confirm')return pinPage()
 let type=mode==='desk'?0:st.pin&&st.private?5:st.stand
 if(type===0)s=img(art+'night.png')+'<div class="center" style="position:absolute;top:54px;width:100%;color:white"><b style="font-size:46px">'+d.time+'</b><div>'+d.date+'</div></div>'
 if(type===1)s=`<div style="height:100%;background:#ddd;padding:27px"><div class="center" style="height:100%;background:white;padding:32px 20px;border-block:6px dotted #ddd">${icon('BookOpen',41)}<h2 style="margin:21px 0">今日阅读小票</h2>${d.date}<hr><p>最近阅读</p><h3 class="ellipsis">${esc(x.title)}</h3><p>${esc(x.author)}　/　${pct(x)}%</p><hr>今日合计<div class="num">${today()} 分钟</div><p>今天读到这里，明天接着看。</p><div style="margin-top:35px;height:43px;background:repeating-linear-gradient(90deg,#111 0 2px,white 2px 4px,#111 4px 9px,white 9px 12px)"></div></div></div>`
 if(type===2)s='<div style="height:463px">'+poster(x)+'</div><div style="padding:17px"><h2 class="ellipsis">'+esc(x.title)+'</h2><p>'+esc(x.author)+'　 /　'+pct(x)+'%</p>'+progress(pct(x))+'</div>'
 if(type===3)s='<div style="padding:17px"><h2 style="margin:14px 0">藏书印记　'+library().length+' 本</h2>'+[3,4,5].map((n,k)=>'<div style="display:grid;grid-template-columns:repeat('+n+',1fr);gap:6px;border-bottom:2px solid;padding-bottom:8px;margin:32px 0">'+Array.from({length:n},(_,i)=>'<div style="height:'+Math.round(415/n)+'px">'+poster(library()[(i+k*3)%library().length])+'</div>').join('')+'</div>').join('')+'</div>'
 if(type===4)s=img(inserted()&&images.wall||art+'night.png')
 if(type===5){let now=deviceDate(),y=now.getFullYear(),m=now.getMonth();s='<div style="padding:135px 20px"><h2>'+y+' 年 '+(m+1)+' 月</h2><hr><div style="display:grid;grid-template-columns:repeat(7,1fr);text-align:center;line-height:41px">'+[...'日一二三四五六',...Array(new Date(y,m,1).getDay()).fill(''),...Array.from({length:new Date(y,m+1,0).getDate()},(_,j)=>j+1)].map(t=>'<span class="'+(t===now.getDate()?'solid':'')+'">'+t+'</span>').join('')+'</div></div>'}
 if(type===6||type===7)s=subscriptionCard(type)
 if(type>=8)s=dailyCard(type)
 return s+edge('LockOpen')
}
function pinPage(){
 return '<div class="center" style="padding:70px 28px 0">'+icon('Lock',25)+'<h2 style="margin:23px 0">'+({pin:'设置演示密码',confirm:'确认演示密码',locked:'输入演示密码'}[sleepMode])+'</h2>'+(sleepMode==='pin'?seg('digits',['4 位','6 位'],st.digits===6?1:0):'<p>仅用于本地交互测试</p>')+'<div style="margin:20px 0;font-size:22px;letter-spacing:10px">'+Array.from({length:sleepMode==='locked'?st.pin.length:st.digits||4},(_,i)=>secret.length>i?'●':'○').join('')+'</div><div class="keypad">'+[1,2,3,4,5,6,7,8,9,'',0,'del'].map(k=>k===''?b('pinExit',sleepMode==='locked'?'重置':'取消','muted'):b('digit:'+k,k==='del'?icon('Delete'):k)).join('')+'</div></div>'+tips([null,null,'ArrowLeft'])
}

function settings(){
 return title('设置',ib('go:lookup','Search','查找设置'))+
 b('go:profile',img(face(),'face')+'<div style="text-align:left;flex:1"><h3>'+esc(st.name)+'</h3><span class="muted">本地机主</span></div>'+icon('ChevronRight',15),'big').replace('class="big"','class="big" style="border:none;height:50px;gap:14px;margin:5px 0"')+
 label('连接')+row('go:wifi','Wifi','无线网络',st.wifi?esc(st.ssid||'书房'):'关闭')+row('go:bt','Bluetooth','蓝牙',st.bt?st.linked?'已连接':'未连接':'关闭')+
 row('go:timeSettings','Clock','时间与日期',stamp().time)+row('go:weather','CloudSun','天气服务',st.weatherMode===2?'已关闭':cities[cityId()][0])+label('个性化')+row('go:feeds','Newspaper','待机内容','热搜 / AI 余额')+
 row('go:display','Sun','显示与状态栏',['清晰','均衡','极速'][st.refresh])+row('go:sleep','Lock','待机与密码',standNames[st.stand])+row('go:shutdown','Power','关机画面',shutdownNames[st.offStyle])+label('系统')+row('go:card','CardSim','存储空间',cardNames[st.card])+row('go:update','CloudDownload','系统更新',st.update===2?'已下载':st.version==='1.1.0'?'已是最新':'有新版本')+row('go:about','Info','关于本机','Sumori OS')+row('guide','CircleHelp','开机引导与按键教程','重看')
}
function card(){
 let available=inserted()
 if(!available)return title('存储卡','',true)+'<div class="center">'+icon('CardSim',56)+'<h2>'+['','暂未检测到存储卡','当前不支持 exFAT','读取超时'][st.card]+'</h2></div>'+
 (st.card===2?row('cardInfo','CardSim','microSD 卡','29.7 GiB')+'<p>要将这张卡格式化为 FAT32 吗？格式化会删除卡上全部文件。请先备份。</p>'+big('back','暂不处理')+big('format','查看格式化选项',false):'<p>请在模拟面板切换卡状态，再重新检测。未更改文件。</p>'+big('probe','重新检测')+big('back','稍后处理',false))
 let used=items.reduce((a,x)=>a+x.size,0)/1024/1024
 return title('存储空间','',true)+label('microSD　/　FAT32　模拟卡')+'<span class="num">'+(29.7-used/1024).toFixed(2)+'</span>GiB 可用<br><br>'+progress((2.3+used/1024)/32*100)+'<p>总容量 32 GiB · '+(st.card?'只读':'可写')+'</p>'+row('nav:1','Book','导入书籍',items.length+' 本 · '+used.toFixed(2)+' MiB')+row('go:fonts','Type','字体管理')+row('go:gallery','Images','图片')+row('eject','CardSim','安全卸载')+(st.card?'':row('format','Settings2','格式化存储卡'))+label('机身用户区')+progress(32)+'<p>模拟剩余 3.4 / 5.0 MiB</p>'
}
const settingLinks=[['网络','wifi'],['蓝牙','bt'],['显示','display'],['状态栏','bar'],['存储卡','card'],['密码与待机','sleep'],['更新','update'],['字体','fonts'],['关于本机','about'],['机主头像','profile'],['时间与日期 NTP','timeSettings'],['天气服务','weather'],['待机内容','feeds'],['热搜 Top 10','hot'],['AI 用量与余额','quota'],['关机画面','shutdown']]










function view(){
 const page=t=>title(t,'',true)
 switch(screen){
 case 'home':return home()
 case 'shelf':return shelf()
 case 'stats':return stats()
 case 'apps':return appsPage()
 case 'settings':return settings()
 case 'guide':return guide()
 case 'detail':return detail()
 case 'card':return card()
 case 'marks':return page('我的摘录与书签')+markList(true)
 case 'lookup':return page('查找设置')+'<input id="lookup" placeholder="输入设置名称">'+settingLinks.map(([n,k])=>row('go:'+k,'Settings2',n)).join('')
 case 'display':return page('显示与状态栏')+label('墨水屏刷新')+seg('refresh',['清晰','均衡','极速'],st.refresh)+'<p>'+['翻页时模拟全屏闪烁。','文字翻页每 14 次模拟全刷。','跳过翻页闪烁，手动清屏仍可用。'][st.refresh]+'</p>'+row('go:bar','Settings2','自定义状态栏')+row('go:fonts','Type','阅读字体')+toggle('wide','RotateCw','横屏阅读',st.wide)+label('默认正文字号')+seg('fontStep',['−',st.fontsize,'＋'],1)+toggle('reverse','ArrowUpDown','交换翻页区域',st.reverse)+toggle('showFoot','BookOpen','阅读进度栏',st.showFoot)+row('flash','RefreshCw','立即全刷')+row('guide','Smartphone','重看开机引导')
 case 'bar':return page('自定义状态栏')+toggle('time','Clock','显示时间',st.time)+seg('clock',['24 小时','12 小时'],st.clock)+toggle('showDate','Calendar','显示日期',st.showDate)+seg('date',['月日周','月日','年月日'],st.date)+toggle('net','Wifi','显示网络与蓝牙',st.net)+toggle('pct','Battery','电池',st.pct)+label('电量样式')+['仅百分比','图标和百分比','数字在图标内','数字在图标外','仅图标'].map((n,i)=>row('bat:'+i,st.bat===i?'Check':'',n,battery(i),false)).join('')+big('back','完成')
 case 'profile':return page('机主资料')+'<div class="center" style="padding:25px 0"><img alt="头像" style="width:98px;height:98px;margin:auto;border-radius:50%" src="'+face()+'"></div>'+label('昵称')+'<input maxlength="18" id="nick" value="'+esc(st.name)+'">'+big('rename','保存昵称')+row('choose:avatar','UserRound','上传头像')+row('clearAvatar','RotateCcw','恢复默认头像')+'<p>新头像仅存于浏览器，取出模拟卡后显示默认头像。</p>'
 case 'bt':return page('蓝牙')+toggle('bt','Bluetooth','低功耗蓝牙',st.bt)+(st.bt?'<p>模拟连接兼容的翻页器。</p>'+label('已配对')+(st.paired?row('go:paired','Smartphone',st.paired,st.linked?'已连接':'未连接'):'<p>暂无已配对设备</p>')+row('scan','RefreshCw','扫描附近设备')+['Page One','Leaf Remote'].filter(t=>t!==st.paired).map(n=>row('pair:'+n,'Bluetooth',n,'配对')).join(''):'<p>开启后可以模拟翻页器配对。</p>')
 case 'paired':return page(st.paired||'翻页器')+toggle('auto','RotateCcw','自动重连',st.auto)+toggle('reverse','Keyboard','反向翻页',st.reverse)+big('read:'+current().id,'测试翻页')+big('toggle:linked',st.linked?'断开连接':'连接',false)+big('forget','忽略此设备',false)
 case 'wifi':return page('无线网络')+toggle('wifi','Wifi','Wi-Fi',st.wifi)+(st.wifi?label('可用的模拟网络')+['书房','图书馆','客厅'].map(t=>row('join:'+t,'Wifi',t,(st.ssid||'书房')===t?'已连接':'连接')).join(''):'')+'<p>仅改变原型内的网络状态，不连接真实网络。</p>'
 case 'sleep':return sleepSettings()
 case 'fonts':return page('字体管理')+'<div style="padding:25px 14px;background:#eee;font-family:'+(inserted()&&fontlist[st.font]||'Pico')+',Pico;font-size:21px">风从海上吹来。<br>Letters from the sea</div>'+label('系统内置')+row('font:内置','Type','Pagefold Han',st.font==='内置'||!inserted()?'已选':'')+label('microSD')+(inserted()?Object.keys(fontlist).map((n,i)=>row('useFont:'+i,'Type',n,st.font===n?'已选':'')).join(''):'<p>请插入模拟卡</p>')+big('choose:font','导入本地 TTF 字体')+(st.font!=='内置'&&inserted()?big('removeFont','移除所选字体',false):'')
 case 'gallery':return page('画廊')+(images.wall&&inserted()?'<div style="height:292px">'+img(images.wall)+'</div>':'<div class="blank">尚无自选图片</div>')+big('choose:wall','导入待机图片')+big('go:sleep','选择待机样式',false)
 case 'manage':return page('管理应用')+apps.map((t,i)=>row('app:'+i,'LayoutGrid',t,sw(st.apps[i]),false)).join('')
 case 'timer':return page('番茄钟')+'<div class="center" style="margin:72px 0"><div id="clock" style="font-size:69px;font-weight:650">'+clockTime()+'</div><p>专注时长</p></div>'+seg('len',['5 分钟','15 分钟','25 分钟'],[5,15,25].indexOf(timerLen))+big('run',clockEnd?'暂停':'开始')+big('timerReset','重置',false)
 case 'alarm':return page('闹钟')+'<p>仅在此演示页面运行时提醒。</p><input id="alarm" type="time" value="'+(alarms||'08:00')+'">'+big('setAlarm','设置提醒')+(alarms?big('cancelAlarm','取消 '+alarms+' 的提醒',false):'')
 case 'game':return board()
 case 'box':return boxGame()
 case 'about':return page('关于本机')+'<div class="center" style="margin:35px 0">'+sumoriMark+'<p>Read Pico　 /　RDP-G01-W</p></div>'+row('egg','Info','系统版本',st.version)+row('go:card','CardSim','存储空间')+row('spec','LayoutGrid','设备参数','ESP32-S3')+row('credits','BookOpen','开放许可')+row('site','Globe','项目与社群','GitHub')+'<p>试试连续轻点版本号七次。</p>'
 case 'egg':return page('折一艘纸船')+'<div class="center" style="margin:52px 0">'+(fold+1)+' / 5<svg viewBox="0 0 200 200" width="100%" height="250"><circle cx="100" cy="100" r="92" fill="#eee"/><path d="'+['M40 38H160V162H40Z','M40 38L160 162H40Z','M20 124L100 45L180 124Z','M20 117H180L145 152H55Z M100 115V35L155 115Z','M10 117H190L145 152H55Z M105 105V25L165 105Z M95 105V49L43 105Z'][fold]+'"/></svg></div>'+tips(['ArrowLeft','ArrowDown','RotateCcw'])+big('fold',fold===4?'再折一次':'下一折')
 case 'update':return page('系统更新')+'<div class="center">'+icon('CloudDownload',56)+'<h2>'+(!st.wifi&&st.update!==2?'网络不可用':st.version==='1.1.0'?'已是最新版本':['发现新版本','下载中…','已下载，等待安装'][st.update])+'</h2><p>模拟版本 '+st.version+(st.version==='1.0.0'?' → 1.1.0':'')+'</p></div>'+label('自动检测')+seg('freq',['关闭','每天','每周','每月'],st.freq)+row('go:wifi','Wifi','当前网络',st.wifi?st.ssid||'书房':'未连接')+big('check',st.update===2?'保留数据并安装':'检查更新')+(st.update===2?big('dropUpdate','删除待装包',false):'')+'<p>演示不下载固件，不接触串口。</p>'
 default:return extraPage()
 }
}

function panel(){
 const modes=['主页','书架','设置','统计','应用','开机引导'],actions=['nav:0','nav:1','nav:4','nav:2','nav:3','guide']
 $('control').innerHTML=`<section class="panel"><div class="hline"><h3>我的资料</h3><small>${items.length} 本已导入</small></div>
 ${b('import',icon('BookOpen',17)+'导入书籍　TXT / EPUB','primary act')}
 <div class="pair">${b('choose:wall',icon('Image',16)+'屏保图片')+b('choose:font',icon('Type',16)+'阅读字体')}</div>
 <div class="hline" style="margin-top:12px"><small>没有测试文件？</small>${b('sample','载入示例 EPUB '+icon('ArrowRight',14),'link')}</div></section>
 <section class="panel"><div class="hline"><h3>场景切换</h3>${b('center',icon('ChevronDown',15)+'控制中心','link')}${b('restart','重启演示','link')}</div><div class="quick">${actions.map((a,i)=>b(a,modes[i],(screen===paths[+a.split(':')[1]]||a==='guide'&&screen==='guide')&&!sleepMode?'sel':'')).join('')}</div><div class="pair" style="margin-top:9px">${b('power',icon('Moon',15)+(sleepMode==='off'?'开机':sleepMode==='sleep'||sleepMode==='desk'?'唤醒':'待机'),'primary')+b('powerMenu',icon('Power',15)+'电源菜单')}</div></section>
 <section class="panel"><div class="hline"><h3>硬件模拟</h3>${b('reset','还原默认','link')}</div>
 <div class="hline"><label for="card">存储卡</label><select id="card">${cardNames.map((s,i)=>'<option '+(i===st.card?'selected':'')+' value="'+i+'">'+s+'</option>').join('')}</select></div>
 <div class="hline"><label for="battery">电量　<b id="level">${st.battery}%</b></label><input id="battery" type="range" min="0" max="100" value="${st.battery}"></div>
 <div class="hline">${['充电','Wi-Fi','蓝牙'].map((t,i)=>'<label><input type="checkbox" data-check="'+['charge','wifi','bt'][i]+'" '+(st[['charge','wifi','bt'][i]]?'checked':'')+'>'+t+'</label>').join('')}</div></section>`
}
function modal(t,body='',actions=big('dismiss','知道了')){popup='<div class="modal"><div class="box"><h3>'+esc(t)+'</h3>'+body+actions+'</div></div>';render()}
function message(t,msg){modal(t,'<p>'+esc(msg)+'</p>')}
function flash(){let el=document.createElement('div');el.className='flash';$('lcd').append(el);setTimeout(()=>el.remove(),135)}
function render(keep=false){
 const wide=screen==='reader'&&!!st.wide&&!sleepMode&&(!layer||layer==='shade')
 if(wide!==$('device').classList.contains('wide')){
  $('device').classList.toggle('wide',wide);dirty=true;size()
 }
 const y=keep?document.querySelector('.body')?.scrollTop||0:0
 if(sleepMode)layer=''
 $('screen').innerHTML=layer?(layer==='shade'?shade():powerPage()):((sleepMode?sleepPage(sleepMode):screen==='reader'?reader():'<div class="frame">'+status()+'<div class="body">'+view()+'</div>'+(paths.includes(screen)?nav(paths.indexOf(screen)):'')+'</div>')+popup)
 ime.attach()
 if(y&&document.querySelector('.body'))document.querySelector('.body').scrollTop=y
 if(layer||screen!=='reader'||sheet||popup||sleepMode)readAt=0;else if(!readAt)readAt=Date.now()
 panel();showDemoCode();save()
}
function go(n){layer='';popup='';if(n!==screen)stack.push(screen);screen=n;render()}
function navigate(n){layer='';stack=[];screen=paths[n]||'home';popup='';sheet='';sleepMode='';query='';searchMode=false;render()}
function back(){if(ime.active())return ime.close();if(layer)return hideLayer();if(popup)popup=''
 else if(['pin','confirm','locked'].includes(sleepMode))return act('pinExit')
 else if(sleepMode)return power()
 else if(sheet&&screen==='reader')sheet=''
 else if(screen==='guide')return act('guideBack')
 else if(searchMode&&screen==='shelf'){searchMode=false;query=''}
 else screen=stack.pop()||'home'
 render()}
function power(){
 if(screen==='guide'&&stage===6)sideUsed=true
 layer='';idleAt=Date.now(); popup='';secret='';$('toast').textContent=''
 if(sleepMode==='off'){screen=st.setupDone?'home':'guide';stack=[];if(!st.setupDone)stage=st.setupAt;connectionChanged('network')}
 sleepMode=sleepMode&&sleepMode!=='locked'?(st.pin?'locked':''):'sleep'
 render();if(!sleepMode)fetchWeather()
}
function openBook(id){st.book=id;sheet='';dirty=true;popup='';if(screen!=='reader')stack.push(screen);screen='reader';render();document.fonts.ready.then(()=>{if(screen==='reader'&&!sleepMode){dirty=true;render()}})}
function openInput(t){if(st.card!==0)return message('无法写入',st.card===4?'模拟卡只读。':'请先在硬件模拟中切换到已挂载。')
 kind=t;let f=$('files');f.multiple=t==='books';f.accept=t==='books'?'.txt,.epub':t==='font'?'.ttf':'image/jpeg,image/png,image/webp';f.value='';f.click()}
async function addFont(obj){
 let family='Local'+(++demoFont)
 const font=new FontFace(family,obj.bytes)
 await font.load();document.fonts.add(font);fontlist[obj.name]=family
}
async function ingest(files,t){
 if(!files.length)return
 if(st.card!==0)return toast('请先挂载可写的模拟卡')
 if(disabled)return toast('请等待当前操作完成')
 disabled=true
 let successes=[],errors=[],id,cardAt=cardEpoch
 try{
 for(const f of files)try{
  if(st.card||cardEpoch!==cardAt)throw Error('卡已更换')
  if(t==='books'){
   toast('正在读取 '+f.name);const x=await parseBook(f)
   if(st.card||cardEpoch!==cardAt)throw Error('导入中断')
   id=x.id
   if(items.some(v=>v.id===id)){successes.push('已存在：'+x.title);continue}
   await storage('put','book:'+id,{type:'book',x});items.unshift(x)
   successes.push(x.title+' · '+x.parts.length+' 章 · '+(x.cover?'已提取封面':'无封面')+(x.miss?' · 跳过 '+x.miss+' 节':''))
  }else if(t==='font'){
   if(!/\.ttf$/i.test(f.name)||f.size>32*MB)throw Error('请选择不超过 32 MiB 的 TTF')
   const name=f.name, obj={type:'font',name,bytes:await f.arrayBuffer()}
   if(fontlist[name])throw Error('同名字体已存在')
   await addFont(obj)
   if(st.card||cardEpoch!==cardAt){delete fontlist[name];throw Error('卡已更换')}
   await storage('put','font:'+name,obj);st.font=name;dirty=true
  }else{
   if(f.size>12*MB)throw Error('图片大小限制 12 MiB')
   let name=t==='cover'?'cover'+selected:t,data=await picture(f,...(t==='avatar'?[256,256,true]:t==='cover'?[500,720]:[684,1216,true]))
   if(st.card||cardEpoch!==cardAt)throw Error('卡已更换')
   await storage('put','image:'+name,{type:'image',name,data});images[name]=data
   if(t==='wall')st.stand=4
  }
 }catch(e){errors.push(f.name+' · '+e.message)}
 $('toast').textContent=''
 if(t==='books'&&successes.length){st.filter=0;st.grid=false;st.sort=3;st.book=id;navigate(1);modal('书籍导入结果',[...successes,...errors].map(x=>'<p>'+esc(x)+'</p>').join(''),big('read:'+id,'立即阅读')+big('dismiss','查看书架',false))}
 else if(errors.length)message('导入未完成',errors.join('；'))
 else {render();toast(t==='font'?'已启用字体':'已保存图片');if(t==='wall')act('power')}
 }finally{disabled=false}
}
let cardEpoch=0
function cardChange(n){
 cardEpoch++;st.card=n;dirty=true;sheet='';popup='';layer=''
 if(!sleepMode&&screen!=='guide'&&!stack.includes('guide')){stack=['settings'];screen='card'}
 render()
}
function key(i){
 if(ime.active())return ime.close()
 if(layer)return hideLayer()
 if(popup)return i===2?back():null
 if(sleepMode){if(i===2&&['locked','pin','confirm'].includes(sleepMode))back();return}
 if(screen==='reader'&&!sheet)return i===1?flash():turn((i===0?-1:1)*(st.reverse?-1:1))
 if(screen==='egg')return i===1?act('fold'):i===2?(fold=0,render()):back()
 if(screen==='guide'&&stage===6){training|=1<<i;render();return toast(['上翻一屏 · 到顶返回','回到主页','返回上一层'][i])}
 if(screen==='guide')return act(i===1?'guideNext':'guideBack')
 if(i===1)return navigate(0)
 if(i===2)return back()
 let el=document.querySelector('.body');if(el&&el.scrollTop>0)el.scrollBy({top:-410});else back()
}
function update(downloadOnly){
 if(st.update!==2&&!st.wifi)return toast('请开启模拟 Wi-Fi')
 if(st.battery<30)return toast('请先充电至 30% 以上')
 return bootRun(true,downloadOnly)
}
function act(a){
 if(!document.getElementById("virtualBoot").hidden)return
 let [cmd,x,y]=a.split(':'),n=Number(x)
 if(cmd==='help'){ $('content').innerHTML='<h2>试用 Sumori OS</h2><p>下拉屏幕顶部打开控制中心，向上滑动收起。点击侧键待机或唤醒，长按 1.5 秒打开电源菜单。底部三键在阅读时对应上页、清屏、下页，其他页面可用中键回家、右键返回。长列表用滚轮或手指滑动。</p><p>导入 TXT 或无加密的 EPUB。正文两侧翻页，中间打开排版，右上角添加书签。可用键盘 ← →、Esc、空格。图片与字体从本地文件选择。</p><p>偏好、导入资料和演示密码仅存当前浏览器。请勿输入真实密码。还原默认不会删除导入书籍。仅演示手机端传输入口、蓝牙、系统更新与格式化流程，不操作真实硬件。</p>';$('dialog').showModal();return }
 if(cmd==='close')return $('dialog').close()
 if(['bigger','smaller','fit'].includes(cmd)){zoomFit=cmd==='fit';zoom=zoomFit?1:Math.max(.65,Math.min(1.6,zoom+(cmd==='bigger'?.1:-.1)));size();return}
 idleAt=Date.now()
 if(layer&&['import','choose','sample'].includes(cmd))hideLayer()
 if(layer&&!['power','key','powerMenu','collapse','askPower','confirmPower','refresh','toggle','flash','center'].includes(cmd))layer=''
 if(cmd==='power')return power()
 if(cmd==='powerMenu')return systemAction(cmd,x,n)
 if(cmd==='restart'){save();return location.reload()}
 if(cmd==='reset')return modal('还原演示偏好？','<p>将清除本浏览器的模拟密码、书签、阅读位置和系统偏好。导入的书籍、字体和图片仍保留。</p>',big('dismiss','取消')+big('resetOK','确认还原',false))
 if(cmd==='resetOK'){window.removeEventListener('pagehide',save);localStorage.removeItem(mem);return location.reload()}
 if(cmd==='dismiss'){popup='';return render(true)}
 if(cmd==='key')return key(n)
 if(cmd==='pinExit'){if(sleepMode==='locked')return act('reset');secret='';sleepMode='';return render()}
 if(cmd==='digits'){secret='';st.digits=n?6:4;return render()}
 if(cmd==='digit'){
  if(Date.now()<cooldown)return toast('请稍后再试')
  if(x==='del')secret=secret.slice(0,-1);else secret+=x
  if(secret.length===(sleepMode==='locked'?st.pin.length:sleepMode==='locked'?st.pin.length:st.digits||4)){
   if(sleepMode==='pin'){tempPIN=secret;sleepMode='confirm'}
   else if(sleepMode==='confirm'){if(tempPIN===secret){st.pin=secret;sleepMode='';toast('演示密码已保存')}else{sleepMode='pin';toast('两次输入不一致')}}
   else if(secret===st.pin){sleepMode='';bad=0}else{if(++bad>=5){cooldown=Date.now()+15000;bad=0}toast('演示密码错误')}
   secret=''
  }return render()
 }
 if(sleepMode)return toast('请先按侧键唤醒或解锁')
 if(disabled)return toast('正在处理文件')
 if(systemAction(cmd,x,n))return
 if(['filter','spacing','indent','margin','refresh','clock','date','freq','bat'].includes(cmd)){st[cmd]=n;dirty=true;return render(true)}
 if(cmd==='toggle'){if(x==='capital')dirty=true;st[x]=!st[x];if(x==='wide'){dirty=true;sheet=''}connectionChanged(x);return render(true)}
 if(cmd==='nav')return navigate(n)
 if(cmd==='go')return go(x)
 if(cmd==='back')return back()
 if(cmd==='read')return openBook(x)
 if(cmd==='detail'){selected=x;return go('detail')}
 if(cmd==='import')return openInput('books')
 if(cmd==='choose')return openInput(x)
 if(cmd==='sample')return ingest([new File([Uint8Array.from(atob(sampleEPUB),c=>c.charCodeAt(0))],'来自山间的信.epub')],'books')
 if(cmd==='sort')st.sort=(st.sort+1)%4
 if(cmd==='find'){searchMode=!searchMode;query='';render();if(searchMode)ime.open('search');return}
 if(cmd==='fav'){st.fav=st.fav.includes(selected)?st.fav.filter(x=>x!==selected):[...st.fav,selected];toast(st.fav.includes(selected)?'已收藏':'已取消收藏')}
 if(cmd==='clearpos'){delete st.pos[selected];st.pos[selected]={ch:0,at:0,progress:0};toast('进度已重置')}
 if(cmd==='remove')return modal('移除这本书？','<p>将清除演示书库中的此书与书签，原始文件不受影响。</p>',big('dismiss','取消')+big('deleteBook','确认移除',false))
 if(cmd==='deleteBook')return removeBook()
 if(cmd==='fontStep'){if(n===1)return toast('当前字号 '+st.fontsize);st.fontsize=Math.max(24,Math.min(60,st.fontsize+(n-1)*2));dirty=true}
 if(cmd==='fontsizePreset'){st.fontsize=[29,33,39][n];dirty=true}
 if(cmd==='tab')tab=n
 if(cmd==='sheetClose')sheet=''
 if(cmd==='ch')return setPos(n)
 if(cmd==='mark'){
  let z=current(),m=st.marks[z.id]??=[],p=pos(z),pg=pages[pageno],idx=m.findIndex(v=>v.ch===p.ch&&v.at>=pg.at&&v.at<pg.next)
  if(idx<0)m.push({ch:p.ch,at:pg.at,quote:pg.text.trim().slice(0,22)});else m.splice(idx,1)
  toast(idx<0?'已添加书签':'已移除书签')
 }
 if(cmd==='locate'){const m=st.marks[x][+y];if(screen!=='reader')stack.push(screen);st.book=x;screen='reader';return setPos(m.ch,m.at)}
 if(cmd==='flash')return flash()
 if(cmd==='rate'){rate=n;day=-1}
 if(cmd==='day')day=n
 if(cmd==='goal'){goal=[15,30,60][n];st.goal=goal}
 if(cmd==='report')return report()
 if(cmd==='rename'){let name=$('nick').value.trim();if(!name)return toast('请输入昵称');st.name=name;toast('已保存')}
 if(cmd==='clearAvatar'){delete images.avatar;storage('delete','image:avatar').catch(()=>toast('未能移除本地数据'))}
 if(cmd==='standA'||cmd==='standB'){st.stand=n+(cmd==='standB'?3:0);if(st.stand===4&&!images.wall)return openInput('wall')}
 if(cmd==='font')st.font='内置'
 if(cmd==='useFont')st.font=Object.keys(fontlist)[n]
 if(cmd==='removeFont')return modal('移除所选字体？','<p>将切换回系统内置字体。</p>',big('dismiss','取消')+big('delFont','移除',false))
 if(cmd==='delFont'){storage('delete','font:'+st.font).catch(()=>toast('保存失败'));delete fontlist[st.font];st.font='内置';popup=''}
 if(cmd==='pin'){secret='';sleepMode='pin'}
 if(cmd==='noPin'){st.pin='';toast('已取消演示密码')}



 if(cmd==='scan')return toast('已扫描到附近的模拟设备')
 if(cmd==='join'){st.ssid=x;connectionChanged('network');toast('已模拟连接 '+x)}
 if(cmd==='pair')return modal('配对 '+esc(x)+'？','<p>模拟翻页器配对，当前绑定将被替换。</p>',big('bind:'+x,'配对')+big('dismiss','取消',false))
 if(cmd==='bind'){st.paired=x;st.linked=true;return go('paired')}
 if(cmd==='forget')return modal('忽略此设备？','',big('dismiss','取消')+big('unbind','忽略',false))
 if(cmd==='unbind'){st.paired='';st.linked=false;popup='';return back()}
 if(cmd==='format')return modal('确认清空模拟卡？','<p>microSD　/　29.7 GiB　/　…A31F</p><p>仅模拟格式化为 FAT32。实机上会清空全卡，本演示不会删除任何文件。</p>',big('dismiss','取消')+big('hold','长按 3 秒，模拟格式化',false))
 if(cmd==='hold')return toast('请持续按住 3 秒')
 if(cmd==='eject')return cardChange(1)
 if(cmd==='cardInfo')return message('存储卡','模拟卡 A31F · exFAT · 29.7 GiB')
 if(cmd==='probe')return toast(cardNames[st.card])
 if(cmd==='check'){
  if(st.update===2)return update(false)
  if(!st.wifi)return toast('请先开启模拟 Wi-Fi')
  if(st.update===1||st.version==='1.1.0')return toast(st.update?'下载中':'已是最新')
  return modal('模拟更新 1.1.0','<p>3.8 MiB · 保留书籍、设置和进度</p><p>新增小票待机，改善标点换行，修复书签偏移。</p>',big('install','下载并更新')+big('later','仅下载，稍后安装',false)+big('remind','稍后提醒',false))
 }
 if(cmd==='install'||cmd==='later')return update(cmd==='later')
 if(cmd==='remind'){st.nextCheck=Date.now()+86400000;popup='';toast('已延后一天')}
 if(cmd==='dropUpdate')st.update=0

 if(cmd==='egg'){seen=Date.now()-clickAt<1100?seen+1:1;clickAt=Date.now();if(seen===7){seen=0;fold=0;return go('egg')}return toast('再点击 '+(7-seen)+' 次')}
 if(cmd==='fold')fold=(fold+1)%5
 if(cmd==='spec')return message('设备参数','RDP-G01-W　ESP32-S3　8 MB PSRAM　16 MB Flash　4.7 英寸　684 × 1216　16 灰阶　2050 mAh')
 if(cmd==='credits')return message('开放许可','Pagefold Han 源自寒蝉端黑体 · SIL OFL 1.1　Unihan 17.0 · Unicode License v3　Lucide 图标 · ISC / MIT。许可见工作区资料。')
 if(cmd==='site')return modal('Sumori OS','<p>项目仓库</p><a class="projectLink" target="_blank" rel="noopener noreferrer" href="https://github.com/nanbeiluduo/Sumori-OS">github.com/nanbeiluduo/Sumori-OS</a><p>官网与作者社群暂未开放。</p>')
 if(cmd==='deskclock')sleepMode='desk'
 if(cmd==='app')st.apps[n]=!st.apps[n]
 if(cmd==='len'||cmd==='timerReset'){if(cmd==='len')timerLen=[5,15,25][n];clockEnd=0;seconds=timerLen*60}
 if(cmd==='run'){if(clockEnd){seconds=Math.ceil((clockEnd-Date.now())/1000);clockEnd=0}else clockEnd=Date.now()+(seconds||timerLen*60)*1000}
 if(cmd==='setAlarm'){alarms=$('alarm').value;toast(alarms?'提醒已设置':'请选择时间')}
 if(cmd==='cancelAlarm'){alarms='';toast('已取消')}
 if(cmd==='newGame'){steps=[];goban=[];round=0}
 if(cmd==='undo'){if(!steps.length)return toast('还没有落子');delete goban[steps.pop()];round=0}
 if(cmd==='stone'){
  if(round||goban[n])return toast(round?'本局已结束':'这里已有棋子')
  let color=steps.length%2+1;goban[n]=color;steps.push(n)
  for(let [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]){let count=1;for(let dir of [-1,1])for(let i=1;i<=4;i++){let x=n%11+i*dx*dir,y=Math.floor(n/11)+i*dy*dir;if(x<0||x>10||goban[y*11+x]!==color)break;count++}if(count>=5){round=color;toast(color===1?'黑方胜出':'白方胜出')}}
 }
 if(cmd==='newBox'){man=30;crate=24}
 if(cmd==='move'&&crate!==11){let dest=man+n;if(wall(dest))return toast('不能穿过墙壁');if(dest===crate){if(wall(crate+n))return toast('无法推动');crate+=n}man=dest;if(crate===11)toast('成功！')}
 render(true)
}

async function removeBook(){
 if(st.card!==0)return toast('模拟卡不可写')
 try{
 if(selected.startsWith('s')){if(selected==='s0')return message('保留样章','内置样章供无卡体验，不能删除。');st.hidden.push(selected)}
 else{await storage('delete','book:'+selected);items=items.filter(x=>x.id!==selected)}
 await storage('delete','image:cover'+selected);delete images['cover'+selected];delete st.marks[selected];delete st.pos[selected]
 st.fav=st.fav.filter(i=>i!==selected);st.book=current().id;navigate(1);toast('已移除')
 }catch{toast('移除失败')}
}
let formatTimer,formatStart,gesture
function cancelHold(){clearTimeout(formatTimer);formatTimer=null}
document.addEventListener('pointerdown',e=>{
 const a=e.target.closest('[data-a]')?.dataset.a
 if(a==='hold'){let card=cardEpoch;cancelHold();formatTimer=setTimeout(()=>{
 if(card!==cardEpoch||!popup||!$('screen').querySelector('[data-a="hold"]')||sleepMode)return
 if(st.battery<30||disabled)return toast('电量过低或设备忙')
 cardChange(0);toast('模拟格式化完成，未改动真实文件')},3000)}
 if(e.target.closest('.paper'))gesture=e.clientX
})
document.addEventListener('pointermove',e=>{if(formatTimer&&!document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-a="hold"]'))cancelHold()})
for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,cancelHold)
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-a]')
 if(el){act(el.dataset.a);return}
 const paper=e.target.closest('.paper')
 if(paper){let rect=paper.getBoundingClientRect(),x=(e.clientX-rect.left)/rect.width
 if(gesture!=null&&Math.abs(gesture-e.clientX)>32)x=gesture>e.clientX?1:0;gesture=null
 if(sheet||x>.30&&x<.70){sheet=sheet?'':'open';tab=1;render()}else turn((x>.7?1:-1)*(st.reverse?-1:1))}
})
$('power').onpointerdown=e=>{e.preventDefault();$('power').setPointerCapture(e.pointerId);held=false;clearTimeout(timerPress);timerPress=setTimeout(()=>{held=true;act('powerMenu')},1500)}
$('power').onpointercancel=()=>clearTimeout(timerPress)
$('power').onpointerup=()=>{clearTimeout(timerPress);if(!held)power()}
$('power').onclick=e=>{if(!e.detail)power()}
$('files').onchange=e=>ingest([...e.target.files],kind)
document.addEventListener('input',e=>{
 if(e.target.id==='search'){query=e.target.value;let k=e.target.selectionStart;render();$('search').focus();$('search').setSelectionRange(k,k)}
 if(e.target.id==='lookup')document.querySelectorAll('#screen .row').forEach(el=>el.style.display=ime.matches(el.textContent,e.target.value)?'':'none')
 if(e.target.id==='battery'){st.battery=+e.target.value;$('level').textContent=st.battery+'%';if(document.querySelector('.bar'))document.querySelector('.bar').outerHTML=status();save()}
})
document.addEventListener('change',e=>{let k=e.target.dataset.check
 if(k){st[k]=e.target.checked;connectionChanged(k);render(true)}
 if(e.target.id==='card')cardChange(+e.target.value)
})
document.addEventListener('keydown',e=>{
 if($('dialog').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return
 if(layer){if(e.key==='Escape')hideLayer();return}
 if(e.key==='Escape')back()
 else if(sleepMode&&/^\d$/.test(e.key)&&['locked','pin','confirm'].includes(sleepMode))act('digit:'+e.key)
 else if(e.key===' '){e.preventDefault();if(!e.repeat)power()}
 else if(screen==='box'&&!sleepMode&&e.key.startsWith('Arrow'))act('move:'+({ArrowRight:1,ArrowLeft:-1,ArrowUp:-7,ArrowDown:7}[e.key]))
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')key(e.key==='ArrowLeft'?0:2)
})
document.addEventListener('dragover',e=>e.preventDefault())
document.addEventListener('drop',e=>{e.preventDefault();if(!layer&&!sleepMode&&e.dataTransfer.files.length){let f=[...e.dataTransfer.files];ingest(f,/\.ttf$/i.test(f[0].name)?'font':f[0].type.startsWith('image')?'wall':'books')}})
function size(){
 const wide=$('device').classList.contains('wide'),w=wide?676:384,h=wide?384:681.57
 const avail=innerWidth<=810?innerWidth-42:innerWidth-410-Math.min(160,Math.max(66,innerWidth*.09))
 let k=zoomFit?Math.min(1.26,avail/w,Math.max(.74,(innerHeight-171)/h)):zoom
 zoom=k;$('device').style.transform='scale('+k+')';$('fit').style.width=w*k+'px';$('fit').style.height=h*k+'px';$('size').textContent=zoomFit?'适合窗口':Math.round(zoom*100)+'%'
}
window.onresize=size
let last=0
setInterval(()=>{
 onTick()
 if(readAt&&Date.now()-readAt<300000&&!document.hidden){let key=deviceDate().toDateString();st.history[key]=(st.history[key]||0)+1;if(st.history[key]%10===0)save()}
 if(clockEnd&&clockEnd<=Date.now()){seconds=0;clockEnd=0;alertUser('专注时间结束');render(true)}
 if($('clock'))$('clock').textContent=clockTime()
 let now=deviceDate()
 if(last!==now.getMinutes()){
 last=now.getMinutes()
 if(document.querySelector('.bar'))document.querySelector('.bar').outerHTML=status()
 if(['sleep','desk'].includes(sleepMode))render()
 if(alarms===now.toTimeString().slice(0,5)){alarms='';alertUser('闹钟时间到了')}
 }
},1000)
window.addEventListener('pagehide',save)
async function init(){
 st.apps[8]??=true;size();goal=st.goal||30;if(st.update===1)st.update=0
 try{db=await database();const data=await storage('getAll')
 for(let o of data){if(o.type==='book')items.push(o.x);if(o.type==='image')images[o.name]=o.data;if(o.type==='font')try{await addFont(o)}catch{}}
 }catch{toast('无法访问本地存储，请在普通浏览窗口打开')}
 sleepMode=st.pin?'locked':'';installCenter();startSystem()
}


