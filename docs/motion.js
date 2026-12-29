// The same device travels from the cover into the interactive guide.
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const journey=$('.journey'),stage=$('.stage'),intro=$('.intro'),product=$('.product')
const screenImg=$('.main img'),tour=$('.tour'),switcher=$('.switcher'),nav=$('nav')
const chapters=all('.feature button'),views=[[["正文",19],["版式",3],["书架",2]],[["控制中心",34],["拼音输入",43],["搜书",45]],[["热力图",7],["阅读小票",17]],[["时钟",27],["封面",18],["书墙",16],["翻页钟",40]]]
const small=matchMedia('(max-width:800px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)')
const clamp=n=>Math.min(1,Math.max(0,n)),ease=n=>n*n*(3-2*n)
const initial='media/1.png', left=$('.reader.left'), right=$('.reader.right')
const compact=matchMedia('(max-height:560px)')
let width,height,bar,stride,heroTop,deviceWidth,mid,updateY,faqY,queued=false,current=-2
const choose=(page,index)=>{
  const [label,n]=views[page][index]
  screenImg.src='media/'+n+'.png'
  stage.style.setProperty('--preview','url(media/'+n+'.png)')
  if(!reduced.matches)screenImg.animate([{opacity:.18,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'})
  switcher.querySelectorAll('button').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)))
  switcher.setAttribute('aria-label','设备预览，当前为'+label)
}
function chapter(page){
  if(page===current)return
  current=page
  intro.inert=page>=0
  tour.inert=switcher.inert=page<0
  chapters.forEach((el,i)=>el.setAttribute('aria-expanded',String(page===i)))
  switcher.replaceChildren()
  if(page<0){screenImg.src=initial;return}
  views[page].forEach(([name],i)=>{
    const btn=document.createElement('button')
    btn.textContent=name
    btn.onclick=()=>choose(page,i)
    switcher.append(btn)
  })
  choose(page,0)
}
function paint(){
  queued=false
  if(compact.matches)return
  const y=scrollY,step=y/stride
  const t=reduced.matches?Number(step>.5):ease(clamp(step/.96))
  const page=Math.min(3,Math.floor(step+.5)-1)
  chapter(page)
  const cover=clamp(1-t*1.85),article=clamp(t*2.2-1.2)
  intro.style.opacity=cover
  intro.style.transform='translateY('+(-t*height*.36)+'px)'
  $('.land').style.opacity=cover
  $('#woods').style.transform='translateY('+(-t*height*.3)+'px)'
  tour.style.opacity=article
  tour.style.transform='translateY('+((1-t)*40)+'px)'
  switcher.style.opacity=article
  const mobile=small.matches, centerY=mobile?(bar+height*.03+150+height*.96-48)/2:(height+bar)/2-28
  const size=mobile?Math.min(width*.62,(height*.93-bar-236)*66.2/117.5):Math.min(width*.34,(height-bar-130)*.43)
  const scale=1+t*(size/deviceWidth-1)
  const x=width*.5+(mid-width*.5)*t
  const cy=heroTop+deviceWidth*117.5/132.4
  const pw=Math.round(deviceWidth*scale)
  product.style.width=t===1?pw+'px':''
  const py=cy+t*(centerY-cy)
  product.style.transform='translate3d('+Math.round(x-pw/2)+'px,'+Math.round(py-pw*117.5/132.4)+'px,0) scale('+(t===1?1:scale)+')'
  const fan=1-ease(clamp(t*1.65))
  for(const [el,sign] of [[left,-1],[right,1]]){
    el.style.transform='translate('+sign*(mobile?74:85)*fan+'%,'+11*fan+'%) rotate('+11*sign*fan+'deg) scale(.93)'
    el.style.opacity=clamp(fan*2)
  }
  const active=y+bar+100>=faqY||y+innerHeight>=document.body.scrollHeight-2?3:y+bar+100>=updateY?2:page>=0?1:0
  all('nav a').forEach((a,n)=>n===active?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'))
}
function measure(){
  if(compact.matches){
    for(const el of [intro,tour,product,left,right,switcher,$('.land'),$('#woods')])el.removeAttribute('style')
    chapter(Math.max(0,chapters.findIndex(btn=>'#'+btn.dataset.go===location.hash)))
    intro.inert=false
    screenImg.src=initial
    return
  }
  intro.inert=current>=0
  width=stage.clientWidth;height=stage.clientHeight;bar=$('header').offsetHeight
  stride=$('#reading').offsetTop
  product.style.width=''
  deviceWidth=product.offsetWidth
  mid=small.matches?width*.5:width*.5+Math.min(innerWidth*.21,280)
  heroTop=intro.offsetTop+intro.offsetHeight+Math.max(36,height*.058)
  updateY=$('#update').offsetTop;faqY=$('#faq').offsetTop
  paint()
}
$('nav a[href="#reading"]').onclick=e=>{
  if(!compact.matches)return
  e.preventDefault()
  history.replaceState(null,'','#reading')
  measure()
  scrollTo({top:tour.offsetTop-$('header').offsetHeight})
}
function closeMenu(){
  nav.classList.remove('open')
  $('#hamburger').setAttribute('aria-expanded','false')
}
$('#hamburger').onclick=()=>$('#hamburger').setAttribute('aria-expanded',String(nav.classList.toggle('open')))
document.addEventListener('click',e=>{if(!e.target.closest('#hamburger'))closeMenu()})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){closeMenu();$('#hamburger').focus()}})
chapters.forEach(btn=>btn.onclick=()=>{
  const target='#'+btn.dataset.go
  history.replaceState(null,'',target)
  if(compact.matches){measure();return}
  $(target).scrollIntoView({behavior:'instant'})
})
addEventListener('resize',measure)
addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(paint)}},{passive:true})
addEventListener('pageshow',measure)
document.fonts.ready.then(measure)
measure()
new ResizeObserver(measure).observe(document.querySelector("#history"))
