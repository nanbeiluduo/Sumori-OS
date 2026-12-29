(async()=>{
 const repo='https://github.com/nanbeiluduo/Sumori-OS';
 const lists=document.querySelectorAll('[data-history]');
 try{
  const response=await fetch('updates/history.json',{cache:'no-store'});
  if(!response.ok)throw Error();
  const records=await response.json();
  if(!records.length||records.some(r=>!/^v\d+\.\d+\.\d+$/.test(r.version)||typeof r.summary!=='string'))throw Error();
  const latest=records[0];
  const version=document.querySelector('.version');
  if(version&&!latest.baseline){
   version.childNodes[1].nodeValue='Sumori OS '+latest.version.slice(1)+' ';
   version.querySelector('span').textContent='新版本';
   document.querySelector('.note').textContent=latest.version+'　'+latest.summary;
  }
  for(const list of lists){
   for(const item of records.slice(0,Number(list.dataset.history)||records.length)){
    const row=document.createElement('article'),v=document.createElement('b'),p=document.createElement('p'),a=document.createElement('a');
    v.textContent=item.version;p.textContent=item.summary;
    a.href=repo+(item.baseline?'/blob/main/docx/'+item.version+'.md':'/releases/tag/'+item.version);
    a.textContent='更新详情 ↗';a.setAttribute('aria-label',item.version+' 更新详情');
    row.append(v,p,a);list.append(row);
   }
  }
 }catch{
  for(const list of lists){
   const link=document.createElement('a');link.href=repo+'/releases';link.textContent='前往 GitHub 查看更新记录 ↗';list.replaceChildren(link);
  }
 }
})();
