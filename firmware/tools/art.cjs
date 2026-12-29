// Regenerate the 4-bit native atlas from the bundled demo art with node + sharp.
// Lucide icons, license in docs/demo/ui/Lucide-LICENSE.txt.
const sharp = require('sharp')
const fs = require('node:fs')
const path = require('node:path')
const demo = path.resolve(__dirname, '../../docs/demo')
const icons = JSON.parse(fs.readFileSync(demo+'/ui/icons.js','utf8').split(/\r?\n/)[0].slice(12))
const names = 'House Library ChartNoAxesColumn LayoutGrid Settings2 Search Plus ArrowRight ChevronRight UserRound Wifi Moon RefreshCw Info Timer Upload Battery BookOpen Type Power ArrowLeft X Delete Play ChevronLeft ArrowDown FileUp Clock'.split(' ')
async function build(){
  const pixels = []
  async function add(src,w,h) {
    const gray = await sharp(src,{density:192}).flatten({background:'#fff'}).resize(w,h).greyscale().raw().toBuffer()
    if(gray.length!==w*h) throw Error('unexpected image size')
    for(let i=0;i<gray.length;i+=2) pixels.push((gray[i]&240)|(gray[i+1]>>4))
  }
  await add(demo+'/art/coast.png',612,282)
  await add(demo+'/art/avatar.png',84,84)
  for(const name of names){
    if(!icons[name]) throw Error(name)
    await add(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`),40,40)
  }
  fs.writeFileSync(path.resolve(__dirname,'../resources/art.bin'),Buffer.from(pixels))
}
build().catch(e=>{console.error(e);process.exitCode=1})
