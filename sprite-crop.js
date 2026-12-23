(() => {
 const $=id=>document.getElementById(id);
 const c=$('cropCanvas'),ctx=c.getContext('2d');
 let img=null,rect=null,start=null,crops=[],serial=1,objectUrl=null;
 const fields=['cropX','cropY','cropW','cropH'];
 const msg=s=>$('cropStatus').textContent=s;
 function tab(sprite){
  $('levelPanel').hidden=sprite;$('spritePanel').hidden=!sprite;
  $('levelTab').classList.toggle('primary',!sprite);$('spriteTab').classList.toggle('primary',sprite);
  if(sprite)render();
 }
 $('levelTab').onclick=()=>tab(false);$('spriteTab').onclick=()=>tab(true);
 function render(){
  if(!img)return;
  c.width=img.naturalWidth;c.height=img.naturalHeight;
  const zoom=$('spriteZoom').value;
  c.style.width=zoom==='fit'?'100%':(c.width*Number(zoom))+'px';
  c.style.maxWidth=zoom==='fit'?'100%':'none';c.style.height='auto';
  ctx.drawImage(img,0,0);
  function outline(r,color){ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,c.width/600);ctx.strokeRect(r.x,r.y,r.w,r.h)}
  crops.forEach(r=>outline(r,'#54e6ac'));
  if(rect){ctx.fillStyle='rgba(255,215,60,.12)';ctx.fillRect(rect.x,rect.y,rect.w,rect.h);outline(rect,'#ffdb42')}
 }
 function sync(){fields.forEach((id,i)=>$(id).value=rect?rect[['x','y','w','h'][i]]:'')}
 function load(src){
  const next=new Image();
  next.onload=()=>{img=next;rect=null;start=null;crops=[];serial=1;$('spriteName').value='platform-01';sync();list();render();msg('Изображение '+img.naturalWidth+' × '+img.naturalHeight+' px')};
  next.onerror=()=>msg('Не удалось загрузить изображение');next.src=src;
 }
 $('loadAtlas').onclick=()=>load('assets/platform/DB789BFE-42B6-43D6-B6CD-3270FCF7E9D7.png');
 $('spriteFile').onchange=e=>{const f=e.target.files[0];if(!f)return;if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(f);load(objectUrl);e.target.value=''};
 $('spriteZoom').onchange=render;
 function point(e){const b=c.getBoundingClientRect();return {x:Math.max(0,Math.min(c.width,Math.round((e.clientX-b.left)*c.width/b.width))),y:Math.max(0,Math.min(c.height,Math.round((e.clientY-b.top)*c.height/b.height)))}}
 function select(a,b){rect={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};sync();render()}
 c.onpointerdown=e=>{if(!img)return;start=point(e);c.setPointerCapture(e.pointerId);select(start,start)};
 c.onpointermove=e=>{if(start)select(start,point(e))};
 c.onpointerup=e=>{if(start){select(start,point(e));start=null}};
 c.onpointercancel=()=>{start=null};
 function valid(r){return img&&r&&Object.values(r).every(Number.isFinite)&&r.x>=0&&r.y>=0&&r.w>0&&r.h>0&&r.x+r.w<=img.naturalWidth&&r.y+r.h<=img.naturalHeight}
 fields.forEach(()=>{});fields.forEach(id=>$(id).onchange=()=>{const r={x:Number($('cropX').value),y:Number($('cropY').value),w:Number($('cropW').value),h:Number($('cropH').value)};if(valid(r)){rect=r;render()}else{sync();msg('Выделение выходит за границы изображения')}});
 function download(r){
  const out=document.createElement('canvas');out.width=r.w;out.height=r.h;
  ctx;out.getContext('2d').drawImage(img,r.x,r.y,r.w,r.h,0,0,r.w,r.h);
  out.toBlob(blob=>{if(!blob){msg('Ошибка экспорта');return}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=r.name+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)},'image/png');
 }
 function list(){
  const el=$('cropList');el.replaceChildren();
  crops.forEach((r,i)=>{
   const card=document.createElement('div');card.style.cssText='padding:10px;border:1px solid #476078;border-radius:8px;display:flex;flex-direction:column;gap:6px';
   const thumb=document.createElement('canvas');thumb.width=r.w;thumb.height=r.h;thumb.style.cssText='width:180px;max-height:100px;object-fit:contain;background:#263546';thumb.getContext('2d').drawImage(img,r.x,r.y,r.w,r.h,0,0,r.w,r.h);card.append(thumb);
   const title=document.createElement('strong');title.textContent=r.name+' · '+r.w+'×'+r.h;card.append(title);
   const save=document.createElement('button');save.textContent='Скачать PNG';save.onclick=()=>download(r);card.append(save);
   const del=document.createElement('button');del.textContent='Удалить';del.onclick=()=>{crops.splice(i,1);list();render()};card.append(del);el.append(card);
  });
 }
 $('addCrop').onclick=()=>{if(!valid(rect)){msg('Сначала выдели область');return}
  const name=($('spriteName').value.trim().replace(/[^a-zA-Z0-9а-яА-ЯёЁ_-]+/g,'-')||'sprite-'+serial);
  if(crops.some(r=>r.name===name)){msg('Такое имя уже есть');return}
  crops.push({...rect,name});serial++;$('spriteName').value='platform-'+String(serial).padStart(2,'0');rect=null;sync();list();render();msg('Спрайт добавлен');
 };
 $('clearCrop').onclick=()=>{rect=null;sync();render()};
})();