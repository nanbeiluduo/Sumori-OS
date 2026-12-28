// Discrete pixels, drawn once per size. Independent planes move with the reader.
(()=>{
let previous=''
function draw(){
 const far=document.querySelector('#hills'),near=document.querySelector('#woods')
 const w=far.clientWidth,h=far.clientHeight
 if(!w||previous===w+','+h)return
 previous=w+','+h
 const pixel=Math.max(w/840, w<700?1.35:1.8)
 const W=Math.round(w/pixel),H=Math.round(h/pixel),m=w<=800
 for(const el of [far,near]){el.width=W;el.height=H}
 const bg=far.getContext('2d'),fg=near.getContext('2d')
 let seed=493
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const noise=Array.from({length:1024},rand)
 function sample(x){
   const n=Math.floor(x),f=x-n
   return (noise[n%1024]-.5)*(1-f)+(noise[(n+1)%1024]-.5)*f
 }
 function dot(ctx,x,y,a=1,b=1){ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(a),Math.ceil(b))}
 function tree(c,x,y,size){
   const L=Math.round(size)
   if(L<3){dot(c,x,y-L,1,L+1);return}
   dot(c,x,y-L,Math.max(1,L/74),L+1)
   for(const s of [-1,1]){
    let z=1
    while(z<L*.94){
      const len=(.65+rand()*.57)*(z*.182+L*.013)
      for(let t=0;t<len;t++){
        const top=y-L+z+t*.72
        const needles=rand()*(1+L*.038)
        dot(c,x+s*t,top-needles,1,needles+1+(len-t)*(.4+rand()*.45))
      }
      z+=Math.max(1,L*(.023+.052*rand()))
    }
   }
 }
 function ridge(c,k,level,slope,shade,trees){
   c.fillStyle=shade
   for(let x=0;x<W;x++){
     const t=x/W,edge=Math.abs(t*2-1),n=t*9+76*k
     const y=H*(level-slope*edge+sample(n)*.112+sample(n*2.7)*.05+sample(n*6.3)*.018+sample(n*17)*.009)+rand()*2
     dot(c,x,y,1,H-y)
     if(trees>0&&rand()<.43)tree(c,x,y+1,(.12+rand()**3)*trees*(.16+.84*edge))
   }
 }
 const sx=W*(m?.095:.143),sy=H*(m?Math.max(.435,Math.min(.545,329/h)):.536),r=Math.round(Math.min(W*.04,H*.052))
 bg.fillStyle='#f48855'
 for(let i=-r;i<=r;i++){
   const dx=Math.round(Math.sqrt(r*r-i*i))
   dot(bg,sx-dx,sy+i,dx*2)
 }
 function mist(start,end,y){
  const g=bg.createLinearGradient(0,start*H,0,end*H)
  g.addColorStop(0,'#fcfcfa00');g.addColorStop(1,'#fcfcfa')
  bg.fillStyle=g;bg.fillRect(0,H*start,W,H*y)
 }
 ridge(bg,1,.815,.305,'#e8ebe7',0)
 mist(.53,.75,1)
 ridge(bg,2,.88,.3,'#d7ddd8',0)
 mist(.58,.82,1)
 ridge(bg,3,.91,.235,'#c6cfc8',H*.022)
 mist(.69,.88,1)
 ridge(bg,6,.94,.195,'#a4b2aa',H*.065)
 mist(.73,.968,1)
 ridge(fg,7,1.09,.22,'#7b8c82',H*.095)
 ridge(fg,8,1.18,.22,'#4e6056',H*.12)
 for(const side of [-1,1]){
   for(let n=0;n<Math.max(22,W/13);n++){
    const f=rand()*.22
    fg.fillStyle=n<W/40?'#415148':'#2c3b33'
    tree(fg,(side===1?1-f:f)*W,H*(1.035+f*.34),H*(.08+rand()*.235)*(1-3.1*f))
   }
 }
 // A few stepped gull silhouettes above the ridgeline.
 bg.fillStyle='#46514a'
 for(const [x,y,s] of [[.778,.47,1.2],[.805,.439,.94],[.832,.461,.78],[.857,.417,.62],[.754,.49,.6]]){
   const scale=s*Math.max(.83,W/700)
   for(let j=-6;j<=6;j++){
     const u=Math.abs(j)
     dot(bg,(m?x+.085:x)*W+j*scale,(m?y+sy/H-.452:y)*H+scale*(-.98*u+.1*u*u),scale,scale*.94)
   }
 }
}
let timer
addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(draw,120)})
draw()
})()
