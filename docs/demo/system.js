'use strict'
// The module is loaded before app.js. State is hydrated by init(), never at script load.
const deviceDefaults={
 setupDone:false,setupAt:0,autoTime:true,ntp:'pool.ntp.org',utc:new Date().getTimezoneOffset()*-1,offset:0,
 weatherMode:0,city:0,byWifi:false,cityMap:{},weatherAuto:true,weatherHours:1,
 source:0,aiMode:0,aiRows:[],offStyle:0,quiet:false,idle:0,
}
const cities=[['北京',39.90,116.41],['上海',31.23,121.47],['广州',23.13,113.26],['深圳',22.54,114.06],['杭州',30.27,120.15],['成都',30.57,104.07],['武汉',30.59,114.31],['南京',32.06,118.80],['西安',34.34,108.94],['重庆',29.56,106.55],['台北',25.04,121.56],['香港',22.32,114.17]]
const sources=['百度热搜','IT 之家','少数派','果核剥壳']
const networkName=()=>st.ssid||'书房'
const cityId=()=>st.byWifi?(st.cityMap[networkName()]??st.city):st.city
const pad=x=>String(x).padStart(2,'0')
function deviceDate(at=Date.now()){
 const u=new Date(at+st.offset+60000*st.utc)
 return new Date(u.getUTCFullYear(),u.getUTCMonth(),u.getUTCDate(),u.getUTCHours(),u.getUTCMinutes(),u.getUTCSeconds())
}
const dateISO=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
const hhmm=d=>pad(d.getHours())+':'+pad(d.getMinutes())
const when=at=>at?dateISO(deviceDate(at)).slice(5)+' '+hhmm(deviceDate(at)):'尚未同步'
const zone=z=>'UTC'+(z<0?'−':'+')+pad(Math.floor(Math.abs(z)/60))+':'+pad(Math.abs(z)%60)
const field=(id,v,type='text',attr='')=>'<input aria-label="'+esc(id)+'" id="'+id+'" type="'+type+'" value="'+esc(v)+'" '+attr+'>'
const selectBox=(id,opts,v)=>'<select id="'+id+'" aria-label="'+id+'">'+opts.map(([k,s])=>'<option value="'+esc(k)+'" '+(k===v?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select>'
const subTitle=(t,action='')=>title(t,action,true)
const hint=s=>'<p>'+esc(s)+'</p>'
let formBackup=[],layer='',panelY=0,training=0,practiced=false,sideUsed=false,weatherPending=false,weatherError='',requestGen=0,idleAt=Date.now(),draftName='',refreshAt=0
const wifiLabel=()=>st.wifi?networkName():'已关闭'
function clockSettings(){
 const now=deviceDate()
 return '<section class="compactClock">'+subTitle('时间与日期')+'<div class="timeFace"><b id="liveTime">'+stamp().time+'</b>'+dateISO(now)+'　'+zone(st.utc)+'</div>'+
 toggle('autoTime','RefreshCw','联网自动校时',st.autoTime)+row('go:server','Globe','默认时间服务器',esc(st.ntp))+
 (st.autoTime?big('syncNow','立即同步',false)+hint((st.wifi?'':'等待 Wi-Fi · ')+'上次同步　'+when(st.synced)+'。演示使用电脑时钟，服务器地址供固件使用。'):
 label('手动设定')+'<div class="inputs">'+field('manualDate',dateISO(now),'date','min="2000-01-01" max="2099-12-31"')+field('manualTime',hhmm(now),'time')+'</div>'+big('setClock','保存日期和时间'))+
 label('时区偏移')+selectBox('utc',Array.from({length:105},(_,i)=>[i*15-720,zone(i*15-720)]),st.utc)+
 label('时间显示')+seg('clock',['24 小时','12 小时'],st.clock)+seg('date',['月日周','月日','年月日'],st.date)+'</section>'
}
function serverPage(){
 return subTitle('时间服务器')+hint('保存 NTP 主机名或 IPv4 地址。浏览器演示不会向该地址发包。')+
 field('serverName',st.ntp,'text','maxlength="253" spellcheck="false"')+big('saveServer','设为默认')+label('常用服务器')+
 ['pool.ntp.org','time.cloudflare.com','ntp.aliyun.com'].map(t=>row('preset:'+t,'Clock',t,t===st.ntp?'默认':'选用')).join('')
}
function syncTime(){if(!st.wifi)return false
 st.offset=0;st.synced=Date.now();save();return true
}
const skyText=v=>v===0?'晴':v<=3?'多云':v<=48?'有雾':v<=67?'有雨':v<=77?'有雪':v<=82?'阵雨':v<=86?'阵雪':'雷雨'
function weatherInfo(){
 const id=cityId(),c=cities[id][0],mock=st.weatherMode===0,v=st.forecast
 if(st.weatherMode===2)return ['Cloud','天气已关闭','点击设置天气']
 if(mock)return [['Sun','CloudSun','CloudRain'][id%3],c+'　'+(16+id%9)+'°  '+['晴','多云','小雨'][id%3],'示例天气'+(st.wifi?'':' · 离线')]
 const info=weatherPending?'正在更新':weatherError||(!st.wifi?'离线':'')
 if(!v||v.city!==id)return ['Cloud',c+'　暂无数据',info||'请点击更新']
 const stale=Date.now()-v.at>3600000*[1,3,6][st.weatherHours]
 return [v.code===0?'Sun':v.code<4?'CloudSun':'Cloud',c+'　'+v.t+'°  '+skyText(v.code),(info|| (stale?'已过期':'Open-Meteo'))+' · '+when(v.at)]
}
function weatherRow(){
 let [i,t,s]=weatherInfo()
 return b('go:weather',icon(i,31)+'<span><strong>'+esc(t)+'</strong><small>'+esc(s)+'</small></span>'+icon('ChevronRight',16),'weatherCard')
}
function weatherPage(){
 let [i,t,s]=weatherInfo()
 return '<section class="compactSky">'+subTitle('天气服务',ib('go:wifi',st.wifi?'Wifi':'WifiOff','无线网络'))+'<div class="sky">'+icon(i,32)+'<div><h3>'+esc(t)+'</h3><small>'+esc(s)+'</small></div></div>'+
 label('数据来源')+seg('weatherMode',['本地示例','Open-Meteo','关闭'],st.weatherMode)+(st.weatherMode===2?'':(
 (st.weatherMode===1?'<p>天气数据由 <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> 提供。仅限非商业试用。</p>':hint('示例天气用于离线预览，不会访问网络。'))+
 label('默认城市')+selectBox('city',cities.map(([c],i)=>[i,c]),st.city)+
 toggle('byWifi','MapPin','按 Wi-Fi 切换城市',st.byWifi)+(st.byWifi?(st.wifi?label(networkName()+' · 绑定城市')+selectBox('mappedCity',[[-1,'跟随默认城市'],...cities.map(([c],i)=>[i,c])],st.cityMap[networkName()]??-1):hint('连接模拟 Wi-Fi 后可绑定城市。')):'')+
 toggle('weatherAuto','RefreshCw','连上 Wi-Fi 自动更新',st.weatherAuto)+
 (st.weatherAuto?seg('weatherHours',['每小时','每 3 小时','每 6 小时'],st.weatherHours):'')+big('weatherRefresh',weatherPending?'正在更新…':'立即更新',false)))+'</section>'
}
async function fetchWeather(force=false){
 if(st.weatherMode!==1||!st.wifi||weatherPending||sleepMode==='off'||(!force&&(!st.weatherAuto||sleepMode)))return
 const id=cityId(),v=st.forecast,now=Date.now()
 if(!force&&(now<refreshAt||v&&v.city===id&&now-v.at<3600000*[1,3,6][st.weatherHours]))return
 const token=++requestGen
 weatherPending=true;weatherError='';refreshAt=now+300000
 const [,lat,lon]=cities[id]
 try{
  const response=await fetch('https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=temperature_2m,weather_code',{signal:AbortSignal.timeout(9000),credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
  if(!response.ok)throw Error()
  const data=(await response.json()).current
  if(!Number.isFinite(data?.temperature_2m)||!Number.isInteger(data.weather_code))throw Error()
  if(token===requestGen)st.forecast={city:id,at:Date.now(),code:data.weather_code,t:Math.round(data.temperature_2m)}
 }catch{if(token===requestGen)weatherError='更新失败'}
 finally{
  if(token===requestGen){weatherPending=false;save()
   if(!sleepMode&&!popup&&(screen==='weather'||layer==='shade'))render(true)
  }
 }
}
function connectionChanged(key){
 if(key==='bt')st.linked=!!(st.bt&&st.paired&&st.auto)
 if(!['autoTime','wifi','city','mappedCity','byWifi','weatherMode','weatherAuto','weatherHours','network','utc'].includes(key))return
 if(st.wifi&&st.autoTime&&['wifi','network','autoTime'].includes(key))syncTime()
 ++requestGen;refreshAt=0;weatherPending=false;weatherError=''
 fetchWeather()
}
function shade(){
 const d=stamp(),wifi=st.wifi,bt=st.bt
 const radio=(k,on,i,name,s,route)=>'<div class="radioTile '+(on?'on':'')+'">'+b('toggle:'+k,icon(i,20)+'<span><b>'+name+'</b><small>'+esc(s)+'</small></span>','','切换'+name)+ib('go:'+route,'ChevronRight',name+'设置',16)+'</div>'
 const shortcut=(a,i,t,on=false)=>b(a,icon(i,21)+t,'short '+(on?'solid':''))
 return '<div class="shade"><div class="flex pullTop"><span>控制中心</span><div class="flex">'+battery(1)+ib('go:settings','Settings','系统设置')+ib('collapse','ChevronUp','收起')+'</div></div>'+
 '<div class="shadeLeft">'+b('go:timeSettings','<strong>'+d.time+'</strong><span>'+d.date+'</span>','quickTime')+weatherRow()+'</div>'+
 '<div class="shadeRight"><div class="radios">'+radio('wifi',wifi,wifi?'Wifi':'WifiOff','Wi-Fi',wifiLabel(),'wifi')+radio('bt',bt,bt?'Bluetooth':'BluetoothOff','蓝牙',bt?st.linked?'已连接':'已开启':'已关闭','bt')+'</div>'+
 '<div class="shorts">'+shortcut('flash','RefreshCw','全刷')+shortcut('toggle:quiet',st.quiet?'VolumeX':'Volume2','静音',st.quiet)+shortcut('power','Moon','待机')+shortcut('powerMenu','Power','电源')+'</div>'+
 label('屏幕刷新')+seg('refresh',['清晰','均衡','极速'],st.refresh)+
 row('go:display','Sun','显示与状态栏')+row('go:feeds','Newspaper','待机内容',standNames[st.stand])+'</div>'+
 b('collapse','<i></i>','grip','向上收起')+'</div>'
}
function powerPage(){
 const choice=layer.slice(6),confirm=choice==='off'||choice==='restart'
 return '<div class="powerView"><div class="muted">Sumori OS　 /　 '+stamp().time+'</div><div class="powerBadge">'+icon(confirm?'CircleHelp':'Power',38)+'</div><h2>'+(confirm?(choice==='off'?'确认关机？':'重新启动？'):'电源菜单')+'</h2>'+
 (confirm?hint('阅读位置和已保存的设置将会保留。')+big('confirmPower:'+choice,choice==='off'?'确认关机':'确认重启')+big('powerMenu','返回',false):
 '<div class="powerActions">'+[['power','Moon','待机'],['askPower:restart','RotateCcw','重启'],['askPower:off','Power','关机']].map(([a,i,t])=>b(a,icon(i,26)+t)).join('')+'</div>'+big('collapse','取消',false))+edge('Power')+'</div>'
}
function showLayer(next){
 if(sleepMode||popup||disabled)return toast('请先完成当前操作')
 if(!layer)formBackup=[...document.querySelectorAll('#screen input, #screen textarea, #screen select[id^="unit"]')].map(el=>[el.id,el.value])
 if(!layer)panelY=document.querySelector('.body')?.scrollTop||0
 layer=next;readAt=0
 if(next==='shade'&&screen==='guide'&&stage===7)practiced=true
 if(next==='power'&&screen==='guide'&&stage===6)sideUsed=true
 render(true)
}
function hideLayer(){
 layer='';render();const el=document.querySelector('.body');if(el)el.scrollTop=panelY
 for(const [id,v] of formBackup)if($(id))$(id).value=v
 formBackup=[]
}
function guide(){
 const headings=['欢迎使用 Sumori OS','准备存储卡','怎么称呼你？','试读这一页','待机与隐私','网络与时间','认识机身按键','下拉控制中心','一切就绪']
 const lesson=['上翻一屏，到顶后返回','回到主页','返回上一层']
 const body=[
 img(art+'coast.png','welcomeArt')+hint('为你的小纸 Pico 做些简单设置。没有网络或存储卡也可以继续。')+toggle('reverse','ArrowUpDown','交换左右翻页区',st.reverse),
  '<div class="center">'+icon('CardSim',62)+'<h3>'+cardNames[st.card]+'</h3><p>'+(inserted()?'可用容量约 29.7 GiB':'可以先体验样章')+'</p></div>'+big('go:card','查看存储详情',false),
 b('choose:avatar',img(face(),'face')+icon('Pencil',16),'pickFace','更换头像')+label('机主姓名')+field('owner',draftName,'text','maxlength="18" placeholder="输入姓名或使用默认称呼"')+row('choose:avatar','Image','选择头像',st.card===0?'从本机导入':'需可写卡')+hint('头像保存在模拟卡上，未插卡时使用默认头像。'),
  '<p style="font-size:'+st.fontsize/2+'px">那年冬天，最后一班渡船靠岸的时候，天还没有全黑。</p>'+seg('fontsizePreset',['小','标准','大'],st.fontsize<33?0:st.fontsize>33?2:1)+label('刷新模式')+seg('refresh',['清晰','均衡','极速'],st.refresh),
  row('go:sleep','Moon','待机画面',standNames[st.stand])+row('pin','Lock','设置演示密码',st.pin?'已开启':'可跳过'),
 toggle('wifi','Wifi','模拟 Wi-Fi',st.wifi)+row('go:wifi','Wifi','选择网络',wifiLabel())+row('go:timeSettings','Clock','时间与日期',stamp().time)+row('go:weather','CloudSun','天气服务',cities[cityId()][0])+hint('可离线完成设置。'),
 hint('试按机身底部三键，查看每个按键的作用。')+'<div class="practice">'+lesson.map((s,i)=>b('key:'+i,icon(training&(1<<i)?'Check':['ChevronUp','House','ArrowLeft'][i],23)+['上翻','主页','返回'][i],training&(1<<i)?'solid':'',s)).join('')+'</div>'+hint('阅读时分别为上一页、清残影、下一页。')+row('powerMenu','Power','侧边电源键',sideUsed?'已试用':'试试看')+hint('短按待机或唤醒，长按 1.5 秒打开全屏电源菜单。')+tips(['ChevronUp','House','ArrowLeft'])+edge('Moon'),
 '<div class="demoPull">'+icon(practiced?'CircleCheck':'ArrowDown',42)+'<div>'+icon('Wifi',25)+icon('Bluetooth',25)+icon('Sun',25)+'</div></div>'+hint(practiced?'已掌握。上滑或点顶部箭头可以收起。':'从屏幕顶边向下拖动，试着切换 Wi-Fi 或蓝牙，再向上滑动收起。阅读中也可以使用。')+big('center',practiced?'再次打开':'点此试用',false),
 img(face(),'finishFace')+'<h3 class="center">'+esc(st.name)+'</h3>'+hint('可以从书架导书，或先读一篇样章。随时可在设置里重看教程。')+big('startSample','开始阅读样章',false)
 ][stage]
 return '<div class="onboard"><div class="flex"><b>0'+(stage+1)+'　/　09</b>'+b('skipGuide',st.setupDone?'退出演练':'跳过设置','muted')+'</div>'+progress((stage+1)*100/9)+(stage===0?'<h2 class="welcomeBrand" aria-label="'+headings[stage]+'">'+sumoriMark+'</h2>':'<h2>'+headings[stage]+'</h2>')+body+'<div class="guideFoot">'+(stage?big('guideBack','上一步',false):'')+big('guideNext',stage===8?'进入主页':stage===0?'开始设置':'继续')+'</div></div>'
}
function beginSetup(replay=false){
 stage=replay?0:Math.min(8,st.setupAt||0);training=0;sideUsed=false;practiced=false
 draftName=st.ownerDraft??(st.name==='阿禾'?'':st.name)
 layer='';screen='guide';stack=[];sheet='';popup='';render()
}
function finishSetup(sample=false){
 if(stage===2)st.name=draftName.trim()||'设备主人'
 delete st.ownerDraft;st.setupAt=0;st.setupDone=true;save()
 navigate(0);if(sample)openBook('s0')
}

// Standby cards. Only local fixtures and explicitly entered numbers are used for feeds.
const headlines=[
 '多地迎来今年第一场雪|城市书房延长夜间开放时间|博物馆开放新展区|周末将迎来流星雨|春运车票预售日历公布|山间古道恢复开放|青年作家新书发布|公共图书馆上新电子书|沿海候鸟进入迁徙季|阅读节志愿者开始招募',
 '新一代电子纸面板亮相|开源操作系统发布新版|小型阅读器续航实测|蓝牙翻页器支持多设备|桌面端迎来字体管理工具|折叠屏设备开放预约|国产存储新品发布|路由器支持节能模式|便携显示器加入护眼模式|开发者大会日程公开',
 '在四平米书房安放生活|我的离线阅读工作流|用小设备记录旅程|通勤时间如何读一本书|从零整理数字书架|如何搭建本地资料库|一份关于留白的笔记|把日历变成桌面时钟|年度应用清单|黑白摄影与城市漫步',
 '轻量开源阅读器|本地文件传输工具|离线字体预览工具|图片批量转换助手|便携式番茄时钟|电子书标签整理器|开源日历组件|跨平台词典工具|桌面摘录助手|文件校验工具更新'
].map(t=>t.split('|'))
function feedList(){
 const custom=st.feedCustom?.[st.source]
 return custom?.length?custom:headlines[st.source]
}
const feedMeta=()=>st.feedCustom?.[st.source]?('手动录入 · '+when(st.feedDates?.[st.source])):'示例榜单 · 非实时'
function feedHome(){
 return subTitle('待机内容')+hint('选择卡片，预览后按侧键返回。')+
 row('go:hot','Newspaper','热搜 Top 10',sources[st.source])+row('go:quota','ChartColumn','AI 用量与余额',st.aiMode?'手动记录':'示例')+
 row('go:weather','CloudSun','天气服务',cities[cityId()][0])+row('go:sleep','Moon','待机与密码',standNames[st.stand])+
 label('每日一张')+[8,9,10,11].map((n,i)=>row('stand:'+n,['Image','BookOpen','PenLine','Clock'][i],standNames[n],st.stand===n?'已选':'预览')).join('')+row('go:shutdown','Power','关机画面',shutdownNames[st.offStyle])
}
function hotPage(){
 return subTitle('热搜 Top 10')+label('内容来源')+selectBox('source',sources.map((s,i)=>[i,s]),st.source)+
 hint(feedMeta()+'。可粘贴自己的榜单，一行一条，最多十条。')+
 big('stand:6','设为待机并预览')+'<textarea id="headlines" aria-label="榜单标题" maxlength="1200">'+esc(feedList().join('\n'))+'</textarea>'+big('saveList','保存我的榜单',false)+big('clearList','恢复示例',false)+hint('原型未连接热榜抓取服务。保存自填标题后不自动覆盖。')
}
function quotaPage(){
 return subTitle('AI 用量与余额')+seg('aiMode',['示例数据','手动记录'],st.aiMode)+
 hint('仅记录你填写的数字，不访问账户。请勿输入密钥、Cookie 或登录信息。')+big('stand:7','设为待机并预览')+
 (st.aiMode?['ChatGPT','Claude'].map((name,i)=>{
 const v=st.aiRows[i]||{}
 return label(name+' · 统计口径')+selectBox('unit'+i,['用量上限（次）','自设预算（元）','API 预算（美元）'].map((t,j)=>[j,t]),v.unit||0)+
 '<div class="inputs">'+field('used'+i,v.used??'','number','min="0" placeholder="已用"')+field('total'+i,v.total??'','number','min="0" placeholder="总量"')+'</div>'
 }).join('')+big('saveQuota','保存记录')+hint('留空两栏可清除该服务的记录。'):'<div class="example">ChatGPT　示例剩余 45 次<br>Claude　示例预算剩余 18 美元</div>')
}
function subscriptionCard(type){
 const hot=type===6
 const rows=st.aiMode?st.aiRows:[{used:35,total:80,unit:0},{used:12,total:30,unit:2}]
 return '<div class="subCard"><div class="flex"><b>'+(hot?esc(sources[st.source]):'我的订阅')+'</b>'+stamp().time+'</div><h2>'+(hot?'热搜 Top 10':'AI 用量与余额')+'</h2><div class="muted">'+(hot?esc(feedMeta()):st.aiMode?'手动记录 · '+when(st.quotaAt):'示例数据 · 非真实额度')+'</div>'+
 (hot?'<ol>'+feedList().map((s,i)=>'<li><b>'+pad(i+1)+'</b><span class="ellipsis">'+esc(s)+'</span></li>').join('')+'</ol>':
 ['ChatGPT','Claude'].map((name,i)=>{
  const q=rows[i]
  return '<section><h3>'+name+'</h3>'+(q?'<p>'+['用量','自设预算','API 预算'][q.unit]+'　已用 '+q.used+' / '+q.total+'</p><b class="num">'+Number((q.total-q.used).toFixed(2))+'</b> '+['次','元','美元'][q.unit]+' 剩余'+progress(100*(1-q.used/q.total)):hint('尚未记录'))+'</section>'
 }).join(''))+'<small>'+(st.wifi?'本地内容':'离线 · 本地内容')+'　 /　 '+stamp().date+'</small></div>'
}
const shutdownNames=['品牌留屏','留白','自选图片','当前书封']
function shutdownPage(){
 return subTitle('关机画面')+shutdownNames.map((t,i)=>row('offStyle:'+i,st.offStyle===i?'Check':'Circle',t)).join('')+
 row('choose:offWall','Image','导入关机图片',images.offWall?'已保存':'未设置')+
 hint('关机后画面保持静止。图片不可用时显示品牌。已设密码时默认隐藏自定义内容。')+big('powerMenu','打开电源菜单',false)
}
function offPage(){
 let n=st.pin&&st.private?0:st.offStyle
 let picture=n===2&&inserted()&&images.offWall?img(images.offWall):n===3&&inserted()?poster(current()):''
 return '<div class="offPage">'+(picture|| (n===1?'':sumoriMark))+'<span>已关机</span></div>'
}
function dailyCard(type){
 const i=deviceDate().getDate()%3
 if(type===11)return '<div class="flipcard"><div>'+hhmm(deviceDate()).split(':').map(t=>'<b>'+t+'</b>').join('')+'</div>'+stamp().date+'</div>'
 const [title,copy,name]=[
 [['海角灯塔','潮水退去，礁石在暮色中露出轮廓。','coast'],['山间邮路','薄雾笼罩群山，信在第一班车上。','sample'],['夜航','远处有一盏灯，等船归港。','night']][i],
 [['群山之间','给想暂时离开城市的人，一段缓慢的山路。','book1'],['海边来信','跟着一封迟到的信，在小镇停留片刻。','book0'],['月球旅行','在黑白的星图上重新想象远方。','book2']][i],
 ['今日一句',['窗外的风，替我翻过了昨天。','走得慢些，才看得清树影的方向。','灯塔很远，但海面上的光已经到了脚边。'][i],'coast']
 ][type-8]
 return '<div class="daily">'+img(art+name+'.png')+'<small>'+standNames[type]+'　/　'+stamp().date+'</small><h2>'+title+'</h2><p>'+copy+'</p></div>'
}
function sleepSettings(){
 return subTitle('待机与密码')+row('pin','Lock','设置演示密码',st.pin?'修改':'未开启')+
 (st.pin?toggle('private','EyeOff','锁定时隐藏私人内容',st.private)+row('noPin','LockOpen','取消演示密码'):'')+
 row('go:feeds','Newspaper','内容与订阅','热搜 / AI 余额')+label('待机画面')+
 [0,3,6,9].map(n=>seg('style'+n,standNames.slice(n,n+3),st.stand-n)).join('')+
 big('power','预览待机')+row('choose:wall','Image','导入自选图片')+row('go:shutdown','Power','关机画面',shutdownNames[st.offStyle])+
 label('自动待机')+seg('idle',['从不','1 分钟','5 分钟','15 分钟'],st.idle)+hint('密码仅用于交互体验，以明文保存在本浏览器。请勿使用真实密码。')
}
function extraPage(){
 return ({otp:otpDemo,timeSettings:clockSettings,server:serverPage,weather:weatherPage,feeds:feedHome,hot:hotPage,quota:quotaPage,shutdown:shutdownPage})[screen]?.()??home()
}

function systemAction(cmd,x,n){
 switch(cmd){
  case 'addExample':case 'removeExample':st.otpExample=cmd==='addExample';render();break
  case 'otpHelp':message('手机扫码录入','计划通过设备确认配对，再由手机读取二维码。当前只提供虚拟账户，请勿导入真实凭据。');break
  case 'period':rate=n+3;day=-1;render();break
  case 'range':{
   const a=$('fromDate').value,b=$('untilDate').value
   if(!a||!b||a>b||b>dateISO(deviceDate())||(Date.parse(b)-Date.parse(a))/86400000>=366)toast('请选择不超过 366 天的有效历史区间')
   else{st.rangeA=a;st.rangeB=b;day=-1;render()}
   break
  }
  case 'metrics':message('统计口径','成功翻至下一页计前进，上一页计后退。速度为向前翻过的非空字符数除以阅读分钟数，满 10 秒显示，重读会重复计算。');break
  case 'center':showLayer('shade');break
  case 'collapse':hideLayer();break
  case 'powerMenu':if(sleepMode==='off')power();else showLayer('power');break
  case 'askPower':showLayer('power:'+x);break
  case 'confirmPower':
   layer='';save()
   if(x==='restart'){location.reload();break}
   popup='';sleepMode='off';clockEnd=0;alarms='';requestGen++;weatherPending=false;render();break
  case 'guide':beginSetup(true);break
  case 'skipGuide':if(st.setupDone){delete st.ownerDraft;navigate(0)}else modal('跳过剩余设置？',hint('已保存的偏好会保留，可在设置中重看教程。'),big('finishGuide','进入主页')+big('dismiss','继续设置',false));break
  case 'startSample':case 'finishGuide':finishSetup(cmd==='startSample');break
  case 'guideNext':case 'guideBack':
   if(stage===2)st.name=draftName.trim()||'设备主人'
   if(cmd==='guideNext'&&stage===8)finishSetup()
   else if(cmd==='guideBack'&&stage===0)act('skipGuide')
   else{stage+=cmd==='guideNext'?1:-1;if(!st.setupDone)st.setupAt=stage;render()}
   break
  case 'saveServer':case 'preset':{
   const s=(cmd==='preset'?x:$('serverName').value.trim()).toLowerCase()
   if(!s||s.length>253||!s.split('.').every(p=>/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(p))||(/^[\d.]+$/.test(s)&&(s.split('.').length!==4||s.split('.').some(p=>+p>255))))toast('请输入有效的主机名或 IPv4')
   else{st.ntp=s;back();toast('已保存默认时间服务器')}
   break
  }
  case 'syncNow':if(syncTime()){render(true);toast('已同步电脑时间 · 模拟校时')}else toast('请先开启 Wi-Fi');break
  case 'setClock':{
   const a=$('manualDate'),t=$('manualTime')
   if(!a.value||!a.validity.valid||!t.value||!t.validity.valid){toast('请检查日期和时间');break}
   st.offset=Date.parse(a.value+'T'+t.value+'Z')-60000*st.utc-Date.now()
   render(true);toast('设备时间已更新');break
  }
  case 'weatherMode':
   if(n===1&&st.weatherMode!==1)modal('开启联网天气？',hint('启用后将向 Open-Meteo 发送所选城市的中心坐标。不会发送书籍、Wi-Fi 名或精确位置。仅限非商业试用。'),big('allowWeather','允许获取')+big('dismiss','取消',false))
   else{st.weatherMode=n;connectionChanged('weatherMode');render(true)}
   break
  case 'allowWeather':popup='';st.weatherMode=1;connectionChanged('weatherMode');render();break
  case 'weatherRefresh':
   if(st.weatherMode!==1)toast('本地示例不连接网络')
   else if(!st.wifi)toast('请先开启 Wi-Fi')
   else{fetchWeather(true);render(true)}
   break
  case 'saveList':case 'clearList':{
   const rows=$('headlines').value.split(/\r?\n/).map(t=>t.trim()).filter(Boolean)
   st.feedCustom??={};st.feedDates??={}
   if(cmd==='clearList')delete st.feedCustom[st.source]
   else if(!rows.length||rows.length>10){toast('请输入 1 到 10 条标题');break}
   else{st.feedCustom[st.source]=rows;st.feedDates[st.source]=Date.now()}
   render();toast('已更新榜单');break
  }
  case 'saveQuota':{
   const rows=[]
   for(let i=0;i<2;i++){
    const a=$('used'+i),b=$('total'+i),unit=+$('unit'+i).value,used=+a.value,total=+b.value
    if(!a.value&&!b.value&&!a.validity.badInput&&!b.validity.badInput){rows.push(null);continue}
    if(!a.value||!b.value||total<=0||used<0||used>total||total>999999||[used,total].some(v=>!Number.isFinite(v)||Math.abs(v*(unit?100:1)-Math.round(v*(unit?100:1)))>1e-6)){
     toast('请检查已用量和总量，次数需为整数');return true
    }
    rows.push({unit,used,total})
   }
   st.aiRows=rows;st.quotaAt=Date.now();render();toast('已保存手动记录');break
  }
  case 'stand':st.stand=n;power();if(st.pin&&st.private)toast('隐私保护已开启，当前仅展示日历');break
  case 'style0':case 'style3':case 'style6':case 'style9':
   st.stand=+cmd.slice(5)+n;render(true);break
  case 'weatherHours':case 'aiMode':case 'offStyle':case 'idle':
   st[cmd]=n;connectionChanged(cmd);render(true);break
  default:return false
 }
 return true
}
function startSystem(){
 if(st.autoTime&&st.wifi)syncTime()
 if(!st.setupDone)beginSetup()
 else render()
 fetchWeather()
}
function onTick(){
 showDemoCode()
 if(!sleepMode&&!popup&&!layer&&!disabled&&st.idle&&screen!=='guide'&&Date.now()-idleAt>60000*[0,1,5,15][st.idle])power()
 if($('liveTime'))$('liveTime').textContent=stamp().time
 if(layer==='shade'&&document.querySelector('.quickTime strong'))document.querySelector('.quickTime strong').textContent=stamp().time
 if(st.weatherMode===1&&!sleepMode)fetchWeather()
}
function installCenter(){
 let drag=null,swallowed=0
 const root=$('screen')
 document.addEventListener('input',e=>{
  idleAt=Date.now()
  if(e.target.id==='owner'){draftName=e.target.value;st.ownerDraft=draftName;save()}
 })
 document.addEventListener('change',e=>{
  const id=e.target.id
  if(!['city','source','mappedCity','utc'].includes(id))return
  const v=+e.target.value
  if(id==='mappedCity'){if(v<0)delete st.cityMap[networkName()];else st.cityMap[networkName()]=v}
  else st[id]=v
  connectionChanged(id);render(true)
 })
 document.addEventListener('keydown',()=>idleAt=Date.now())
 document.addEventListener('pointerdown',e=>{
  idleAt=Date.now();swallowed=0;drag=null
  if(ime.active()||!root.contains(e.target)||popup||sleepMode||disabled||(layer&&layer!=='shade')||!e.isPrimary||e.button!==0)return
  const r=root.getBoundingClientRect(),k=r.width/root.offsetWidth
  if(!layer&&e.clientY-r.top>32*k)return
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,k,up:!!layer}
 },true)
 window.addEventListener('pointercancel',()=>drag=null)
 window.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const {x,y,k,up}=drag;drag=null
  const dy=(e.clientY-y)*(up?-1:1)
  if(dy>42*k&&dy>1.35*Math.abs(e.clientX-x)){
   e.preventDefault();gesture=null;swallowed=performance.now()+450
   if(up)hideLayer();else showLayer('shade')
  }
 },true)
 document.addEventListener('click',e=>{
  if(e.detail&&swallowed>performance.now()){swallowed=0;e.preventDefault();e.stopImmediatePropagation()}
 },true)
}

function statsPeriod(){
 const now=deviceDate(),end=new Date(now.getFullYear(),now.getMonth(),now.getDate())
 let until=new Date(end),start=new Date(end)
 if(rate===1)start.setDate(start.getDate()-(start.getDay()+6)%7)
 if(rate===2)start.setDate(start.getDate()-29)
 if(rate===3||rate===4){
  const dm=rate===3?6:12,d=start.getDate()
  start.setDate(1);start.setMonth(start.getMonth()-dm)
  start.setDate(Math.min(d,new Date(start.getFullYear(),start.getMonth()+1,0).getDate())+1)
 }
 if(rate===5){
  start=new Date((st.rangeA||dateISO(end))+'T00:00:00')
  until=new Date((st.rangeB||dateISO(end))+'T00:00:00')
 }
 let vals=[],seconds=0,chars=0,forward=0,backward=0
 for(let d=new Date(start);d<=until&&vals.length<366;d.setDate(d.getDate()+1)){
  let k=d.toDateString(),secs=st.history[k]||0,t=st.turns?.[k]||{}
  let base=k===end.toDateString()?48:Math.floor((Math.sin(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000*13.17)+1)*35)
  vals.push({date:dateISO(d),m:base+Math.floor(secs/60)})
  seconds+=secs;chars+=t.chars||0;forward+=t.next||0;backward+=t.prev||0
 }
 return {vals,total:vals.reduce((a,v)=>a+v.m,0),seconds,chars,forward,backward,start,until}
}
function stats(){
 const {vals,total,seconds,chars,forward,backward,start,until}=statsPeriod(),n=vals.length
 const cells=n>30?Array.from({length:Math.ceil(n/7)},(_,i)=>vals.slice(i*7,i*7+7)):vals.map(v=>[v])
 const cell=v=>{const m=v.reduce((a,c)=>a+c.m,0)/v.length;return m===0?'#eee':m<15?'#ccc':m<30?'#999':m<60?'#555':'#111'}
 return title('阅读统计',ib('report','Share2','导出区间分享图'))+seg('rate',['今日','本周','近 30 天'],rate)+seg('period',['近半年','近一年','自定义'],rate-3)+
 (rate===5?'<div class="inputs">'+field('fromDate',dateISO(start),'date')+field('untilDate',dateISO(until),'date')+'</div>'+big('range','查看区间',false):'')+
 label(dateISO(start)+'　—　'+dateISO(until))+'<div class="flex"><div><span class="num">'+Math.floor(total/60)+'</span>小时　<span class="num">'+total%60+'</span>分钟</div><span class="muted">日均 '+Math.round(total/n)+' 分钟</span></div><hr>'+
 '<h3>阅读热力图</h3><div class="heat" style="margin:13px 0">'+cells.map((v,i)=>'<button data-a="day:'+i+'" aria-label="'+v[0].date+'" style="background:'+cell(v)+';outline:'+(i===day?'2px solid black':'none')+'"></button>').join('')+'</div><div class="muted">'+(cells[day]?cells[day].map(v=>v.date+'　'+v.m+' 分钟').join('<br>'):n>30?'每格 7 天，末格可不足一周。点按查看明细。':'选择方格查看当天记录')+'</div>'+
 label('本机实测 · 不含示例')+row('metrics','BookOpen','向前 / 向后翻页',forward+' / '+backward)+row('metrics','Clock','估算阅读速度',seconds>=10&&chars?Math.round(chars*60/seconds)+' 字符 / 分钟':'积累中')+
 label('今日目标　'+today()+' / '+goal+' 分钟')+progress(today()/goal*100)+seg('goal',['15 分钟','30 分钟','60 分钟'],[15,30,60].indexOf(goal))+row('go:marks','Bookmark','全部书签')+row('report','Share2','保存区间分享图')+hint('时长和热力图含示例数据。翻页次数与速度仅取浏览器中的阅读行为。')
}
function countTurn(step,chars){
 st.turns??={};let t=st.turns[deviceDate().toDateString()]??={next:0,prev:0,chars:0}
 if(step>0){t.next++;t.chars+=chars}else t.prev++
 save()
}
function otpDemo(){
 return subTitle('令牌演示')+hint('仅演示交互，不接收密钥，不生成可登录的验证码。')+
 (st.otpExample?'<div class="example">示例账户　/　演示码<h2 id="fakeOtp"></h2><small id="ttl"></small></div>'+big('removeExample','移除示例',false):
 big('addExample','添加虚拟账户'))+row('otpHelp','Scan','手机扫码录入','流程说明')+hint('正式功能须先完成安全评审。')
}
function showDemoCode(){
 if(!$('fakeOtp'))return
 const s=Math.floor((Date.now()+st.offset)/1000)
 $('fakeOtp').textContent=['000 111','222 333','444 555'][Math.floor(s/30)%3]
 $('ttl').textContent=(30-s%30)+' 秒后切换 · 不可登录'
}
function alertUser(text){
 toast(text)
 if(st.quiet||!window.AudioContext)return
 try{
  const audio=new AudioContext(),osc=audio.createOscillator(),gain=audio.createGain()
  gain.gain.value=.035;osc.frequency.value=680;osc.connect(gain).connect(audio.destination)
  osc.onended=()=>audio.close();osc.start();osc.stop(audio.currentTime+.18)
 }catch{}
}
