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
  const winterAtlas=new Image();
  winterAtlas.src='assets/platform/DB789BFE-42B6-43D6-B6CD-3270FCF7E9D7.png';
  const winterGround=[
    [64,0,668,134,85],[844,0,650,134,85],
    [62,290,657,110,350],[840,290,650,110,350],
    [58,550,660,105,609],[832,550,653,105,609]
  ];
  const winterIce=[
    [78,138,159,68],[251,141,137,63],[401,149,114,55],[526,151,87,48],
    [854,138,160,68],[1021,141,137,63],[1170,149,116,55],[1301,151,87,48],
    [78,401,159,64],[252,402,137,61],[402,405,114,55],[527,406,86,48],
    [853,401,159,64],[1022,402,137,61],[1171,405,114,55],[1295,406,88,48]
  ];
  const winterPassages=[
    [59,205,202,84],[279,205,207,84],[502,205,217,84],
    [840,205,202,84],[1057,205,205,84],[1273,205,209,84],
    [59,464,204,82],[279,464,207,82],[496,464,220,82],
    [840,464,202,82],[1057,464,205,82],[1273,464,209,82],
    [55,732,208,82],[278,732,207,82],[497,732,219,82],
    [836,732,205,82],[1056,732,206,82],[1272,732,208,82],
    [55,883,208,90],[278,883,207,90],[497,883,219,90],
    [836,883,205,90],[1056,883,206,90],[1272,883,208,90]
  ];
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
  function drawWinterIce(p){
    const [sx,sy,sw,sh]=winterIce[winterIndex(p.x,winterIce.length)];
    ctx.save();ctx.globalAlpha=.72;
    // Top of the ice sprite corresponds to the platform's collision surface.
    const height=Math.max(p.h*2.7,p.w*sh/sw);
    ctx.drawImage(winterAtlas,sx,sy,sw,sh,p.x,p.y-2,p.w,height);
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
    jump:new Audio('sound/04_jump.wav'),
    footsteps:new Audio('sound/05_snow_footsteps_loop.wav'),
    finish:new Audio('sound/06_level_complete.wav')
  };
  Object.values(sounds).forEach(audio=>{audio.preload='auto';audio.volume=.55});
  sounds.footsteps.loop=true;sounds.footsteps.volume=.28;
  let soundEnabled=window.PlatformerMusic?.isEnabled()??true,audioUnlocked=false;
  function unlockAudio(){audioUnlocked=true;window.PlatformerMusic?.unlock()}
  function playSound(name){
    if(!soundEnabled||!audioUnlocked)return;
    const audio=sounds[name];if(!audio)return;
    audio.pause();audio.currentTime=0;
    const playback=audio.play();if(playback?.catch)playback.catch(()=>{});
  }
  function stopFootsteps(){
    const audio=sounds.footsteps;
    if(!audio.paused){audio.pause();audio.currentTime=0}
  }
  function updateFootsteps(){
    const audio=sounds.footsteps;
    const shouldPlay=soundEnabled&&audioUnlocked&&gameState==='playing'&&player&&player.onGround&&Math.abs(player.vx)>25;
    if(shouldPlay&&audio.paused){const playback=audio.play();if(playback?.catch)playback.catch(()=>{})}
    else if(!shouldPlay&&!audio.paused)stopFootsteps();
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
  const sceneCrops=Array.from({length:sceneCount},(_,i)=>[i%4,Math.floor(i/4)]);
  // Pixel-art HUD atlas: the empty frames and the filled hearts/mana are parts of one image.
  const hudSheet=new Image();
  hudSheet.src='assets/hud/BF607DAB-70C1-47C1-BDE0-94C08EA2AEBD.png';
  const HUD={x:14,y:12,w:360};
  const itemsSheet=new Image();
  itemsSheet.src='assets/items/7B8BF6E9-94E4-47AA-B3D0-D08543F36B0C.png';
  let processedItems=null;
  itemsSheet.onload=()=>{
    const off=document.createElement('canvas');off.width=itemsSheet.naturalWidth;off.height=itemsSheet.naturalHeight;
    const ox=off.getContext('2d',{willReadFrequently:true});ox.drawImage(itemsSheet,0,0);
    const image=ox.getImageData(0,0,off.width,off.height),d=image.data,w=off.width,h=off.height;
    const seen=new Uint8Array(w*h),stack=[];
    const isBg=p=>d[p*4]>238&&d[p*4+1]>238&&d[p*4+2]>238;
    for(let x=0;x<w;x++){stack.push(x);stack.push((h-1)*w+x)}
    for(let y=0;y<h;y++){stack.push(y*w);stack.push(y*w+w-1)}
    while(stack.length){const p=stack.pop();if(p<0||p>=w*h||seen[p]||!isBg(p))continue;seen[p]=1;
      if(p%w)stack.push(p-1);if(p%w<w-1)stack.push(p+1);if(p>=w)stack.push(p-w);if(p<w*(h-1))stack.push(p+w)}
    for(let p=0;p<seen.length;p++)if(seen[p])d[p*4+3]=0;
    ox.putImageData(image,0,0);processedItems=off;
  };
  const backgroundSheet=new Image();
  backgroundSheet.src='assets/background/7680x4320.png?v=20261222-01';
  backgroundSheet.onload=()=>{};
  // Original character sheet is cropped at runtime; no external sprite pack is required.
  const sprite=new Image();
  sprite.src='assets/A751C689-49E6-4655-AB2D-4C4022B989CD.png';
  const frames={
    idle:[[21,57,134,243],[158,57,129,243],[295,57,129,243],[427,57,129,243]],
    run:[[576,74,152,226],[729,72,139,228],[870,74,135,230],[1009,76,135,226],[1144,76,140,225],[1286,74,143,228]],
    action:[[32,421,142,199],[186,369,143,227],[339,348,145,180],[498,381,155,221],[716,357,160,200],[903,389,156,230],[1083,440,156,181],[1257,405,146,216]],
    crouch:[[81,697,187,249],[315,713,172,233]]
  };
  let processedSprite=null;
  sprite.onload=()=>{
    const off=document.createElement('canvas');off.width=sprite.naturalWidth;off.height=sprite.naturalHeight;
    const ox=off.getContext('2d',{willReadFrequently:true});ox.drawImage(sprite,0,0);
    const image=ox.getImageData(0,0,off.width,off.height),d=image.data,w=off.width,h=off.height;
    const seen=new Uint8Array(w*h),stack=[];
    const isBg=i=>d[i*4]>238&&d[i*4+1]>238&&d[i*4+2]>238;
    for(let x=0;x<w;x++){stack.push(x);stack.push((h-1)*w+x)}
    for(let y=0;y<h;y++){stack.push(y*w);stack.push(y*w+w-1)}
    while(stack.length){const p=stack.pop();if(p<0||p>=w*h||seen[p]||!isBg(p))continue;seen[p]=1;
      if(p%w)stack.push(p-1);if(p%w<w-1)stack.push(p+1);if(p>=w)stack.push(p-w);if(p<w*(h-1))stack.push(p+w)}
    for(let i=0;i<seen.length;i++)if(seen[i])d[i*4+3]=0;
    ox.putImageData(image,0,0);processedSprite=off;
  };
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
  const maxHealth=6,maxMana=100,mana=100;
  let health=maxHealth;
  let energyDrinks=0,kinderCollected=0;
  bestCount.textContent=best;
  function reset(){
    health=maxHealth;
    player={x:spawn.x,y:spawn.y,w:30,h:52,vx:0,vy:0,onGround:false,face:1,walk:0,animTime:0};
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
  soundButton.addEventListener('click',e=>{
    unlockAudio();soundEnabled=!soundEnabled;
    window.PlatformerMusic?.setEnabled(soundEnabled);
    e.currentTarget.textContent=soundEnabled?'♫':'♪';
    e.currentTarget.setAttribute('aria-label',soundEnabled?'Выключить звук':'Включить звук');
    if(!soundEnabled)stopFootsteps();
  });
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
    const crouch=keys.crouch&&player.onGround,targetH=crouch?30:52;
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
    const oldY=player.y;player.x=Math.max(0,Math.min(world.width-player.w,player.x+player.vx*dt));
    player.y+=player.vy*dt;player.onGround=false;
    for(const p of platforms)if(player.x+player.w>p.x&&player.x<p.x+p.w&&oldY+player.h<=p.y+8&&player.y+player.h>=p.y&&player.vy>=0){player.y=p.y-player.h;player.vy=0;player.onGround=true}
    // Snowdrifts block ground movement but can be cleared with a jump.
    for(const b of jumpBlocks){
      if(overlap(player,b)){
        if(player.vy<0)continue;
        if(oldY+player.h<=b.y+10){player.y=b.y-player.h;player.vy=0;player.onGround=true}
        else if(player.x+player.w/2<b.x+b.w/2)player.x=b.x-player.w;
        else player.x=b.x+b.w;
      }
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
    if(!finishing&&player.x>=world.width-240){
      finishing=true;
      stopFootsteps();gameState='finished';
      Object.keys(keys).forEach(key=>keys[key]=false);
      try{
        if(collected>best){best=collected;localStorage.setItem('platformer-best',String(best))}
        localStorage.setItem('platformer-final-gems',String(collected));
        localStorage.setItem('platformer-final-cans',String(energyDrinks));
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
    const cellW=backgroundSheet.naturalWidth/4,cellH=backgroundSheet.naturalHeight/4;
    // Each atlas cell is 1920×1080. Draw directly into the 1920×1080
    // backing buffer in physical pixels, independent of the gameplay transform.
    // This prevents a second scaling pass and keeps adjacent districts pixel-aligned.
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.imageSmoothingEnabled=false;
    for(let i=first;i<=last;i++){
      const [col,row]=sceneCrops[i];
      const destinationX=Math.round((i*sceneWidth-world.camera)*RENDER_SCALE);
      ctx.drawImage(backgroundSheet,
        col*cellW,row*cellH,cellW,cellH,
        destinationX,0,sceneWidth*RENDER_SCALE,canvas.height);
    }
    ctx.restore();
  }
  function drawCharacter(){
    const p=player;ctx.save();ctx.translate(p.x+p.w/2,p.y+p.h);ctx.scale(p.face,1);
    let list=frames.idle,index=0;
    if(!p.onGround){list=frames.action;index=p.vy<0?1:5}
    else if(keys.crouch){list=frames.crouch;index=keys.left||keys.right?1:0}
    else if(Math.abs(p.vx)>1){list=frames.run;index=Math.floor(p.walk)%list.length}
    else{list=frames.idle;index=Math.floor(p.animTime*2)%list.length}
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
    // Dark, clearly visible pits show exactly where the ground is missing.
    const groundSegments=platforms.filter(p=>p.ground).sort((a,b)=>a.x-b.x);
    for(let i=1;i<groundSegments.length;i++){
      const prev=groundSegments[i-1],next=groundSegments[i],pitX=prev.x+prev.w,pitW=next.x-pitX;
      if(pitW<=0)continue;
      const gradient=ctx.createLinearGradient(0,455,0,H);
      gradient.addColorStop(0,'#071323');gradient.addColorStop(1,'#020812');
      ctx.fillStyle=gradient;ctx.fillRect(pitX,455,pitW,H-455);
      ctx.fillStyle='#8eb9c4';ctx.fillRect(pitX,455,3,13);ctx.fillRect(pitX+pitW-3,455,3,13);
    }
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
    gems.forEach(g=>{if(g.taken)return;ctx.save();ctx.translate(g.x,g.y+Math.sin(elapsed*3+g.phase)*5);ctx.shadowColor='#62aaff';ctx.shadowBlur=18;if(processedItems){ctx.drawImage(processedItems,500,130,650,650,-23,-23,46,46)}else{ctx.fillStyle='#c9eaff';ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(13,0);ctx.lineTo(0,16);ctx.lineTo(-13,0);ctx.closePath();ctx.fill()}ctx.restore()});
    energyCans.forEach(can=>{if(can.taken)return;ctx.save();ctx.translate(can.x+can.w/2,can.y+can.h/2+Math.sin(elapsed*3+can.phase)*4);ctx.shadowColor='#ffb52e';ctx.shadowBlur=18;if(processedItems)ctx.drawImage(processedItems,65,55,405,770,-can.w/2,-can.h/2,can.w,can.h);else{roundedRect(-12,-27,24,54,5,'#171b2a');roundedRect(-10,-25,20,6,2,'#e6a62e')}ctx.restore()});
    kinderEggs.forEach(egg=>{if(egg.taken)return;ctx.save();ctx.translate(egg.x+egg.w/2,egg.y+egg.h/2+Math.sin(elapsed*2.5+egg.phase)*4);ctx.shadowColor='#ff69d4';ctx.shadowBlur=18;if(processedItems)ctx.drawImage(processedItems,1170,55,560,760,-egg.w/2,-egg.h/2,egg.w,egg.h);else{ctx.fillStyle='#ff72d2';ctx.beginPath();ctx.ellipse(0,0,egg.w/2,egg.h/2,0,0,Math.PI*2);ctx.fill()}ctx.restore()});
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
    const sx=hudSheet.naturalWidth/1672,sy=hudSheet.naturalHeight/941;
    // Keep the HUD compact and calculate overlay positions relative to the cropped atlas panel.
    const scale=Math.min(.18,(W-24)/1305),dx=W-12-1305*scale,dy=12;
    const panelSourceX=175,panelSourceY=8;
    ctx.save();ctx.imageSmoothingEnabled=false;
    // Upper panel: portrait, six empty hearts and empty mana bar.
    ctx.drawImage(hudSheet,175*sx,8*sy,1305*sx,272*sy,dx,dy,1305*scale,272*scale);
    // Six filled hearts are sampled from the lower panel and placed over the empty slots.
    const heartSourceX=555,heartSourceY=590,heartStep=130,heartW=125,heartH=120;
    const heartDestX=555-panelSourceX,heartDestY=39-panelSourceY;
    for(let i=0;i<maxHealth;i++){
      if(i>=health)break;
      ctx.drawImage(hudSheet,(heartSourceX+i*heartStep)*sx,heartSourceY*sy,heartW*sx,heartH*sy,
        dx+heartDestX*scale+i*heartStep*scale,dy+heartDestY*scale,heartW*scale,heartH*scale);
    }
    // Mana fill is clipped to the current mana percentage inside the empty upper bar.
    const manaRatio=Math.max(0,Math.min(1,mana/maxMana));
    if(manaRatio>0){
      const mx=650,my=735,mw=765,mh=70,barX=650-panelSourceX,barY=174-panelSourceY,barW=765,barH=70;
      ctx.save();
      ctx.beginPath();ctx.rect(dx+barX*scale,dy+barY*scale,barW*scale*manaRatio,barH*scale);ctx.clip();
      ctx.drawImage(hudSheet,mx*sx,my*sy,mw*sx*manaRatio,mh*sy,
        dx+barX*scale,dy+barY*scale,barW*scale*manaRatio,barH*scale);
      ctx.restore();
    }
    // Middle row panels: Adrenaline cans, diamonds and the decorative gift item.
    ctx.drawImage(hudSheet,175*sx,288*sy,1305*sx,250*sy,dx,dy+282*scale,1305*scale,250*scale);
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold '+Math.max(10,15*scale/.24)+'px Manrope, sans-serif';
    ctx.fillStyle='#fff0fb';ctx.shadowColor='#ff3b9d';ctx.shadowBlur=7;
    const countY=dy+(282+(414-288))*scale;
    ctx.fillText(String(energyDrinks),dx+(492-panelSourceX)*scale,countY);
    ctx.fillText(String(collected),dx+(935-panelSourceX)*scale,countY);
    ctx.fillText(String(kinderCollected),dx+(1375-panelSourceX)*scale,countY);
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
      setCamera(x){world.camera=Math.max(0,Math.min(world.width-W,x))},
      snapshot(){return {version:1,...Object.fromEntries(Object.entries(groups).map(([k,a])=>[k,a.map(o=>{const c={...o};delete c.taken;return c})]))}},
      width:world.width
    };
  }
  function frame(t){const dt=Math.min((t-lastTime)/1000||0,.033);lastTime=t;update(dt);draw();requestAnimationFrame(frame)}
  reset();gameState='playing';screen.classList.add('hidden');requestAnimationFrame(frame);
})();