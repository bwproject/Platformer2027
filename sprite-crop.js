(() => {
 const $=id=>document.getElementById(id), c=$('cropCanvas'),ctx=c.getContext('2d');
 const key='platformer-sprite-draft', base=window.PLATFORMER_SPRITES;
 let data=JSON.parse(JSON.stringify(base)),img=null,rect=null,start=null,group='',index=0,loadId=0;
 try{const d=JSON.parse(localStorage.getItem(key));if(d&&d.sources&&d.frames)data=d}catch(e){}
 const fields=['cropX','cropY','cropW','cropH'], names=['x','y','w','h'];
 const msg=s=>$('cropStatus').textContent=s;
 function options(el,items,value){el.replaceChildren();items.forEach(([v,t])=>el.add(new Option(t,v)));if(value!==undefined)el.value=value}
 function tab(sprite){$('levelPanel').hidden=sprite;$('spritePanel').hidden=!sprite;$('levelTab').classList.toggle('primary',!sprite);$('spriteTab').classList.toggle('primary',sprite);if(sprite)render()}
 $('levelTab').onclick=()=>tab(false);$('spriteTab').onclick=()=>tab(true);
 function sources(){options($('spriteSource'),Object.keys(data.sources).map(k=>[k,k+' · '+data.sources[k]]),data.frames[group]?.source)}
 function groups(){options($('spriteGroup'),Object.keys(data.frames).map(k=>[k,k]),group)}
 function frameList(){const list=data.frames[group]?.rects||[];options($('spriteFrame'),list.map((_,i)=>[String(i),'Кадр '+(i+1)]),String(index))}
 function sync(){fields.forEach((id,i)=>$(id).value=rect?rect[i]:0);$('cropSurface').disabled=group!=='platform.ground';$('cropSurface').value=rect?.[4]??0;$('spriteName').value=group}
 function render(){
  if(!img)return;
  c.width=img.naturalWidth;c.height=img.naturalHeight;
  const z=$('spriteZoom').value;c.style.width=z==='fit'?'100%':(c.width*Number(z))+'px';c.style.maxWidth=z==='fit'?'100%':'none';c.style.height='auto';
  ctx.drawImage(img,0,0);
  function outline(r,color){ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,c.width/600);ctx.strokeRect(...r.slice(0,4))}
  for(const [k,f] of Object.entries(data.frames))if(f.source===$('spriteSource').value)f.rects.forEach((r,i)=>{if(k!==group||i!==index)outline(r,'#54e6ac')});
  if(rect){ctx.fillStyle='rgba(255,215,60,.12)';ctx.fillRect(...rect.slice(0,4));outline(rect,'#ffdb42')}
 }
 function load(src){const id=++loadId,n=new Image();n.onload=()=>{if(id!==loadId)return;img=n;render();msg('Исходник '+n.naturalWidth+' × '+n.naturalHeight+' px')};n.onerror=()=>msg('Не удалось загрузить исходник');n.src=src}
 function choose(){const f=data.frames[group];if(!f)return;index=Math.max(0,Math.min(index,f.rects.length-1));rect=f.rects[index]?.slice()||null;groups();frameList();sources();sync();load(data.sources[f.source]);}
 group=Object.keys(data.frames)[0];choose();
 $('spriteGroup').onchange=()=>{group=$('spriteGroup').value;index=0;choose()};
 $('spriteFrame').onchange=()=>{index=Number($('spriteFrame').value);rect=data.frames[group].rects[index].slice();sync();render()};
 $('loadAtlas').onclick=()=>{const src=$('spriteSource').value;const match=Object.keys(data.frames).find(k=>data.frames[k].source===src);if(match){group=match;index=0;choose()}else load(data.sources[src])};
 $('spriteZoom').onchange=render;
 function point(e){const b=c.getBoundingClientRect();return [Math.max(0,Math.min(c.width,Math.round((e.clientX-b.left)*c.width/b.width))),Math.max(0,Math.min(c.height,Math.round((e.clientY-b.top)*c.height/b.height)))]}
 function select(a,b){const surface=rect?.[4];rect=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])];if(group==='platform.ground')rect.push(Math.max(rect[1],Math.min(rect[1]+rect[3],surface??rect[1]+Math.round(rect[3]*.6))));sync();render()}
 c.onpointerdown=e=>{if(!img)return;start=point(e);c.setPointerCapture(e.pointerId);select(start,start)};
 c.onpointermove=e=>{if(start)select(start,point(e))};c.onpointerup=e=>{if(start){select(start,point(e));start=null}};c.onpointercancel=()=>start=null;
 function valid(r){return img&&r.slice(0,4).every(Number.isFinite)&&r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=img.naturalWidth&&r[1]+r[3]<=img.naturalHeight&&(r.length<5||(r[4]>=r[1]&&r[4]<r[1]+r[3]))}
 function read(){let r=fields.map(id=>Math.round(Number($(id).value)));if(group==='platform.ground')r.push(Math.round(Number($('cropSurface').value)));return r}
 fields.concat(['cropSurface']).forEach(id=>$(id).onchange=()=>{const r=read();if(valid(r)){rect=r;render()}else msg('Проверь границы выделения и линию снега')});
 $('addCrop').onclick=()=>{const r=read();if(!valid(r)){msg('Некорректная область');return}data.frames[group].rects[index]=r;rect=r;render();msg('Кадр изменён. Сохрани черновик.')};
 $('newFrame').onclick=()=>{const r=read();if(!valid(r)){msg('Сначала выдели область');return}data.frames[group].rects.push(r);index=data.frames[group].rects.length-1;rect=r;frameList();render();msg('Кадр добавлен')};
 $('clearCrop').onclick=()=>{rect=null;sync();render()};
 $('spriteFile').onchange=e=>{e.target.value='';msg('Для игры используй исходники из репозитория. Добавь новый файл в assets и укажи его путь в sprite-layout.js.')};
 $('saveSprites').onclick=()=>{try{localStorage.setItem(key,JSON.stringify(data));msg('Черновик сохранён в браузере')}catch(e){msg('Ошибка сохранения: '+e.message)}};
 $('previewSprites').onclick=()=>{try{localStorage.setItem(key,JSON.stringify(data));window.open('game.html?test&draft','_blank')}catch(e){msg(e.message)}};
 $('exportSprites').onclick=()=>{const blob=new Blob(['// Source images and crop rectangles in original pixels.\nwindow.PLATFORMER_SPRITES = '+JSON.stringify(data,null,2)+';\n'],{type:'text/javascript'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='sprite-layout.js';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);msg('Замени sprite-layout.js в репозитории')};
 $('resetSprites').onclick=()=>{if(confirm('Сбросить локальную нарезку?')){localStorage.removeItem(key);data=JSON.parse(JSON.stringify(base));group=Object.keys(data.frames)[0];index=0;choose();msg('Загружена опубликованная нарезка')}};
})();