(() => {
  function showFatalError(message) {
    let panel=document.querySelector('#gameFatalError');
    if(!panel){
      panel=document.createElement('pre');
      panel.id='gameFatalError';
      panel.style.cssText='position:fixed;z-index:2147483647;inset:12px;padding:18px;overflow:auto;white-space:pre-wrap;background:#260d16;color:#fff;font:14px/1.5 monospace;border:2px solid #ff647c;border-radius:12px';
      (document.body||document.documentElement).appendChild(panel);
    }
    panel.textContent='ОШИБКА ЗАПУСКА ИГРЫ\\n'+String(message);
  }
  window.addEventListener('error',event=>showFatalError(event.message||event.error||'Неизвестная ошибка JavaScript'));
  window.addEventListener('unhandledrejection',event=>showFatalError(event.reason||'Необработанная ошибка Promise'));
  const launchTest=new URLSearchParams(window.location.search).has('test');
  const launchDeadline=Date.UTC(2026,11,31,18,59,0);
  if(!launchTest&&Date.now()<launchDeadline){window.location.replace('index.html');return;}
  const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d');
  // Render into a true 1920×1080 backing buffer while retaining the existing
  // 960×540 gameplay coordinate system at an exact 2× pixel scale.
  const RENDER_SCALE=2;
  canvas.width=1920;
  canvas.height=1080;
  ctx.scale(RENDER_SCALE,RENDER_SCALE);
  const screen=document.querySelector('#screen'),playButton=document.querySelector('#playButton');
  const title=document.querySelector('#screenTitle'),screenText=document.querySelector('#screenText');
  const coinCount=document.querySelector('#coinCount'),bestCount=document.querySelector('#bestCount');
  const energyCount=document.querySelector('#energyCount');
  const eggCount=document.querySelector('#eggCount');
  const progressFill=document.querySelector('#progressFill'),levelName=document.querySelector('#levelName');
  // Winter atlas: source rectangles are in the original 1536 × 1024 PNG.
  const winterAtlas=window.PLATFORMER_PRELOADED.platforms;
  const spriteLayout=window.PLATFORMER_SPRITES;
  const spriteFrames=(key)=>spriteLayout.frames[key].rects;
  const winterGround=spriteFrames('platform.ground'),winterIce=spriteFrames('platform.ice'),winterPassages=spriteFrames('platform.crawl');
  function winterReady(){return winterAtlas.complete&&winterAtlas.naturalWidth>0}
  function winterIndex(x,n){return Math.abs(Math.floor(x/960))%n}
  function drawWinterGround(p){
    const [sx,sy,sw,sh,surface]=winterGround[winterIndex(p.x,winterGround.length)];
    const split=surface-sy;
    const body=sh-split;
    // The snow line is aligned to the collision surface; rock fills the bottom.
    ctx.drawImage(winterAtlas,sx, surface,sw,body,p.x,p.y,p.w,p.h);
    const scale=p.w/sw;
    ctx.drawImage(winterAtlas,sx,sy,sw,split,p.x,p.y-split*scale,p.w,split*scale);
  }
  // Ice sprites are trimmed to their visible top edge when the atlas is loaded.
  function platformSurface(p){
    return {x:p.x,w:p.w,y:p.y};
  }
  // Trim transparent rows above each ice sprite without changing its bottom edge.
  // Use the same rects for all ice variants, including editor-provided crops.
  if(winterReady()){
    try{
      const probe=document.createElement('canvas');
      probe.width=winterAtlas.naturalWidth;probe.height=winterAtlas.naturalHeight;
      const pc=probe.getContext('2d',{willReadFrequently:true});
      pc.drawImage(winterAtlas,0,0);
      const pixels=pc.getImageData(0,0,probe.width,probe.height).data;
      for(let i=0;i<winterIce.length;i++){
        const [x,y,w,h]=winterIce[i];let top=0;
        // Ignore isolated almost-transparent pixels.
        for(;top<h-1;top++){
          let visible=false;
          for(let dx=0;dx<w;dx++){
            if(pixels[((y+top)*probe.width+x+dx)*4+3]>32){visible=true;break}
          }
          if(visible)break;
        }
        winterIce[i]=[x,y+top,w,h-top];
      }
    }catch(e){console.warn('Не удалось обрезать прозрачный верх льда',e)}
  }
  function drawWinterIce(p){
    const [sx,sy,sw,sh]=winterIce[winterIndex(p.x,winterIce.length)];
    ctx.save();ctx.globalAlpha=.72;
    // Top of the ice sprite corresponds to the platform's collision surface.
    const height=Math.max(p.h*2.7,p.w*sh/sw);
    ctx.drawImage(winterAtlas,sx,sy,sw,sh,p.x,p.y,p.w,height);
    ctx.restore();
  }
  function drawWinterPassage(z){
    const [sx,sy,sw,sh]=winterPassages[winterIndex(z.x,winterPassages.length)];
    ctx.drawImage(winterAtlas,sx,sy,sw,sh,z.x,370,z.w,85);
  }
  const W=960,H=540,keys={left:false,right:false,crouch:false,jump:false};
  const soundButton=document.querySelector('#soundButton');
  const sounds={
    diamond:new Audio('sound/01_diamond_pickup.wav'),
    adrenaline:new Audio('sound/02_adrenaline_can.wav'),
    kinder:new Audio('sound/03_kinder_special_pickup.wav'),
    finish:new Audio('sound/06_level_complete.wav'),
    snowStep:new Audio('sound/07_snow_step.mp3'),
    iceStep:new Audio('sound/08_ice_step.mp3'),
    crawl:new Audio('sound/09_crawl.mp3'),
    jump:new Audio('sound/10_jump.mp3'),
    landSnow:new Audio('sound/11_land_snow.mp3'),
    landIce:new Audio('sound/12_land_ice.mp3'),
    landPipe:new Audio('sound/13_land_pipe.mp3'),
    fall:new Audio('sound/14_fall.mp3'),
    life:new Audio('sound/15_life_lost.mp3'),
    wind:new Audio('sound/16_snow_wind_ambience.mp3'),
    highWind:new Audio('sound/17_high_wind.mp3')
  };
  Object.values(sounds).forEach(audio=>{audio.preload='auto';audio.volume=.55});
  sounds.wind.loop=true;sounds.highWind.loop=true;
  sounds.wind.volume=.18;sounds.highWind.volume=.16;
  let soundEnabled=window.PlatformerMusic?.isEnabled()??true,audioUnlocked=false;
  let lastStep=0,stepIndex=0;
  function playSound(name){
    if(!soundEnabled||!audioUnlocked)return;
    const audio=sounds[name];if(!audio)return;
    audio.pause();audio.currentTime=0;
    const playback=audio.play();if(playback?.catch)playback.catch(()=>{});
  }
  function ambientLevel(high,active){
    for(const [audio,volume] of [[sounds.wind,active&&!high?.18*effectsLevel():0],[sounds.highWind,active&&high?.16*effectsLevel():0]]){
      audio.volume=volume;
      if(volume>0){if(audio.paused)audio.play().catch(()=>{});}
      else if(!audio.paused)audio.pause();
    }
  }
  function unlockAudio(){audioUnlocked=true;window.PlatformerMusic?.unlock()}
  function stopFootsteps(){ambientLevel(false,false);lastStep=0}
  function updateFootsteps(){
    const active=soundEnabled&&audioUnlocked&&gameState==='playing'&&player;
    if(!active){stopFootsteps();return}
    ambientLevel(player.y<160,true);
    const moving=player.onGround&&Math.abs(player.vx)>25;
    if(!moving){lastStep=0;return}
    const now=performance.now()/1000;
    if(now<lastStep)return;
    const p=platforms.find(p=>{const a=platformSurface(p);return player.x+player.w>a.x&&player.x<a.x+a.w&&Math.abs(player.y+player.h-a.y)<3});
    const kind=player.crouching?'crawl':p?.crouchRoof?'pipe':p?.ground?'snow':'ice';
    const name=kind==='crawl'?'crawl':kind==='snow'?'snowStep':'iceStep';
    sounds[name].playbackRate=stepIndex++%2?1.04:.96;
    playSound(name);
    lastStep=now+(kind==='crawl'?.42:.27)+(stepIndex%2)*.025;
  }
  function landingSound(p){
    playSound(p?.crouchRoof?'landPipe':p?.ground||p?.snowBlock?'landSnow':'landIce');
  }
  window.addEventListener('pointerdown',unlockAudio,{once:true});
  window.addEventListener('keydown',unlockAudio,{once:true});
  const sceneWidth=W,sceneCount=16;
  const world={width:sceneWidth*sceneCount,camera:0};
  const sceneNames=[
    'ИСТОРИЧЕСКИЙ ЦЕНТР','ГОРОДСКАЯ ВЫСОТКА','НОЧНОЙ ДЕЛОВОЙ КВАРТАЛ','ЛЕДОВАЯ АРЕНА',
    'ПЛОЩАДЬ У АДМИНИСТРАЦИИ','УЛИЦА ОГНЕЙ','СТАРЫЙ ГОРОД','ХРАМ НА ХОЛМЕ',
    'АКАДЕМИЧЕСКИЙ · ДЕЛОВОЙ КВАРТАЛ','КУПОЛ НАУКИ','ТЕАТРАЛЬНАЯ ПЛОЩАДЬ','НАБЕРЕЖНАЯ',
    'АКАДЕМИЧЕСКИЙ · ПАРК','АКАДЕМИЧЕСКИЙ · ЖИЛОЙ КВАРТАЛ','АКАДЕМИЧЕСКИЙ · ТОРГОВЫЙ КВАРТАЛ','НОВЫЕ ВЫСОТКИ'
  ];
  // New background atlas: 4 columns × 4 rows; all 16 frames are equal-sized.
  const sceneCrops=spriteFrames('background.scene');
  // Pixel-art HUD atlas: the empty frames and the filled hearts/mana are parts of one image.
  const hudSheet=window.PLATFORMER_PRELOADED.hud;
  const HUD={x:14,y:12,w:360};
  const itemsSheet=window.PLATFORMER_PRELOADED.items;
  let processedItems=null;
  const processItems=()=>{
    const off=document.createElement('canvas');off.width=itemsSheet.naturalWidth;off.height=itemsSheet.naturalHeight;
    const ox=off.getContext('2d',{willReadFrequently:true});ox.drawImage(itemsSheet,0,0);
    const image=ox.getImageData(0,0,off.width,off.height),d=image.data,w=off.width,h=off.height;
    const seen=new Uint8Array(w*h),stack=[];
    const isBg=p=>d[p*4]>238&&d[p*4+1]>238&&d[p*4+2]>238;
    for(let x=0;x<w;x++){stack.push(x);stack.push((h-1)*w+x)}
    for(let y=0;y<h;y++){stack.push(y*w);stack.push(y*w+w-1)}
    while(stack.length){const p=stack.pop();if(p<0||p>=w*h||seen[p]||!isBg(p))continue;seen[p]=1;
      if(p%w)stack.push(p-1);if(p%w<w-1)stack.push(p+1);if(p>=w)stack.push(p-w);if(p<w*(h-1))stack.push(p+w)}
    for(let i=0;i<seen.length;i++)if(seen[i])d[i*4+3]=0;
    ox.putImageData(image,0,0);processedItems=off;
  };
  processItems();
  const backgroundSheet=window.PLATFORMER_PRELOADED.background;
  backgroundSheet.onload=()=>{};
  const sprite=window.PLATFORMER_PRELOADED.character;
  const frames=Object.fromEntries(['idle','run','jump','crouch','crouchWalk','crouchLook','crawl','crawlUp','jumpLand','fall','fallLand'].map(k=>[k,spriteFrames('character.'+k)]));
  // The hero sheet already has transparency; use the original PNG.
  const processedSprite=sprite;
  // Snow-covered running path: each district has two deliberate gaps to jump over.
  const platforms=[];
  for(let scene=0;scene<sceneCount;scene++){
    const x=scene*sceneWidth;
    platforms.push(
      {x,y:455,w:300,h:100,ground:true},
      {x:x+390,y:455,w:260,h:100,ground:true},
      {x:x+740,y:455,w:220,h:100,ground:true}
    );
  }
  // Each district keeps its own ground challenge, while the upper route
  // climbs through the full height of the level instead of crowding the ground.
  const crouchZones=[],jumpBlocks=[],challengeNames=['ПРЫЖКИ ЧЕРЕЗ ПРОПАСТИ','ПРОХОД ТОЛЬКО ПРИСЕВ','ПРЫЖКИ ЧЕРЕЗ СУГРОБЫ','ЧЕРЕДОВАНИЕ ПЛАТФОРМ'];
  for(let scene=0;scene<sceneCount;scene++){
    const x=scene*sceneWidth,kind=scene%4;
    if(kind===1)crouchZones.push({x:x+405,w:215});
    if(kind===2)jumpBlocks.push(
      {x:x+430,y:420,w:42,h:35},{x:x+555,y:405,w:48,h:50}
    );
  }
  // The tunnel roof is also a solid platform: players can jump onto it and
  // run across the top, while the lower passage still requires crouching.
  crouchZones.forEach(z=>platforms.push({x:z.x,y:374,w:z.w,h:16,crouchRoof:true}));
  // Platforms are deliberately spread from y=390 up to y=95.
  // Consecutive ledges have jumpable height differences and enough horizontal room.
  const upperRoutePatterns=[
    [[250,390,94],[380,315,92],[510,240,94],[645,165,92],[790,95,110]],
    [[220,375,100],[355,300,92],[490,225,96],[630,150,92],[780,90,112]],
    [[260,390,96],[400,320,92],[535,245,94],[675,170,96],[820,100,100]],
    [[210,380,100],[350,305,96],[485,230,92],[625,155,100],[770,95,110]]
  ];
  for(let scene=0;scene<sceneCount;scene++){
    const x=scene*sceneWidth,route=upperRoutePatterns[scene%upperRoutePatterns.length];
    route.forEach(([offset,y,w])=>platforms.push({x:x+offset,y,w,h:16}));
    // A separate high landing gives each district a small optional detour near the top.
    const topOffset=scene%2===0?590:555;
    platforms.push({x:x+topOffset,y:75+(scene%3)*12,w:104,h:16});
  }
  const gems=[],energyCans=[],kinderEggs=[];
  // Add the remaining ledges before placing collectibles so every item can be
  // attached to the top surface of a real platform.
  for(let scene=0;scene<sceneCount;scene++){
    const x=scene*sceneWidth;
    platforms.push(
      {x:x+175,y:380,w:115,h:16},
      {x:x+485,y:335,w:150,h:18},
      {x:x+755,y:385,w:125,h:18}
    );
  }
  function placeOnPlatform(scene,targetOffset,itemW,itemH){
    const sceneStart=scene*sceneWidth,sceneEnd=sceneStart+sceneWidth;
    const targetX=sceneStart+targetOffset+itemW/2;
    // Accept any platform in this scene that can fully support the item.
    let candidates=platforms.filter(p=>
      Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.w)&&
      p.x>=sceneStart&&p.x+p.w<=sceneEnd&&p.w>=itemW+8&&
      targetX>=p.x+itemW/2+4&&targetX<=p.x+p.w-itemW/2-4
    );
    // Defensive fallback: choose the nearest ground segment in the same scene.
    // This prevents a collectible-layout mismatch from aborting the entire game.
    let platform=candidates.sort((a,b)=>
      Math.abs((a.x+a.w/2)-targetX)-Math.abs((b.x+b.w/2)-targetX)
    )[0];
    if(!platform){
      const ground=platforms.filter(p=>p.ground&&p.x>=sceneStart&&p.x+p.w<=sceneEnd)
        .sort((a,b)=>Math.abs(Math.max(a.x,Math.min(targetX,a.x+a.w))-targetX)-
                     Math.abs(Math.max(b.x,Math.min(targetX,b.x+b.w))-targetX))[0];
      if(ground){
        platform=ground;
      }else{
        // Last-resort support surface, constrained to the current scene.
        const supportX=Math.max(sceneStart+4,Math.min(targetX-itemW/2,sceneEnd-itemW-4));
        platform={x:supportX-4,y:455,w:itemW+8,h:16};
        platforms.push(platform);
      }
    }
    const itemX=Math.max(platform.x+4,Math.min(targetX-itemW/2,platform.x+platform.w-itemW-4));
    return {x:itemX,y:platform.y-itemH};
  }
  for(let scene=0;scene<sceneCount;scene++){
    [115,345,555,815].forEach((offset,i)=>{
      const pos=placeOnPlatform(scene,offset,32,32);
      gems.push({x:pos.x+16,y:pos.y+16,r:16,phase:scene*.63+i*.7,taken:false});
    });
  }
  // One Adrenaline Rush can sits inside each crouch-only passage,
  // in the narrow clearance between the tunnel roof and the floor.
  [1,5,9,13].forEach((scene,i)=>{
    const zone=crouchZones.find(z=>Math.floor(z.x/sceneWidth)===scene);
    const canW=32,canH=34,tunnelTop=416,tunnelBottom=455;
    const x=zone?zone.x+(zone.w-canW)/2:scene*sceneWidth+496;
    const y=tunnelTop+(tunnelBottom-tunnelTop-canH)/2;
    energyCans.push({x,y,w:canW,h:canH,phase:i*.9,taken:false});
  });
  // Put every Kinder egg directly on the TOPMOST ledge in its district.
  // Do not use placeOnPlatform here: its nearest-platform fallback can select
  // a lower overlapping ledge and make the egg reachable from the ground route.
  [0,2,4,6,8,10,12,14].forEach((scene,i)=>{
    const route=upperRoutePatterns[scene%upperRoutePatterns.length];
    const [offset,platformY,platformW]=route[4];
    const ledgeX=scene*sceneWidth+offset;
    const ledge=platforms.find(p=>p.x===ledgeX&&p.y===platformY&&p.w===platformW);
    if(!ledge)throw new Error('Top Kinder ledge missing in scene '+scene);
    kinderEggs.push({
      x:ledge.x+(ledge.w-54)/2,
      y:ledge.y-78,
      w:54,h:78,phase:i*.7,taken:false
    });
  });
  const editorMode=new URLSearchParams(location.search).has('build');
  const draftMode=editorMode||new URLSearchParams(location.search).has('draft');
  let layout=window.PLATFORMER_LEVEL;
  if(draftMode){try{const saved=localStorage.getItem('platformer-level-draft');if(saved)layout=JSON.parse(saved)}catch(e){console.warn(e)}}
  const groups={platforms,crouchZones,jumpBlocks,gems,energyCans,kinderEggs};
  if(layout&&layout.version===1){
    for(const [name,arr] of Object.entries(groups)){
      if(Array.isArray(layout[name])){arr.length=0;arr.push(...layout[name].map(o=>({...o,taken:false})))}
    }
  }
  // Low passages own their roof collider; rebuild it from the editable zones.
  for(let i=platforms.length-1;i>=0;i--)if(platforms[i].crouchRoof)platforms.splice(i,1);
  function syncRoofs(){
    for(let i=platforms.length-1;i>=0;i--)if(platforms[i].crouchRoof)platforms.splice(i,1);
    crouchZones.forEach(z=>platforms.push({x:z.x,y:374,w:z.w,h:16,crouchRoof:true}));
  }
  syncRoofs();
  const spawn={x:75,y:403};
  let player,collected,gameState='playing',lastTime=0,elapsed=0,best=(()=>{try{return Number(localStorage.getItem('platformer-best')||0)}catch(_){return 0}})(),finishing=false;
  const maxHealth=6,maxMana=64;
  let health=maxHealth;
  let energyDrinks=0,kinderCollected=0;
  bestCount.textContent=best;
  function reset(){
    health=maxHealth;
    player={x:spawn.x,y:spawn.y,w:30,h:52,vx:0,vy:0,onGround:false,face:1,walk:0,animTime:0,crouchLocked:false,crouching:false};
    gems.forEach(g=>g.taken=false);energyCans.forEach(c=>c.taken=false);kinderEggs.forEach(e=>e.taken=false);
    collected=0;energyDrinks=0;kinderCollected=0;world.camera=0;elapsed=0;updateHud();
  }
  function updateHud(){
    coinCount.textContent=collected+' / '+gems.length;
    if(energyCount)energyCount.textContent=energyDrinks+' / '+energyCans.length;
    if(eggCount)eggCount.textContent=kinderCollected+' / '+kinderEggs.length;
    progressFill.style.width=(collected/gems.length*100)+'%';
    const scene=Math.min(sceneCount-1,Math.floor(Math.max(0,player?player.x:0)/sceneWidth));
    levelName.textContent='ЛОКАЦИЯ '+String(scene+1).padStart(2,'0')+' · '+sceneNames[scene]+' · '+challengeNames[scene%4];
  }
  function showScreen(mode){
    stopFootsteps();gameState=mode;screen.classList.remove('hidden');
    if(mode==='lost'){title.innerHTML='УПС!<br><em>ТЫ УПАЛА</em>';screenText.textContent='Не удалось перепрыгнуть пропасть. Попробуй пройти маршрут заново — все алмазы и энергетики вернутся на свои места.';playButton.innerHTML='НАЧАТЬ ЗАНОВО <span>↻</span>'}
    if(mode==='paused'){title.innerHTML='ПАУЗА';screenText.textContent='Передохни немного — путешествие подождёт.';playButton.innerHTML='ПРОДОЛЖИТЬ <span>→</span>'}
  }
  function start(){unlockAudio();if(gameState==='lost')reset();gameState='playing';screen.classList.add('hidden')}
  playButton.addEventListener('click',start);
  document.querySelector('#restartButton').addEventListener('click',()=>{reset();gameState='playing';screen.classList.add('hidden')});
  const effectsLevel=()=>window.PlatformerMusic?.effectsVolume()??1;
  function syncAudioSettings(){
    soundEnabled=window.PlatformerMusic?.isEnabled()??true;
    for(const [name,audio] of Object.entries(sounds)){
      if(name==='wind'||name==='highWind')continue;
      audio.volume=.55*effectsLevel();
      if(!soundEnabled)audio.pause();
    }
    if(!soundEnabled)stopFootsteps();
  }
  window.addEventListener('lizarun-audio-settings',syncAudioSettings);
  syncAudioSettings();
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
    if(editorMode||gameState!=='playing')return;elapsed+=dt;
    // Once the player crouches inside a low passage, keep the low hitbox
    // until the whole character has cleared the passage horizontally.
    const insideCrouchPassage=player.onGround&&player.y+player.h>416&&player.y<455&&
      crouchZones.some(z=>player.x+player.w>z.x&&player.x<z.x+z.w);
    if(keys.crouch&&insideCrouchPassage)player.crouchLocked=true;
    if(player.crouchLocked&&!insideCrouchPassage)player.crouchLocked=false;
    const crouch=player.onGround&&(keys.crouch||player.crouchLocked);
    player.crouching=crouch;
    const targetH=crouch?30:52;
    if(player.h!==targetH){player.y+=player.h-targetH;player.h=targetH}
    const direction=(keys.right?1:0)-(keys.left?1:0);
    // Low passages reject a standing player; crouch to move through safely.
    const nextX=player.x+direction*(crouch?150:260)*dt;
    // The crouch restriction applies only where the character physically intersects
    // the low overhead beam (not to the whole vertical column of the level).
    const blockedByTunnel=crouchZones.some(z=>
      nextX+player.w>z.x&&nextX<z.x+z.w&&
      player.y+player.h>374&&player.y<416&&player.h>32
    );
    player.vx=blockedByTunnel?0:direction*(crouch?150:260);if(direction&&player.vx)player.face=direction;
    player.walk+=Math.abs(player.vx)*dt*.035;player.animTime+=dt;
    if(keys.jump&&player.onGround&&!crouch){player.vy=-570;player.onGround=false;keys.jump=false;playSound('jump')}
    player.vy=Math.min(player.vy+1500*dt,850);
    const wasGrounded=player.onGround;let landedOn=null;
    if(!wasGrounded && player.vy>0)player.fallSpeed=Math.max(player.fallSpeed||0,player.vy);
    if(player.landTimer>0)player.landTimer=Math.max(0,player.landTimer-dt);
    const oldY=player.y;player.x=Math.max(0,Math.min(world.width-player.w,player.x+player.vx*dt));
    player.y+=player.vy*dt;player.onGround=false;
    for(const p of platforms){const a=platformSurface(p);if(player.x+player.w>a.x&&player.x<a.x+a.w&&oldY+player.h<=a.y+8&&player.y+player.h>=a.y&&player.vy>=0){player.y=a.y-player.h;player.vy=0;player.onGround=true;landedOn=p}}
    // Snowdrifts block ground movement but can be cleared with a jump.
    for(const b of jumpBlocks){
      if(overlap(player,b)){
        if(player.vy<0)continue;
        if(oldY+player.h<=b.y+10){player.y=b.y-player.h;player.vy=0;player.onGround=true;landedOn={snowBlock:true}}
        else if(player.x+player.w/2<b.x+b.w/2)player.x=b.x-player.w;
        else player.x=b.x+b.w;
      }
    }
    if(!wasGrounded&&player.onGround){
      landingSound(landedOn);
      player.landKind=(player.fallSpeed||0)>650?'fallLand':'jumpLand';
      player.landTimer=player.landKind==='fallLand'?.95:.32;
      player.landDuration=player.landTimer;player.fallSpeed=0;
    }
    for(const gem of gems)if(!gem.taken&&overlap(player,{x:gem.x-gem.r,y:gem.y-gem.r,w:gem.r*2,h:gem.r*2})){gem.taken=true;collected++;playSound('diamond');updateHud()}
    for(const can of energyCans)if(!can.taken&&overlap(player,{x:can.x-8,y:can.y-8,w:can.w+16,h:can.h+16})){can.taken=true;energyDrinks++;playSound('adrenaline');updateHud()}
    for(const egg of kinderEggs){
      if(egg.taken)continue;
      // Require actual rectangle overlap: no generous vertical pickup radius.
      if(overlap(player,egg)){
        egg.taken=true;
        kinderCollected=Math.min(kinderEggs.length,kinderCollected+1);
        playSound('kinder');updateHud();
      }
    }
    updateFootsteps();
    world.camera=Math.max(0,Math.min(world.width-W,player.x-W*.38));
    updateHud();
    // Complete the run as soon as the player reaches the finish marker.
    // Keep this check before the fall handler so the finish transition always wins.
    if(!finishing&&player.x+player.w>=world.width-20){
      finishing=true;
      stopFootsteps();gameState='finished';
      Object.keys(keys).forEach(key=>keys[key]=false);
      try{
        if(collected>best){best=collected;localStorage.setItem('platformer-best',String(best))}
        localStorage.setItem('platformer-final-gems',String(collected));
        localStorage.setItem('platformer-final-cans',String(energyDrinks));
        localStorage.setItem('platformer-final-totals',JSON.stringify({gems:gems.length,cans:energyCans.length,kinder:kinderEggs.length}));
        localStorage.setItem('platformer-final-kinder',String(kinderCollected));
        sessionStorage.setItem('platformer-play-finish-sound',soundEnabled?'1':'0');
      }catch(storageError){console.warn('Не удалось сохранить статистику прохождения:',storageError)}
      const finishUrl=new URL('./finish.html',window.location.href);
      if(launchTest)finishUrl.searchParams.set('test','');
      window.location.assign(finishUrl.href);
      return;
    }
    if(player.y>H+80){
      const fallenScene=Math.max(0,Math.min(sceneCount-1,Math.floor(player.x/sceneWidth)));
      playSound('fall');playSound('life');
      health=Math.max(0,health-1);
      if(health<=0){
        // Losing all six hearts restarts the entire adventure from the first district.
        reset();
        gameState='playing';
        screen.classList.add('hidden');
      }else{
        // Keep collected items and return to the beginning of the same district.
        const checkpointX=fallenScene*sceneWidth+75;
        player={x:checkpointX,y:403,w:30,h:52,vx:0,vy:0,onGround:false,face:1,walk:0,animTime:0};
        world.camera=Math.max(0,Math.min(world.width-W,checkpointX-W*.38));
        Object.keys(keys).forEach(key=>keys[key]=false);
        updateHud();
      }
      return;
    }
  }
  function roundedRect(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
  function drawFallbackBackground(){
    const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#101d3c');g.addColorStop(1,'#42657a');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  }
  function drawBackground(){
    if(!backgroundSheet.complete||!backgroundSheet.naturalWidth){drawFallbackBackground();return}
    const first=Math.max(0,Math.floor(world.camera/sceneWidth));
    const last=Math.min(sceneCount-1,Math.floor((world.camera+W)/sceneWidth));

    // Each atlas cell is 1920×1080. Draw directly into the 1920×1080
    // backing buffer in physical pixels, independent of the gameplay transform.
    // This prevents a second scaling pass and keeps adjacent districts pixel-aligned.
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
    for(let i=first;i<=last;i++){
      const [sx,sy,sw,sh]=sceneCrops[i];
      const destinationX=Math.round((i*sceneWidth-world.camera)*RENDER_SCALE);
      ctx.drawImage(backgroundSheet,
        sx,sy,sw,sh,
        destinationX,0,sceneWidth*RENDER_SCALE,canvas.height);
    }
    ctx.restore();
  }
  function drawCharacter(){
    const p=player;ctx.save();ctx.translate(p.x+p.w/2,p.y+p.h);ctx.scale(p.face,1);
    let list=frames.idle,index=0;
    const cycle=(arr,rate)=>Math.floor(p.animTime*rate)%arr.length;
    if(!p.onGround){
      list=p.vy<0?frames.jump:frames.fall;
      index=p.vy<0?Math.min(list.length-1,Math.floor(Math.max(0,570+p.vy)/160)):Math.min(list.length-1,Math.floor(Math.max(0,p.vy)/180));
    }else if(p.landTimer>0){
      list=frames[p.landKind]||frames.jumpLand;
      index=Math.min(list.length-1,Math.floor((1-p.landTimer/p.landDuration)*list.length));
    }else if(p.crouching){
      list=Math.abs(p.vx)>1?frames.crouchWalk:(Math.floor(p.animTime*.35)%3===2?frames.crouchLook:frames.crouch);
      index=cycle(list,Math.abs(p.vx)>1?9:2);
    }else if(Math.abs(p.vx)>1){list=frames.run;index=Math.floor(p.walk)%list.length}
    else{index=cycle(list,2)}
    if(processedSprite){
      const [sx,sy,sw,sh]=list[index],scale=Math.min(78/sh,48/sw),dw=sw*scale,dh=sh*scale;
      ctx.drawImage(processedSprite,sx,sy,sw,sh,-dw/2,-dh,dw,dh);
    }else{
      ctx.fillStyle='#182a37';ctx.beginPath();ctx.ellipse(0,-2,16,5,0,0,Math.PI*2);ctx.fill();
      roundedRect(-13,-45,26,40,9,'#e9a15f');ctx.fillStyle='#f2c38b';ctx.beginPath();ctx.arc(0,-55,13,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function draw(){
    ctx.clearRect(0,0,W,H);drawBackground();ctx.save();ctx.translate(-world.camera,0);
    // Gaps remain transparent: the district background is visible through them.
    platforms.forEach(p=>{
      if(winterReady()){if(p.crouchRoof)return;if(p.ground)drawWinterGround(p);else drawWinterIce(p);return;}
      if(p.ground){
        // Keep the snowy floor readable while allowing the district artwork to remain visible through it.
        ctx.fillStyle='rgba(23,45,58,.68)';ctx.fillRect(p.x,p.y,p.w,p.h);
        ctx.fillStyle='rgba(69,97,106,.58)';ctx.fillRect(p.x,p.y+9,p.w,p.h-9);
        ctx.fillStyle='rgba(217,240,231,.88)';ctx.fillRect(p.x,p.y,p.w,7);
        ctx.fillStyle='rgba(165,207,131,.82)';ctx.fillRect(p.x,p.y+7,p.w,4);
        ctx.fillStyle='rgba(255,255,255,.55)';
        ctx.fillRect(p.x+8,p.y+1,Math.max(0,p.w-16),1);
      }else{
        // Elevated platforms are translucent reinforced glass; ground stays solid and opaque.
        ctx.save();
        ctx.shadowColor='rgba(120,220,255,.32)';ctx.shadowBlur=10;
        const glass=ctx.createLinearGradient(p.x,p.y,p.x,p.y+p.h);
        glass.addColorStop(0,'rgba(188,235,247,.46)');
        glass.addColorStop(.55,'rgba(91,165,190,.25)');
        glass.addColorStop(1,'rgba(28,74,101,.38)');
        roundedRect(p.x,p.y,p.w,p.h,7,glass);
        ctx.lineWidth=2;ctx.strokeStyle='rgba(220,250,255,.88)';
        ctx.beginPath();ctx.roundRect(p.x+1,p.y+1,p.w-2,p.h-2,6);ctx.stroke();
        ctx.fillStyle='rgba(244,255,255,.9)';ctx.fillRect(p.x+8,p.y+2,Math.max(0,p.w-16),2);
        ctx.strokeStyle='rgba(125,215,240,.55)';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(p.x+10,p.y+p.h-3);ctx.lineTo(p.x+p.w-10,p.y+p.h-3);ctx.stroke();
        ctx.restore();
      }
    });
    // High-contrast low tunnel: the overhead beam and side supports make the crouch-only passage obvious.
    crouchZones.forEach(z=>{
      if(winterReady()){drawWinterPassage(z);return;}
      ctx.save();
      ctx.fillStyle='rgba(8,24,39,.28)';ctx.fillRect(z.x,415,z.w,40);
      roundedRect(z.x,374,z.w,42,8,'#243b43');
      roundedRect(z.x+5,379,z.w-10,7,3,'#d9f0e7');
      roundedRect(z.x,410,15,45,4,'#7896a0');
      roundedRect(z.x+z.w-15,410,15,45,4,'#7896a0');
      ctx.fillStyle='#f4d36a';ctx.font='bold 15px Manrope, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText('ПРИСЕСТЬ',z.x+z.w/2,397);
      ctx.restore();
    });
    jumpBlocks.forEach(b=>{
      if(winterReady()){drawWinterIce(b);return;}
      roundedRect(b.x,b.y,b.w,b.h,8,'#e8f4ed');
      roundedRect(b.x+4,b.y+5,b.w-8,8,4,'#b9d9cf');
    });
    gems.forEach(g=>{if(g.taken)return;ctx.save();ctx.translate(g.x,g.y+Math.sin(elapsed*3+g.phase)*5);ctx.shadowColor='#62aaff';ctx.shadowBlur=18;if(processedItems){ctx.drawImage(processedItems,...spriteFrames('item.diamond')[0],-23,-23,46,46)}else{ctx.fillStyle='#c9eaff';ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(13,0);ctx.lineTo(0,16);ctx.lineTo(-13,0);ctx.closePath();ctx.fill()}ctx.restore()});
    energyCans.forEach(can=>{if(can.taken)return;ctx.save();ctx.translate(can.x+can.w/2,can.y+can.h/2+Math.sin(elapsed*3+can.phase)*4);ctx.shadowColor='#ffb52e';ctx.shadowBlur=18;if(processedItems)ctx.drawImage(processedItems,...spriteFrames('item.adrenaline')[0],-can.w/2,-can.h/2,can.w,can.h);else{roundedRect(-12,-27,24,54,5,'#171b2a');roundedRect(-10,-25,20,6,2,'#e6a62e')}ctx.restore()});
    kinderEggs.forEach(egg=>{if(egg.taken)return;ctx.save();ctx.translate(egg.x+egg.w/2,egg.y+egg.h/2+Math.sin(elapsed*2.5+egg.phase)*4);ctx.shadowColor='#ff69d4';ctx.shadowBlur=18;if(processedItems)ctx.drawImage(processedItems,...spriteFrames('item.kinder')[0],-egg.w/2,-egg.h/2,egg.w,egg.h);else{ctx.fillStyle='#ff72d2';ctx.beginPath();ctx.ellipse(0,0,egg.w/2,egg.h/2,0,0,Math.PI*2);ctx.fill()}ctx.restore()});
    drawCharacter();
    ctx.fillStyle='#e7f2e9';ctx.fillRect(world.width-75,310,5,145);ctx.fillStyle='#b9f36b';ctx.beginPath();ctx.moveTo(world.width-70,312);ctx.lineTo(world.width-20,326);ctx.lineTo(world.width-70,345);ctx.closePath();ctx.fill();
    ctx.restore();
    if(editorMode && window.PlatformerEditor){
      const ed=window.PlatformerEditor;
      ctx.save();ctx.translate(-world.camera,0);
      for(const [name,arr] of Object.entries(groups)){
        arr.forEach((o,i)=>{
          if(o.crouchRoof)return;
          const b=editorBounds(name,o);
          ctx.strokeStyle=ed.selected?.name===name&&ed.selected?.index===i?'#ffdf55':'#62f4ff';
          ctx.lineWidth=2;ctx.strokeRect(b.x,b.y,b.w,b.h);
        });
      }
      ctx.restore();
    } else drawHudOverlay();
  }
  // Draw the new HUD atlas: upper half is the empty frame, lower half supplies fills.
  function drawHudOverlay(){
    if(!hudSheet.complete||!hudSheet.naturalWidth)return;
    const [panel,stats]=spriteFrames('hud.panel'),hearts=spriteFrames('hud.heart'),manaFrame=spriteFrames('hud.mana')[0];
    // Keep the HUD compact and calculate overlay positions relative to the cropped atlas panel.
    const [panelSourceX,panelSourceY,panelW,panelH]=panel;
    const scale=Math.min(.18,(W-24)/panelW),dx=W-12-panelW*scale,dy=12;
    ctx.save();ctx.imageSmoothingEnabled=false;
    // Upper panel: portrait, six empty hearts and empty mana bar.
    ctx.drawImage(hudSheet,...panel,dx,dy,panelW*scale,panelH*scale);
    // Six filled hearts are sampled from the lower panel and placed over the empty slots.
    const heartStep=120,heartW=115,heartH=110;
    const heartDestX=510-panelSourceX,heartDestY=30-panelSourceY;
    for(let i=0;i<maxHealth;i++){
      if(i>=health)break;
      ctx.drawImage(hudSheet,...(hearts[i]||hearts[0]),
        dx+heartDestX*scale+i*heartStep*scale,dy+heartDestY*scale,heartW*scale,heartH*scale);
    }
    // Mana fill is clipped to the current mana percentage inside the empty upper bar.
    const mana=Math.min(maxMana,Math.max(0,collected));
    const manaRatio=mana/maxMana;
    if(manaRatio>0){
      const [mx,my,mw,mh]=manaFrame,barX=620-panelSourceX,barY=165-panelSourceY,barW=680,barH=38;
      ctx.save();
      ctx.beginPath();ctx.rect(dx+barX*scale,dy+barY*scale,barW*scale*manaRatio,barH*scale);ctx.clip();
      ctx.drawImage(hudSheet,mx,my,mw*manaRatio,mh,
        dx+barX*scale,dy+barY*scale,barW*scale*manaRatio,barH*scale);
      ctx.restore();
    }
    // Middle row panels: Adrenaline cans, diamonds and the decorative gift item.
    ctx.drawImage(hudSheet,...stats,dx,dy+(stats[1]-panelSourceY)*scale,stats[2]*scale,stats[3]*scale);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold '+Math.round(58*scale)+'px Manrope, sans-serif';
    ctx.fillStyle='#fff0fb';ctx.shadowColor='#ff3b9d';ctx.shadowBlur=2;
    const countY=dy+(stats[1]-panelSourceY+stats[3]/2)*scale;
    ctx.fillText(String(energyDrinks),dx+(455-panelSourceX)*scale,countY);
    ctx.fillText(String(collected),dx+(870-panelSourceX)*scale,countY);
    ctx.fillText(String(kinderCollected),dx+(1285-panelSourceX)*scale,countY);
    ctx.restore();
  }
  function editorBounds(name,o){
    if(name==='gems')return {x:o.x-o.r,y:o.y-o.r,w:o.r*2,h:o.r*2};
    if(name==='crouchZones')return {x:o.x,y:374,w:o.w,h:42};
    return {x:o.x,y:o.y,w:o.w,h:o.h};
  }
  if(editorMode){
    window.PlatformerEditor={
      groups,selected:null,bounds:editorBounds,syncRoofs,
      get camera(){return world.camera},
      setCamera(x){world.camera=Math.max(0,Math.min(world.width-W,Number(x)||0));draw();return world.camera},
      get sceneWidth(){return sceneWidth},
      get sceneCount(){return sceneCount},
      snapshot(){return {version:1,...Object.fromEntries(Object.entries(groups).map(([k,a])=>[k,a.map(o=>{const c={...o};delete c.taken;return c})]))}},
      width:world.width
    };
  }
  function frame(t){const dt=Math.min((t-lastTime)/1000||0,.033);lastTime=t;update(dt);draw();requestAnimationFrame(frame)}
  reset();gameState='playing';screen.classList.add('hidden');requestAnimationFrame(frame);
})();