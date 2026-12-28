const $=id=>document.getElementById(id)
const esc=x=>String(x??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]))
const icon=(n,z=18)=>'<svg width="'+z+'" height="'+z+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(marks[n]||marks.CircleDot)+'</svg>'
function b(action,html,cls='',label=''){return '<button type="button" data-a="'+esc(action)+'" class="'+cls+'" '+(label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':'')+'>'+html+'</button>'}
const ib=(a,n,label,size=18)=>b(a,icon(n,size),'ib',label)
const big=(a,t,on=true)=>b(a,t,'big '+(on?'solid':''))
const row=(a,n,t,v='',chev=true)=>b(a,(n?icon(n,16):'')+'<strong>'+esc(t)+'</strong><span>'+v+'</span>'+(chev?icon('ChevronRight',14):''),'row')
const label=t=>'<div class="label">'+esc(t)+'</div>'
const seg=(a,list,selected)=>'<div class="seg">'+list.map((s,i)=>b(a+':'+i,esc(s),selected===i?'active':'')).join('')+'</div>'
const sw=x=>'<i class="switch '+(x?'checked':'')+'"></i>'
const progress=p=>'<div class="track"><i style="width:'+Math.max(0,Math.min(100,p))+'%"></i></div>'
const toggle=(k,n,t,on)=>row('toggle:'+k,n,t,sw(on),false)
const tabs=['主页','书架','统计','应用','设置']
function nav(index){return '<nav>'+tabs.map((t,i)=>b('nav:'+i,icon(['House','Library','ChartColumn','LayoutGrid','Settings2'][i],17)+t,index===i?'current':'')).join('')+'</nav>'}
function title(t,act='',back=false){return '<div class="title">'+(back?ib('back','ArrowLeft','返回'):'')+'<h2>'+esc(t)+'</h2>'+act+'</div>'}
function edge(n){return '<div class="sidehint">'+icon(n,12)+'</div>'}
function tips(keys){return '<div class="tips">'+keys.map(n=>'<span>'+(n?icon(n,14):'')+'</span>').join('')+'</div>'}
const img=(src,cls='')=>'<img alt="" draggable="false" src="'+esc(src)+'" class="'+cls+'">'

