
/* ---------- Anti-veille : Wake Lock + vidéo muette de secours (NoSleep) ---------- */
const KA={wl:null,vid:null,want:false};
KA.video=()=>{
  if(KA.vid){const r=KA.vid.play();if(r&&r.catch)r.catch(()=>{});return}
  const v=document.createElement('video');
  v.setAttribute('playsinline','');v.setAttribute('muted','');v.setAttribute('loop','');v.muted=true;v.loop=true;
  v.style.cssText='position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';
  for(const[t,d]of[['video/mp4','@MP4@'],['video/webm','@WEBM@']]){const s=document.createElement('source');s.type=t;s.src='data:'+t+';base64,'+d;v.append(s)}
  document.body.append(v);KA.vid=v;const r=v.play();if(r&&r.catch)r.catch(()=>{})};
KA.on=async()=>{
  KA.want=true;
  try{
    if('wakeLock' in navigator){
      if(!KA.wl||KA.wl.released){
        KA.wl=await navigator.wakeLock.request('screen');
        KA.wl.addEventListener('release',()=>{if(KA.want&&document.visibilityState==='visible')KA.on()})}
      return}
  }catch(e){}
  KA.video()};
['pointerdown','touchend','click','keydown'].forEach(ev=>document.addEventListener(ev,()=>{if(!KA.wl||KA.wl.released||!KA.vid)KA.on()},{passive:true}));
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')KA.on()});
setInterval(()=>{if(KA.want&&document.visibilityState==='visible'&&(!('wakeLock' in navigator)||!KA.wl||KA.wl.released))KA.on()},20000);
KA.on();
