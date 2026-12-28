// 本地阅读器。只取压缩包中的元数据、文本和封面，不挂载书内页面。
const MB=1024*1024
const utf8=new TextDecoder()
function decodeTXT(data){
 const a=new Uint8Array(data)
 if(a[0]===255&&a[1]===254)return new TextDecoder('utf-16le').decode(a)
 if(a[0]===254&&a[1]===255)return new TextDecoder('utf-16be').decode(a)
 try{return new TextDecoder('utf8',{fatal:true}).decode(a)}catch{return new TextDecoder('gb18030').decode(a)}
}
function chapters(text){
 const list=[];let part=[]
 for(const l of text.replace(/\r/g,'').split('\n')){
  let s=l.trim();if(!s)continue
  if(s.length<80&&/^(序章|序言|前言|尾声|后记|第.{1,12}[章节卷部回篇]|chapter\s+\w+|# )/i.test(s)&&list.length<1999){part=[];list.push({title:s,text:part})}
  else {if(!list.length)list.push({title:'正文',text:part});part.push(s)}
 }
 return list.map(v=>({...v,text:v.text.join('\n')}))
}
async function archive(buffer){
 const v=new DataView(buffer),a=new Uint8Array(buffer),files=new Map()
 const u=i=>v.getUint16(i,true),d=i=>v.getUint32(i,true)
 let t=a.length-22
 while(t>=0&&a.length-t<65560&&d(t)!==0x06054b50)t--
 if(t<0||d(t)!==0x06054b50||u(t+10)>12000)throw Error('EPUB 容器异常或条目过多')
 let i=d(t+16),budget=40*MB
 for(let j=0;j<u(t+10);j++){
  if(d(i)!==0x02014b50)throw Error('不支持的压缩包结构')
  let name=utf8.decode(a.subarray(i+46,i+46+u(i+28)))
  files.set(name,{pos:d(i+42),size:d(i+24),len:d(i+20),method:u(i+10),locked:u(i+8)&1})
  i+=46+u(i+28)+u(i+30)+u(i+32)
 }
 return async name=>{
  const f=files.get(name)
  if(!f||f.locked||![0,8].includes(f.method))throw Error('资源缺失、加密或压缩格式不支持')
  if(f.size>10*MB||f.size>budget)throw Error('章节或图片解压超限')
  const p=f.pos+30+u(f.pos+26)+u(f.pos+28)
  if(p+f.len>v.byteLength)throw Error('损坏的 EPUB')
  const raw=a.subarray(p,p+f.len);let result
  if(f.method===0)result=raw
  else{
   const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
   result=new Uint8Array(f.size);let n=0
   while(true){const {value,done}=await reader.read();if(done)break
    if(n+value.length>f.size){await reader.cancel();throw Error('压缩数据异常')}
    result.set(value,n);n+=value.length}
   if(n!==f.size)throw Error('章节不完整')
  }
  if(result.length!==f.size)throw Error('压缩长度异常')
  budget-=f.size;return result
 }
}
async function picture(blob,w=500,h=720,crop=false){
 let sig=new Uint8Array(await blob.slice(0,12).arrayBuffer())
 if(!((sig[0]===255&&sig[1]===216)||sig[0]===137&&sig[1]===80||sig[0]===71&&sig[1]===73||sig[0]===82&&sig[1]===73))throw Error('仅支持 JPEG、PNG、GIF、WebP')
 let im=await createImageBitmap(blob);let canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 let ctx=canvas.getContext('2d'),k=(crop?Math.max:Math.min)(w/im.width,h/im.height)
 ctx.fillStyle='#eee';ctx.fillRect(0,0,w,h);ctx.drawImage(im,(w-im.width*k)/2,(h-im.height*k)/2,im.width*k,im.height*k);im.close()
 return canvas.toDataURL('image/jpeg',.91)
}
function resolvePath(from,to){
 if(!to||/^[a-z]+:|^\/\//i.test(to))return ''
 const path=to.startsWith('/')?[]:from.split('/').slice(0,-1)
 for(const part of decodeURIComponent(to.split('#')[0]).split('/')){if(part==='..')path.pop();else if(part&&part!=='.')path.push(part)}
 return path.join('/')
}
async function epub(buffer){
 const get=await archive(buffer),xml=async n=>new DOMParser().parseFromString(utf8.decode(await get(n)).replace(/&nbsp;/g,' '),'application/xml')
 const tags=(doc,key)=>Array.from(doc.getElementsByTagNameNS('*',key))
 const root=tags(await xml('META-INF/container.xml'),'rootfile')[0]?.getAttribute('full-path')
 if(!root)throw Error('找不到 EPUB 目录')
 const doc=await xml(root),items=tags(doc,'item'),find=id=>items.find(m=>m.id===id),src=m=>resolvePath(root,m?.getAttribute('href'))
 let title=tags(doc,'title')[0]?.textContent.trim(),author=tags(doc,'creator')[0]?.textContent.trim()
 const meta=tags(doc,'meta').find(m=>m.getAttribute('name')==='cover')
 const bookCover=items.find(m=>m.getAttribute('properties')?.split(/\s/).includes('cover-image'))||find(meta?.getAttribute('content'))||items.find(m=>/cover/i.test(m.getAttribute('href'))&&m.getAttribute('media-type')?.startsWith('image/'))
 let cover='',parts=[],fallback='',miss=0
 for(const it of tags(doc,'itemref').slice(0,2000)){
  const url=src(find(it.getAttribute('idref')))
  let tree;try{tree=await xml(url)}catch{miss++;continue}
  let body=tags(tree,'body')[0];if(!body){miss++;continue}
  let pic=tags(body,'img')[0]||tags(body,'image')[0]
  if(!fallback&&pic)fallback=resolvePath(url,pic.getAttribute('src')||pic.getAttribute('href')||pic.getAttribute('xlink:href'))
  for(let el of body.querySelectorAll('style,script,svg,noscript'))el.remove()
  const heading=body.querySelector('h1,h2,h3,h4')
  let name=(heading?.textContent||tags(tree,'title')[0]?.textContent||'').trim().slice(0,90)
  heading?.remove()
  for(let el of body.querySelectorAll('p,div,li,br,h1,h2,h3,section'))el.after('\n')
  const text=body.textContent.split('\n').map(x=>x.trim()).filter(Boolean).join('\n')
  if(text)parts.push({title:name||'章节 '+(parts.length+1),text})
 }
 for(let n of new Set([src(bookCover),fallback]))if(n)try{cover=await picture(new Blob([await get(n)]));break}catch{}
 if(!parts.length)throw Error('未找到可重排的 EPUB 正文')
 return {title,author,cover,parts,miss}
}
async function parseBook(file){
 if(file.size>32*MB)throw Error('书籍超过 32 MiB')
 const buffer=await file.arrayBuffer(),isEPUB=/\.epub$/i.test(file.name)
 if(!isEPUB&&!/\.txt$/i.test(file.name))throw Error('请选择 TXT 或 EPUB')
 const info=isEPUB?await epub(buffer):{parts:chapters(decodeTXT(buffer))}
 if(!info.parts.length)throw Error('文件没有正文')
 let digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('')
 return {...info,id:digest,title:info.title||file.name.replace(/\.[^.]+$/,''),author:info.author||'佚名',format:isEPUB?'EPUB':'TXT',size:file.size}
}
function database(){
 return new Promise((ok,no)=>{
  let q=indexedDB.open('sumori-lab-v1',1)
  q.onupgradeneeded=()=>q.result.createObjectStore('assets')
  q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)
 })
}
let db
function storage(action,key,value){
 if(!db)return Promise.reject(Error('浏览器存储不可用'))
 return new Promise((ok,no)=>{
  let t=db.transaction('assets',action==='getAll'?'readonly':'readwrite'),s=t.objectStore('assets')
  let q=action==='put'?s.put(value,key):action==='delete'?s.delete(key):s[action]()
  t.oncomplete=()=>ok(q.result);t.onabort=()=>no(t.error)
 })
}
