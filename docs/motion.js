const el=s=>document.querySelector(s),model=el('#model'),stage=el('.stage'),scenes=[...document.querySelectorAll('.scene')],dots=[...document.querySelectorAll('.steps a')]
const clamp=n=>Math.min(1,Math.max(n,0)),ease=n=>n*n*(3-2*n),reduced=matchMedia('(prefers-reduced-motion:reduce)')
let queued=false
function paint(){
 queued=false
 const w=stage.clientWidth,h=stage.clientHeight,small=w<=760
 let t=clamp(-el('.track').getBoundingClientRect().top/(el('.track').offsetHeight-h))*3.45
 if(reduced.matches)t=Math.min(3,Math.round(t))
 const a=ease(clamp((t-.14)/.83)),b=ease(clamp(t-1.25)),c=ease(clamp(t-2.26))
 const x=small?.5:.617-a*.34+b*.424-c*.424,y=small?(h<650?.72:.694):.532
 const active=a<.5?0:b<.5?1:c<.5?2:3
 let angle=small?2:6
 model.style.transform='translate3d('+w*x+'px,'+h*y+'px,0) translate(-50%,-50%) rotateY('+((a-b+c)*14-7)+'deg) rotateZ('+angle*(1-1.7*a+1.7*b-1.7*c)+'deg) scale('+(1+Math.sin(t*3.14)*.035)+')'
 el('.coast').style.opacity=1-a;el('.coast').style.transform='scale('+(1+a*.27)+')'
 const transitions=[1-a,a-b,b-c,c]
 scenes.forEach((s,i)=>{
   s.classList.toggle('active',active===i);dots[i].classList.toggle('here',active===i)
   s.style.opacity=clamp(transitions[i]*2-1)
   s.style.transform='translateY(calc(-50% + '+(i<t?-1:1)*(1-transitions[i])*100+'px))'
 })
 el('#read').style.opacity=clamp(a*2)*(1-b)
 el('#layout').style.clipPath='inset('+(100-100*clamp((t-.8)*3.6)*(1-b))+'% 0 0)'
 el('#shade').style.clipPath='inset(0 0 '+(100-clamp((t-1.75)*2.7)*100)+'% 0)'
 el('#receipt').style.opacity=clamp((t-2.47)*2)
 el('#stats').style.opacity=clamp((t-3.04)*3.4)
}
function queue(){if(!queued){queued=true;requestAnimationFrame(paint)}}
addEventListener('scroll',queue,{passive:true});addEventListener('resize',queue);addEventListener('pageshow',queue);paint()
