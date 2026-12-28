// All state in this module is browser-only. No Serial API or flash access.
const intro=$('virtualBoot'), params=new URLSearchParams(location.search)
const phase=msg=>'<h2>'+msg+'</h2>'
const button=(id,text,muted=false)=>'<button id="'+id+'" class="'+(muted?'skip':'go')+'">'+text+'</button>'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let flashing=false
function showBoot(html){
 intro.hidden=false
 for(const el of [$('screen'),$('power'),$('keys'),$('control'),$('simActions')])el.inert=true
 intro.innerHTML='<div><img src="../media/Sumori-OS.svg" alt="Sumori OS"><small>虚拟设备　 /　 RDP-G01-W</small>'+html+'</div>'
}
function closeBoot(){
 intro.hidden=true
 for(const el of [$('screen'),$('power'),$('keys'),$('control'),$('simActions')])el.inert=false
 intro.replaceChildren()
}
function chooseInstall(){
 if(flashing)return
 showBoot(phase('模拟首次安装')+'<p>在这台虚拟小纸上体验连接、刷写、重启和开机设置。无需连接真机，原有书籍与偏好会保留。</p>'+button('simConnect','连接虚拟设备')+button('skipInstall','直接进入系统',true))
 $('simConnect').onclick=()=>{
  showBoot(phase('已连接小纸 Pico')+'<p>ESP32-S3　/　16 MB<br>模拟系统　1.0.0<br>仅演示刷写步骤，不会访问 USB。</p>'+button('simFlash','开始模拟刷写')+button('simCancel','取消',true))
  $('simFlash').onclick=()=>bootRun(false)
  $('simCancel').onclick=chooseInstall
 }
 $('skipInstall').onclick=()=>{st.simInstalled=true;save();closeBoot()}
}
async function bootRun(upgrading,only=false){
 if(flashing)return
 flashing=true;popup='';render();save()
 if(upgrading){st.trialFrom=st.version;save()}
 const seq=upgrading?(st.update===2?['校验已下载包']:['下载更新','核对版本和签名','写入备用分区']):['检查设备型号','写入引导程序','安装系统与字库','校验安装结果']
 if(!only)seq.push('重新启动','检查屏幕、触控和存储')
 showBoot('<h2 id="bootStep"></h2><progress max="100" value="0"></progress><p id="pct"></p>')
 for(let i=0;i<seq.length;i++){
  $('bootStep').textContent=seq[i]
  for(let n=1;n<=5;n++){let percent=Math.round((i+n/5)/seq.length*100)
   intro.querySelector('progress').value=percent;$('pct').textContent=percent+'%';await wait(118)}
 }
 let text=''
 if(upgrading){
  if(only){st.update=2;text='已下载，重启演示后仍可安装'}
  else if($('injectFail').checked){st.version=st.trialFrom;st.update=0;text='启动自检未通过，已回滚至 '+st.version}
  else{st.version='1.1.0';st.update=0;text='模拟更新完成，书籍与设置已保留'}
  delete st.trialFrom
 }else st.simInstalled=true
 save();flashing=false;closeBoot()
 if(upgrading){render();modal(only?'已保存更新包':$('injectFail').checked?'已自动回滚':'更新完成','<p>'+text+'</p>')}
 else if(!sleepMode)beginSetup(true)
}
function jumpDemo(goal){
 if(sleepMode||flashing)return
 if(goal==='standby'){navigate(0);power()}
 if(goal==='stats')navigate(2)
 if(goal==='control'){navigate(0);act('center')}
 if(goal==='update'){navigate(4);act('go:update')}
 if(goal==='import'){navigate(1);toast('选择「导入书籍」或载入示例 EPUB')}
}
function previewStart(){
 if(st.trialFrom){st.version=st.trialFrom;st.update=0;delete st.trialFrom;save();toast('安装中断，已保留原版本')}
 $('replayFlash').onclick=chooseInstall
 $('showUpdate').onclick=()=>jumpDemo('update')
 $('retryUpdate').onclick=()=>{if(sleepMode||flashing)return;st.version='1.0.0';st.update=0;save();jumpDemo('update')}
 $('realSize').onclick=()=>{zoomFit=false;zoom=66.2*96/25.4/384*+$('factor').value/100;size()}
 $('nativeSize').onclick=()=>{zoomFit=false;zoom=2/devicePixelRatio;size()}
 $('factor').oninput=()=>{$('ruler').style.width=50*96/25.4*+$('factor').value/100+'px';$('realSize').click()}
 const goal=params.get('open')
 if(params.has('install')||(!goal&&!st.simInstalled&&!st.setupDone))chooseInstall()
 else if(goal)jumpDemo(goal)
 if(params.has('install')||goal)try{history.replaceState(null,'',location.pathname)}catch{}
}
init().then(previewStart)
