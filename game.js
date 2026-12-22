(() => {
  const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d');
  const screen=document.querySelector('#screen'),playButton=document.querySelector('#playButton');
  const title=document.querySelector('#screenTitle'),screenText=document.querySelector('#screenText');
  const coinCount=document.querySelector('#coinCount'),bestCount=document.querySelector('#bestCount');
  const progressFill=document.querySelector('#progressFill');
  const W=960,H=540,keys={left:false,right:false,crouch:false,jump:false};
  const world={width:2600,camera:0};
  const platforms=[
    {x:0,y:455,w:650,h:100},{x:720,y:455,w:430,h:100},{x:1220,y:455,w:500,h:100},{x:1790,y:455,w:810,h:100},
    {x:260,y:365,w:150,h:20},{x:510,y:310,w:150,h:20},{x:800,y:370,w:160,h:20},{x:1040,y:315,w:145,h:20},
    {x:1330,y:365,w:170,h:20},{x:1570,y:300,w:155,h:20},{x:1860,y:365,w:160,h:20},{x:2110,y:305,w:170,h:20},{x:2380,y:365,w:130,h:20}
  ];
  const spawn={x:75,y:390};
  // Original character sheet is cropped at runtime; no external sprite pack is required.
  const sprite=new Image();
  sprite.src='assets/A751C689-49E6-4655-AB2D-4C4022B989CD.png';
  const frames={
    idle:[[21,57,134,243],[158,57,129,243],[295,57,129,243],[427,57,129,243]],
    run:[[576,74,152,226],[729,72,139,228],[870,74,135,230],[1009,76,135,226],[1144,76,140,225],[1286,74,143,228]],
    action:[[32,421,142,199],[186,369,143,227],[339,348,145,180],[498,381,155,221],[716,357,160,200],[903,389,156,230],[1083,440,156,181],[1257,405,146,216]],
    crouch:[[81,697,187,249],[315,713,172,233]],
    portrait:[]
  };
  let processedSprite=null;
  sprite.onload=()=>{
    const off=document.createElement('canvas');off.width=sprite.naturalWidth;off.height=sprite.naturalHeight;
    const ox=off.getContext('2d',{willReadFrequently:true});ox.drawImage(sprite,0,0);
    const image=ox.getImageData(0,0,off.width,off.height),d=image.data,w=off.width,h=off.height;
    // Flood-fill only near-white pixels connected to the image border, preserving the white coat.
    const seen=new Uint8Array(w*h),stack=[];
    const isBg=i=>d[i*4]>238&&d[i*4+1]>238&&d[i*4+2]>238;
    for(let x=0;x<w;x++){stack.push(x);stack.push((h-1)*w+x)}
    for(let y=0;y<h;y++){stack.push(y*w);stack.push(y*w+w-1)}
    while(stack.length){const p=stack.pop();if(p<0||p>=w*h||seen[p]||!isBg(p))continue;seen[p]=1;
      if(p%w)stack.push(p-1);if(p%w<w-1)stack.push(p+1);if(p>=w)stack.push(p-w);if(p<w*(h-1))stack.push(p+w)}
    for(let i=0;i<seen.length;i++)if(seen[i])d[i*4+3]=0;
    ox.putImageData(image,0,0);processedSprite=off;
  };
  let player,gems,collected,gameState='menu',lastTime=0,elapsed=0,best=Number(localStorage.getItem('platformer-best')||0);
  bestCount.textContent=best;
  function reset(){
    player={x:spawn.x,y:spawn.y,w:30,h:52,vx:0,vy:0,onGround:false,face:1,walk:0,animTime:0};
    const positions=[[175,410],[310,320],[555,265],[765,410],[860,325],[1090,270],[1280,410],[1390,320],[1610,255],[1840,410],[1930,320],[2165,260],[2425,320]];
    gems=positions.map(([x,y],i)=>({x,y,r:10,phase:i*.7,taken:false}));
    collected=0;world.camera=0;elapsed=0;updateHud();
  }
  function updateHud(){coinCount.textContent=collected+' / '+gems.length;progressFill.style.width=(collected/gems.length*100)+'%'}
  function showScreen(mode){
    gameState=mode;screen.classList.remove('hidden');
    if(mode==='menu'){title.innerHTML='ВРЕМЯ<br><em>ПРИКЛЮЧЕНИЙ</em>';screenText.textContent='Собери все светящиеся кристаллы и доберись до финиша.';playButton.innerHTML='НАЧАТЬ ИГРУ <span>→</span>'}
    if(mode==='won'){title.innerHTML='УРОВЕНЬ<br><em>ПРОЙДЕН!</em>';screenText.textContent='Ты собрал '+collected+' из '+gems.length+' кристаллов. Отличная работа!';playButton.innerHTML='ИГРАТЬ ЕЩЁ <span>↻</span>'}
    if(mode==='paused'){title.innerHTML='ПАУЗА';screenText.textContent='Передохни немного — приключение подождёт.';playButton.innerHTML='ПРОДОЛЖИТЬ <span>→</span>'}
  }
  function start(){if(gameState==='won'||gameState==='menu')reset();gameState='playing';screen.classList.add('hidden')}
  playButton.addEventListener('click',start);
  document.querySelector('#restartButton').addEventListener('click',()=>{reset();showScreen('menu')});
  document.querySelector('#soundButton').addEventListener('click',e=>{e.currentTarget.textContent=e.currentTarget.textContent==='♫'?'♪':'♫'});
  function keyChange(e,down){
    const k=e.key.toLowerCase(),map={arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowdown:'crouch',s:'crouch',control:'crouch',' ':'jump',w:'jump',arrowup:'jump'};
    if(map[k]){keys[map[k]]=down;e.preventDefault()}
    if(k==='escape'&&down){if(gameState==='playing')showScreen('paused');else if(gameState==='paused')start()}
  }
  window.addEventListener('keydown',e=>keyChange(e,true));window.addEventListener('keyup',e=>keyChange(e,false));
  window.addEventListener('blur',()=>Object.keys(keys).forEach(k=>keys[k]=false));
  document.querySelectorAll('[data-key]').forEach(button=>{
    const key=button.dataset.key,set=(v,e)=>{keys[key]=v;e.preventDefault()};
    button.addEventListener('pointerdown',e=>{button.setPointerCapture(e.pointerId);set(true,e)});
    ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>button.addEventListener(ev,e=>set(false,e)));
  });
  function overlap(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y}
  function update(dt){
    if(gameState!=='playing')return;elapsed+=dt;
    const crouch=keys.crouch&&player.onGround,targetH=crouch?30:52;
    if(player.h!==targetH){player.y+=player.h-targetH;player.h=targetH}
    const direction=(keys.right?1:0)-(keys.left?1:0);
    player.vx=direction*(crouch?150:260);if(direction)player.face=direction;
    player.walk+=Math.abs(player.vx)*dt*.035;player.animTime+=dt;
    if(keys.jump&&player.onGround&&!crouch){player.vy=-570;player.onGround=false;keys.jump=false}
    player.vy=Math.min(player.vy+1500*dt,850);
    const oldY=player.y;player.x=Math.max(0,Math.min(world.width-player.w,player.x+player.vx*dt));
    player.y+=player.vy*dt;player.onGround=false;
    for(const p of platforms)if(player.x+player.w>p.x&&player.x<p.x+p.w&&oldY+player.h<=p.y+8&&player.y+player.h>=p.y&&player.vy>=0){player.y=p.y-player.h;player.vy=0;player.onGround=true}
    for(const gem of gems)if(!gem.taken&&overlap(player,{x:gem.x-gem.r,y:gem.y-gem.r,w:gem.r*2,h:gem.r*2})){gem.taken=true;collected++;updateHud()}
    world.camera=Math.max(0,Math.min(world.width-W,player.x-W*.38));
    if(player.y>H+300){player.x=spawn.x;player.y=spawn.y;player.vx=player.vy=0}
    if(player.x>world.width-85){if(collected>best){best=collected;localStorage.setItem('platformer-best',best);bestCount.textContent=best}showScreen('won')}
  }
  function roundedRect(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
  function drawBackground(){
    const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#1c3550');g.addColorStop(1,'#42657a');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#f4dca0';ctx.beginPath();ctx.arc(770,120,48,0,Math.PI*2);ctx.fill();
    for(let layer=0;layer<3;layer++){ctx.beginPath();ctx.moveTo(0,H);for(let x=0;x<=W+20;x+=20){const wx=x+world.camera*(.12+layer*.13),y=300+layer*55+Math.sin(wx*.006+layer)*42+Math.sin(wx*.013)*20;ctx.lineTo(x,y)}ctx.lineTo(W,H);ctx.closePath();ctx.fillStyle=['#294b5a','#244653','#1c3948'][layer];ctx.fill()}
    for(let i=0;i<36;i++){const x=((i*173-world.camera*.32)%(W+120)+W+120)%(W+120)-40,y=170+i*71%160;ctx.fillStyle='#d9edc9';ctx.globalAlpha=.12;ctx.fillRect(x,y,2,2)}ctx.globalAlpha=1;
  }
  function drawCharacter(){
    const p=player;ctx.save();ctx.translate(p.x+p.w/2,p.y+p.h);ctx.scale(p.face,1);
    let list=frames.idle,index=0;
    if(!p.onGround){list=frames.action;index=p.vy<0?1:5}
    else if(keys.crouch){list=frames.crouch;index=keys.left||keys.right?1:0}
    else if(Math.abs(p.vx)>1){list=frames.run;index=Math.floor(p.walk)%list.length}
    else{list=frames.idle;index=Math.floor(p.animTime*2)%list.length}
    if(processedSprite){
      const [sx,sy,sw,sh]=list[index];
      const scale=Math.min(78/sh,48/sw);
      const dw=sw*scale,dh=sh*scale;
      ctx.drawImage(processedSprite,sx,sy,sw,sh,-dw/2,-dh,dw,dh);
    }else{
      ctx.fillStyle='#182a37';ctx.beginPath();ctx.ellipse(0,-2,16,5,0,0,Math.PI*2);ctx.fill();
      roundedRect(-13,-45,26,40,9,'#e9a15f');ctx.fillStyle='#f2c38b';ctx.beginPath();ctx.arc(0,-55,13,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function draw(){
    ctx.clearRect(0,0,W,H);drawBackground();ctx.save();ctx.translate(-world.camera,0);
    platforms.forEach(p=>{roundedRect(p.x,p.y,p.w,p.h,7,'#243b43');roundedRect(p.x,p.y,p.w,8,4,'#a5cf83');ctx.fillStyle='#52775b';for(let x=p.x+12;x<p.x+p.w-5;x+=25)ctx.fillRect(x,p.y+15,3,5)});
    gems.forEach(g=>{if(g.taken)return;ctx.save();ctx.translate(g.x,g.y+Math.sin(elapsed*3+g.phase)*5);ctx.rotate(elapsed*.8+g.phase);ctx.shadowColor='#b9f36b';ctx.shadowBlur=22;ctx.fillStyle='#c9ff82';ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(9,0);ctx.lineTo(0,12);ctx.lineTo(-9,0);ctx.closePath();ctx.fill();ctx.restore()});
    drawCharacter();
    ctx.fillStyle='#e7f2e9';ctx.fillRect(world.width-75,310,5,145);ctx.fillStyle='#b9f36b';ctx.beginPath();ctx.moveTo(world.width-70,312);ctx.lineTo(world.width-20,326);ctx.lineTo(world.width-70,345);ctx.closePath();ctx.fill();
    ctx.restore();
  }
  function frame(t){const dt=Math.min((t-lastTime)/1000||0,.033);lastTime=t;update(dt);draw();requestAnimationFrame(frame)}
  reset();showScreen('menu');requestAnimationFrame(frame);
})();