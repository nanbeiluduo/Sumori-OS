'use strict';
const $=id=>document.getElementById(id), progress=document.querySelector('progress');
const trust='MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEArdHlLlbwz78Jp6MVKKBPxsEU7CrFNDJjk3p7dJdnA8/Vc5Ig80k+v77Z14tM8grBHA0XcXHoiXT9VZOsFo3bTRiWCJwSLLUmfk/xcRAKUMbotax0dfF+rkUScyCJ2S1f2gHbuSDWigyj9gS6SvRZtue93WdxfeYEJTdyS6AFfbMRlMzECnSnzRR1HNdb+5S6y2TCqZKc0j3LObT77Gzs+1BQs3bCAhcs6mGU6RphTHIbXkCrUlXQDIXYHqJl2cI43M0p8quOMygItHKnIw8cOcAbDD+VspUYEbx0fCXfGbZD1G/tESGY1d8jpl8ko9JKR2cqjl0O1+37IMqRJXjqd1FKIk0X253fdtZYNyKzHZg3gf7T3eEKGL0DXbOyTIh3VdK61BrQE/01AgEboimHc+/PwoV/Fu+Tq5czu70G9MxihLYsrz2cI3ctfFxudtqjVkacFQ2eQZzsv7JKTUuXZ8a1R+lQHs/pNQQkjZ5HT4wO2G+hjqic0sNz7OXQMEhXAgMBAAE=';
const pinned='fa98217b62c33927d333fb054b1edb109579a9699f251e9220310142a092bc4c';
const layout='rdp-g01-w-ab1',slot=0x780000;
const say=s=>$('status').textContent=s;
function ensure(valid,why='文件损坏或设备不匹配'){if(!valid)throw Error(why)}
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async b=>hex(await crypto.subtle.digest('SHA-256',b));
const field=(b,start,end)=>new TextDecoder().decode(b.slice(start,end)).split('\0')[0];
const int=(b,n)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(n,true);
function version(v){
 ensure(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v),'版本格式不正确');
 return v.split('.').reduce((sum,n)=>sum*1000+Number(n),0);
}
async function verifySignature(b,sig){
 const algo='RSASSA-PKCS1-v1_5';
 const key=await crypto.subtle.importKey('spki',Uint8Array.from(atob(trust),c=>c.charCodeAt(0)),{name:algo,hash:'SHA-256'},false,['verify']);
 ensure(await crypto.subtle.verify(algo,key,sig,b),'签名校验失败');
}
async function manifest(b){
 ensure(b.length===600 && field(b,0,4)==='SUM1' && field(b,4,20)===layout);
 await verifySignature(b.slice(0,216),b.slice(216));
 const info={v:field(b,20,36),size:int(b,36),digest:hex(b.slice(40,72)),notes:field(b,72,216),header:b};
 ensure(version(info.v)>=0&&info.size>=4096&&info.size<=slot);
 return info;
}
async function validate(info,body){
 ensure(body.length===info.size&&await hash(body)===info.digest,'升级镜像长度或摘要校验失败');
 ensure(body[0]===233&&body[12]===9&&body[13]===0&&field(body,48,80)===info.v&&field(body,80,112)==='sumori_ab1');
 return {...info,body};
}
async function factory(b){
 const legacy=field(b,0,4)==='SMF1';
 if(legacy)ensure(await hash(b)===pinned,'旧整机包摘要不匹配');
 else {
  ensure(field(b,0,4)==='SMF2','请选择签名整机安装包');
  await verifySignature(b.slice(0,-384),b.slice(-384));
  b=b.slice(0,-384);
 }
 let pos=8+int(b,4);
 const j=JSON.parse(field(b,8,pos)),files=[];
 ensure(j.model==='RDP-G01-W'&&j.layout===layout&&version(j.version)>=0&&j.files.length===4);
 for(const [i,f] of j.files.entries()){
  ensure(f.address===[0,0x8000,0x1e000,0x20000][i]&&f.size>0&&f.size<=[32768,4096,8192,slot][i]);
  const data=b.slice(pos,pos+f.size);pos+=f.size;
  ensure(data.length===f.size&&await hash(data)===f.sha256);
  files.push({address:f.address,data});
 }
 ensure(pos===b.length);return {files,legacy,v:j.version};
}
async function online(name,size){
 ensure(location.protocol!=='file:','请通过本地 HTTP 服务或 GitHub Pages 检查更新');
 const res=await fetch('./updates/'+name,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(45000)});
 ensure(res.ok,'更新通道暂不可用，请检查网络或稍后重试');
 const b=new Uint8Array(await res.arrayBuffer());ensure(size?b.length===size:b.length<=slot+65536);return b;
}
let firmware,install,offer,device,mode,busy=false,step=1;
const steps=['first','second','third'];
const isSerial=!!navigator.serial;
function render(){
 steps.forEach((id,i)=>{
  $(id).hidden=i!==step-1;
  const tab=document.querySelectorAll('ol li')[i];
  if(i===step-1)tab.setAttribute('aria-current','step');else tab.removeAttribute('aria-current');
 });
 const fresh=mode==='fresh';
 $('connection').textContent=device?'小纸 Pico · '+(device.readable?'已打开串口':'已选择串口，型号待校验'):'未连接';
 $('disconnect').hidden=!device;
 $('modeName').textContent=fresh?'全新安装':'升级安装';
 $('how').textContent=fresh?'设备须进入下载模式。选择匹配的整机包，保持 USB 供电。':'准备好升级包后，在设备「设置 → 系统更新」开启「USB 保留数据更新」，90 秒内点击开始升级。';
 $('factoryLabel').hidden=$('flash').hidden=$('risk').hidden=!fresh;
 $('otaLabel').hidden=$('send').hidden=fresh;
 document.querySelectorAll('input,button').forEach(el=>el.disabled=busy);
 $('connect').disabled=busy||!isSerial;
 if(!fresh||install?.legacy)$('keep').checked=true;
 $('keep').disabled=busy||!fresh||!!install?.legacy;
 $('keepNote').textContent=!fresh?'升级必须保留数据。如需重置，请使用全新安装。':install?.legacy?'旧版开发包不支持请求重置。':$('keep').checked?'仅对兼容版本保留设置。跨系统安装无法保证保留。':'新系统首次启动时需要在设备上再次确认重置，不会删除卡内文件。';
 $('send').disabled=busy||!device||!firmware;
 $('flash').disabled=busy||!device||!install||!$('ack').checked;
 $('fetch').disabled=busy||!offer||version(offer.v)<=version('0.1.0');
}
function bind(id,fn,event='click'){
 $(id).addEventListener(event,async()=>{
  if(busy)return;
  busy=true;render();progress.value=0;
  try{ensure(globalThis.crypto?.subtle,'请使用 HTTPS 或 localhost');await fn()}
  catch(e){say('操作已停止。'+e.message)}
  finally{busy=false;render()}
 });
}
function resetMode(){
 mode=null;firmware=install=null;$('factory').value=$('ota').value='';
 $('ack').checked=false;$('keep').checked=true;
}
function detach(){
 device=null;step=1;resetMode();render();
}
if(!isSerial)$('support').textContent='此浏览器没有 Web Serial。可在电脑上连接，或使用右上方的模拟刷机。';
navigator.serial?.addEventListener?.('disconnect',e=>{
 if(e.target===device){detach();say('USB 已断开，请核实设备状态后重连。')}
});
bind('connect',async()=>{
 const port=await navigator.serial.requestPort();
 ensure(port,'没有选择串口');
 device=port;step=2;say('已选择 USB 串口。写入前将核对芯片或系统分区。');
});
bind('disconnect',async()=>{detach();say('已取消连接。')});
bind('back',async()=>{resetMode();step=2;say('重新选择安装方式。')});
for(const id of ['upgrade','fresh'])bind(id,async()=>{
 resetMode();mode=id;step=3;
 if(!offer)await check();
 else say('在线版本 '+offer.v+' · '+offer.notes);
});
$('ack').onchange=$('keep').onchange=render;
async function check(){
 offer=null;say('正在获取签名清单…');
 offer=await manifest(await online('latest.sum',600));
 say('在线版本 '+offer.v+' · '+offer.notes+(version(offer.v)<=version('0.1.0')?'。当前为首版基线，暂不提供公开安装包。':'。可下载验证后安装。'));
}
bind('check',check);
bind('fetch',async()=>{
 firmware=install=null;$('ack').checked=false;
 $('ota').value=$('factory').value='';
 say('正在下载并验证安装包…');
 if(mode==='fresh'){
  const pkg=await factory(await online(offer.digest+'.factory'));
  ensure(pkg.v===offer.v&&await hash(pkg.files[3].data)===offer.digest);
  install=pkg;
 }else firmware=await validate(offer,await online(offer.digest+'.bin',offer.size));
 say('已验证 '+offer.v+'，请核对设备状态后开始。');
});
async function local(id){
 const file=$(id).files[0];
 ensure(file&&file.size>600&&file.size<=slot+65536,'请选择有效的安装或升级包');
 return new Uint8Array(await file.arrayBuffer());
}
bind('ota',async()=>{
 firmware=null;const b=await local('ota');
 firmware=await validate(await manifest(b.slice(0,600)),b.slice(600));
 say('已验证升级包 '+firmware.v+' · '+firmware.notes);
},'change');
bind('factory',async()=>{
 install=null;$('ack').checked=false;install=await factory(await local('factory'));
 say('已核对 '+install.v+' 整机包及四个写入区域。首次安装会覆盖原系统。');
},'change');
bind('send',async()=>{
 const port=device;
 ensure(mode==='upgrade'&&port&&firmware);
 let reader,writer,opened=false;
 try{
  await port.open({baudRate:115200,bufferSize:16384});opened=true;render();
  reader=port.readable.getReader();writer=port.writable.getWriter();
  let rest='';const decoder=new TextDecoder();
  async function line(pattern){
   const until=Date.now()+20000;
   for(;;){
    while(rest.includes('\n')){
     const n=rest.indexOf('\n'),s=rest.slice(0,n).trim();rest=rest.slice(n+1);
     ensure(s!=='SUM ERROR','设备拒绝了更新，请检查供电、版本和文件');
     const match=s.match(pattern);if(match)return match;
    }
    const remain=until-Date.now();ensure(remain>0&&rest.length<8192,'设备响应超时或格式异常');
    const timer=setTimeout(()=>reader.cancel().catch(()=>{}),remain);
    try{
     const {value,done}=await reader.read();
     ensure(!done,'设备未响应，请重新进入 USB 保留数据更新');
     rest+=decoder.decode(value,{stream:true});
    }finally{clearTimeout(timer)}
   }
  }
  say('正在识别 Sumori OS…');
  await writer.write(new TextEncoder().encode('SUM?'));
  const [,id,v,capacity]=await line(/^SUM1 (\S+) (\S+) (\d+)$/);
  ensure(id===layout&&+capacity===slot,'当前设备分区不兼容');
  ensure(version(firmware.v)>version(v),'已是当前版本或更高版本，未写入');
  const start=Date.now();
  if(!confirm('从 '+v+' 更新到 '+firmware.v+'？将仅写入备用分区。请在 12 秒内确认。'))return say('已取消，未写入');
  ensure(Date.now()-start<12000,'确认超时，请重新连接');
  say('正在写入备用分区，请保持连接…');
  await writer.write(firmware.header);
  for(let pos=0;pos<firmware.size;pos+=4096){
   await line(/^SUM NEXT$/);
   await writer.write(firmware.body.subarray(pos,pos+4096));
   progress.value=Math.min(1,(pos+4096)/firmware.size);
  }
  await line(/^SUM SAVED$/);
  say('设备已验证并保存升级包。请在设备端确认安装并重启。');
 }finally{
  writer?.releaseLock();reader?.releaseLock();
  if(opened)await port.close();
 }
});
bind('flash',async()=>{
 ensure(install&&$('ack').checked);
 ensure(location.protocol!=='file:','请通过本地 HTTP 服务或 GitHub Pages 打开');
 const port=device;
 ensure(mode==='fresh'&&port);
 if(!confirm('即将连接下载模式并重新分区。仅用于 RDP-G01-W 首次安装，操作可能造成数据丢失。确认继续？'))return say('已取消首次安装');
 const {Transport,ESPLoader}=await import('./vendor/bundle.js');
 const transport=new Transport(port);
 try{
  const loader=new ESPLoader({transport,baudrate:460800,terminal:{clean(){},write(){},writeLine(){}}});
  say('正在核验 ESP32-S3 和 Flash 容量…');
  await loader.main();
  ensure(loader.chip.CHIP_NAME==='ESP32-S3'&&await loader.detectFlashSize()==='16MB','芯片或 Flash 容量不匹配');
  if(!confirm('检测到 ESP32-S3、16 MB。芯片信息无法确认整机型号。确认覆盖原系统，安装 Sumori OS '+install.v+'？'))return say('已取消，请手动重启设备');
  say('正在首次写入，请保持供电和 USB 连接…');
  const files=install.files.slice();
  if(!install.legacy){
   const data=new Uint8Array(4096).fill(255);
   if(!$('keep').checked)data.set(new TextEncoder().encode('SMRESET1'));
   files.push({address:0xf20000,data});
  }
  await loader.writeFlash({fileArray:files,flashMode:'keep',flashFreq:'keep',flashSize:'keep',eraseAll:false,compress:true,
   reportProgress:(i,n,total)=>{progress.value=(i+n/total)/files.length}});
  await loader.after('hard_reset');
  progress.value=1;say('写入完成。请观察设备是否启动并进入引导。');
 }finally{await transport.disconnect();$('ack').checked=false}
});
render();
