'use strict'
// UI adapter for the Plan A assets. This file never reads the comparison bitmap or upstream data.
const ime=(()=>{
 const source=Uint8Array.from(atob(PAGEFOLD_PINYIN),c=>c.charCodeAt(0))
 const dv=new DataView(source.buffer),u=i=>dv.getUint16(i,true)
 const dict=new Map(),reverse=new Map(),codes=new Map()
 const keypad=['abc','def','ghi','jkl','mno','pqrs','tuv','wxyz']
 const base=16+u(4)*u(10)
 if(String.fromCharCode(...source.slice(0,4))!=='PIM1'||u(10)!==10||base+2*u(6)!==source.length)throw Error('拼音索引损坏')
 for(let i=0;i<u(4);i++){
  const j=16+10*i,key=String.fromCharCode(...source.slice(j,j+6)).replace(/\0/g,'')
  const list=[]
  for(let k=0;k<u(j+8);k++){
   const c=String.fromCharCode(u(base+2*(u(j+6)+k)))
   if(!reverse.has(c))reverse.set(c,[])
   reverse.get(c).push(key);list.push(c)
  }
  dict.set(key,list)
  codes.set(key,[...key].map(c=>keypad.findIndex(line=>line.includes(c))+2).join(''))
 }
 const norm=s=>String(s||'').toLowerCase().replaceAll('ü','v').replace(/\s/g,'')
 function matches(s,text){
  const name=norm(s),q=norm(text)
  if(!q||name.includes(q))return true
  return [false,true].some(short=>{
   let states=new Set([0])
   for(const c of name){
    if(/[-_.·—]/.test(c))continue
    const next=new Set([0])
    for(const syll of reverse.get(c)||[c]){
     const v=short?syll[0]:syll
     for(const at of states){
      const rest=q.slice(at)
      if(v.startsWith(rest))return true
      if(rest.startsWith(v))next.add(at+v.length)
     }
    }
    states=next
   }
   return false
  })
 }
 const fields={owner:'机主姓名',nick:'机主资料',search:'搜索书籍',lookup:'查找设置'}
 const modes=['拼音','九键','abc','ABC','数字','符号']
 let field='',raw='',selected='',page=0,mode=0,syll=[],letters=[],target=null
 const isSearch=()=>field==='search'||field==='lookup'
 const active=()=>!!$('imePanel')
 const reset=()=>{raw=selected='';page=0}
 function attach(){
  field='';target=null;reset()
  if(sleepMode||popup||layer)return
  for(const id of Object.keys(fields)){
   const input=$(id)
   if(!input||input.closest('.imeField'))continue
   input.inputMode='none'
   const wrap=document.createElement('div')
   wrap.className='imeField';input.before(wrap);wrap.append(input)
   wrap.insertAdjacentHTML('beforeend','<button type="button" class="imeBadge" data-keyboard="'+id+'" aria-label="使用内置键盘">'+icon('Keyboard',18)+'</button>')
  }
 }
 function open(id){
  if(!fields[id]||active()||sleepMode||popup||layer||!$(id))return
  field=id;target=$(id);target.blur();reset();mode=st.imeMode===1?1:0
  $('screen').insertAdjacentHTML('beforeend','<div id="imePanel" role="dialog" aria-label="内置中文键盘"><div class="imeHead"><button data-ime="cancel" aria-label="取消">'+icon('ArrowLeft')+'</button><b>'+fields[id]+'</b><small>本机输入</small></div><div class="imeLine"><input id="imeText" inputmode="none" aria-label="编辑文字" autocomplete="off" spellcheck="false"><button data-ime="clear" aria-label="清空">'+icon('X',17)+'</button></div><div id="imeTip"></div><div id="imeResults"></div><div id="imePad"></div></div>')
  const el=$('imeText');el.value=target.value;el.focus({preventScroll:true});el.select()
  el.addEventListener('input',()=>{reset();paint()})
  el.addEventListener('compositionend',reset)
  el.addEventListener('click',()=>{reset();paint()})
  paint()
 }
 function close(){if(!active())return;const t=target;$('imePanel').remove();reset();field='';target=null;t?.blur()}
 function valid(s){
  return !/[\u0000-\u001f\u007f]/.test(s)&&(isSearch()?new TextEncoder().encode(s).length<=64:[...s].length<=18)
 }
 function edit(add,remove=false){
  const el=$('imeText'),a=el.selectionStart,b=el.selectionEnd
  let left=el.value.slice(0,a)
  if(remove&&a===b)left=[...left].slice(0,-1).join('')
  const s=left+add+el.value.slice(b)
  if(!valid(s)&&!remove){toast(isSearch()?'搜索最多 64 字节':'姓名最多 18 个字符');return false}
  el.value=s;el.setSelectionRange(left.length+add.length,left.length+add.length);el.scrollLeft=el.scrollWidth
  reset();return true
 }
 function finish(){
  if(raw){
   if(!isSearch())return toast('请先选字，或删除拼音')
   if(!edit(mode===1&&selected?selected:raw))return
  }
  const el=$('imeText'),s=el.value.trim(),id=field,t=target
  if(!valid(s))return toast(isSearch()?'搜索最多 64 字节':'姓名最多 18 个字符')
  if(id==='nick'&&!s)return toast('请输入昵称')
  close()
  t.value=s
  if(id==='search'){query=s;render();return}
  t.dispatchEvent(new Event('input',{bubbles:true}))
  if(id==='nick')act('rename')
 }
 function key(a,v,cl='',off=false){return '<button type="button" data-ime="'+esc(a)+'" class="'+cl+'" '+(off?'disabled':'')+'>'+v+'</button>'}
 function paint(){
  if(!active())return
  const value=$('imeText').value
  syll=raw?[...dict.keys()].filter(w=>(mode===1?codes.get(w):w).startsWith(raw)).sort((a,b)=>a.length-b.length):[]
  if(mode===1&&syll.some(w=>w.length===raw.length))syll=syll.filter(w=>w.length===raw.length)
  if(!syll.includes(selected))selected=syll[0]||''
  letters=dict.get(selected)||[]
  if(page*6>=letters.length)page=0
  const term=value+(mode===1&&selected?selected:raw)
  if(isSearch()){
   const hits=field==='search'?library().filter(x=>(!st.filter||(st.filter===1?pct(x)>0&&pct(x)<100:st.fav.includes(x.id)))&&(matches(x.title,term)||matches(x.author,term))).map(x=>[x.title,x.author]):settingLinks.filter(([title])=>matches(title,term)).map(([name])=>[name,'设置'])
   $('imeTip').textContent=hits.length+' 个匹配　·　支持全拼与首字母'
   $('imeResults').innerHTML=hits.slice(0,3).map(([a,b])=>'<div><strong class="ellipsis">'+esc(a)+'</strong><small class="ellipsis">'+esc(b)+'</small></div>').join('')||'<p>没有匹配项</p>'
  }else{
   $('imeTip').textContent=[...value].length+' / 18　·　'+(inserted()?'本地机主':'未插卡也能输入中文')
   $('imeResults').innerHTML='<div class="imeOwner">'+img(face(),'face')+'<span class="ellipsis">'+esc(value||'设备主人')+'</span></div>'
  }
  let s='<div class="imeModes">'+modes.map((m,i)=>key('m'+i,m,mode===i?'on':'')).join('')+'</div>'
  s+='<div class="imeSyll"><b>'+esc(raw||modes[mode])+'</b>'+syll.map((w,i)=>key('s'+i,w,w===selected?'on':'')).join('')+'</div>'
  s+='<div class="imeChars">'+(letters.length?key('prev','‹','imArrow',page===0)+letters.slice(page*6,page*6+6).map((c,i)=>key('p'+i,c)).join('')+key('next','›','imArrow',(page+1)*6>=letters.length):'<small>'+(mode>1?'直接输入':raw?(isSearch()?'可直接搜索拼音或首字母':'没有匹配的音节'):'输入一个音节，再选择汉字')+'</small>')+'</div>'
  const rows=mode===1||mode===4?['123','456','789']:mode===5?['，。！？：；、…','（）《》“”【】',".,!?-_@/"]:['qwertyuiop','asdfghjkl','zxcvbnm']
  s+=rows.map(row=>'<div class="imeRow">'+[...row].map(k=>key('k'+k,esc(mode===3?k.toUpperCase():k)+(mode===1?'<small>'+(keypad[+k-2]||'选字')+'</small>':''))).join('')+'</div>').join('')
  $('imePad').innerHTML=s+'<div class="imeRow">'+key('del',icon('Delete',18),'gray')+key('space',letters.length?'首字':'空格','gray')+(mode===4?key('k0','0'):mode===1?key('k0','0 · 空格'):'')+key('ok',isSearch()?'搜索':field==='nick'?'保存':'完成','on ok')+'</div>'
  const z=document.querySelector('.imeSyll .on')
  if(z&&z.offsetLeft>240)z.parentElement.scrollLeft=z.offsetLeft-80
 }
 function action(a){
  idleAt=Date.now()
  const n=Number(a.slice(1))
  if(a==='cancel')return close()
  if(a==='ok')return finish()
  if(a==='clear'){$('imeText').value='';reset()}
  else if(a==='del'){if(raw){raw=raw.slice(0,-1);selected='';page=0}else edit('',true)}
  else if(a==='next'||a==='prev')page+=a==='next'?1:-1
  else if(a==='space'||mode===1&&['k0','k1'].includes(a)){if(letters.length)edit(letters[page*6]);else if(!raw)edit(' ')}
  else if(a[0]==='m'){if(raw&&n!==mode)toast('已取消未提交的拼音');if(n===mode)return;mode=n;reset();if(n<2){st.imeMode=n;save()}}
  else if(a[0]==='s'){selected=syll[n];page=0}
  else if(a[0]==='p')edit(letters[page*6+n])
  else if(a[0]==='k'){
   const k=a.slice(1)
   if(mode<2){if(raw.length<(isSearch()?64:6)){raw+=k;selected='';page=0}else toast('请先选字')}
   else edit(mode===3?k.toUpperCase():k)
  }
  paint()
 }
 document.addEventListener('pointerdown',e=>{if(e.target.closest('#imePanel button'))e.preventDefault()},true)
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-ime]')
  if(b&&active()){e.stopImmediatePropagation();action(b.dataset.ime);return}
  const id=e.target.closest('[data-keyboard]')?.dataset.keyboard||e.target.id
  if(fields[id])open(id)
 },true)
 document.addEventListener('keydown',e=>{
  if(!active()||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return
  e.stopImmediatePropagation()
  const k=e.key,cmd=({Backspace:'del',Escape:'cancel',Enter:'ok',' ':'space'})[k]
  if(cmd){e.preventDefault();action(cmd)}
  else if(k.length===1&&mode<2&&(/[a-zü]/i.test(k)||mode===1&&/^\d$/.test(k))){
   e.preventDefault()
   if(mode===1&&!/^\d$/.test(k))mode=0
   action('k'+norm(k))
  }
 },true)
 return {matches,attach,close,active,open}
})()

