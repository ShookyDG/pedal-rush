
/* =====================================================================
   MODE MULTI-ÉCRANS (Cloudflare) — l'écran principal reste l'arbitre.
   Chaque tableau de bord (#dash) d'un joueur humain est fabriqué ici
   dans un conteneur invisible, puis recopié (HTML) sur son téléphone.
   Les appuis du téléphone sont renvoyés ici et exécutés sur le vrai bouton.
   ===================================================================== */
const ROOMCH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genCode=()=>Array.from({length:5},()=>ROOMCH[Math.random()*ROOMCH.length|0]).join('');
const cleanName=s=>String(s||'').replace(/[<>&"'`\\]/g,'').trim().slice(0,14);
const ordn=n=>n==1?'1ᵉʳ':n+'ᵉ';
const rid=()=>(window.crypto&&crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now()).replace(/-/g,'');

function DD(p){return MP&&p&&p.human?MP.vd(p):document.querySelector('#dash')}

function createMP(){
  let code=localStorage.getItem('pr_room')||genCode();
  let hk=localStorage.getItem('pr_hk');if(!hk){hk=rid();localStorage.setItem('pr_hk',hk)}
  localStorage.setItem('pr_room',code);
  const M={code,pl:new Map(),ws:null,online:false,phase:'lobby',par:false,planDone:new Set(),onLobby:null,closing:false,timer:null,ping:null};
  const gp=r=>G&&G.ps?G.ps.find(x=>x.pid===r.pid):null;
  const rec=pid=>M.pl.get(pid);

  /* --- connexion --- */
  M.connect=()=>{
    if(M.closing)return;
    try{M.ws&&M.ws.close()}catch(_){}
    const ws=M.ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws?room=${M.code}&role=host&key=${hk}`);
    ws.onopen=()=>{M.online=true;M.changed();clearInterval(M.ping);M.ping=setInterval(()=>{try{ws.send('ping')}catch(_){}},20000)};
    ws.onmessage=e=>{if(e.data==='pong')return;let d;try{d=JSON.parse(e.data)}catch(_){return}M.onMsg(d)};
    ws.onclose=ev=>{
      M.online=false;clearInterval(M.ping);M.changed();
      if(M.closing||M.ws!==ws)return;
      if(ev.code===4403){ // code déjà pris par un autre écran principal
        M.code=genCode();localStorage.setItem('pr_room',M.code);if(M.onLobby&&MP===M&&M.phase==='lobby')s1m();
      }
      clearTimeout(M.timer);M.timer=setTimeout(M.connect,1500)};
  };
  M.close=()=>{M.closing=true;clearInterval(M.ping);clearTimeout(M.timer);try{M.ws&&M.ws.close()}catch(_){}const b=document.getElementById('offl');if(b)b.remove()};
  M.send=(pid,msg)=>{if(M.ws&&M.ws.readyState===1)M.ws.send(JSON.stringify({to:pid,msg}))};

  /* --- salle d'attente --- */
  const taken=ex=>[...M.pl.values()].filter(r=>r.ready&&r.pid!==ex).map(r=>r.color);
  M.lobbyMsg=r=>({t:'lobby',ready:r.ready,name:r.name,color:r.color,taken:taken(r.pid)});
  M.bcast=()=>{if(M.phase==='lobby')M.pl.forEach(r=>M.send(r.pid,M.lobbyMsg(r)))};
  M.changed=()=>{M.onLobby&&M.onLobby();M.offline()};
  M.kick=pid=>{M.send(pid,{t:'kicked'});M.pl.delete(pid);M.bcast();M.changed()};

  M.onMsg=d=>{
    if(d.sys==='peers')return;
    if(d.sys==='leave'){const r=rec(d.pid);if(r){r.online=false;M.changed()}return}
    if(d.sys==='join'){const r=rec(d.pid);if(r){r.online=true;M.changed()}return}
    if(!d.from)return;
    const pid=d.from,m=d.msg||{};let r=rec(pid);
    if(m.t==='hello'){
      if(!r){
        if(M.phase!=='lobby'){M.send(pid,{t:'full',m:'Une partie est déjà en cours.'});return}
        if(M.pl.size>=6){M.send(pid,{t:'full',m:'La salle est pleine (6 pilotes maximum).'});return}
        r={pid,name:cleanName(m.name),color:COL.includes(m.color)&&!taken(pid).includes(m.color)?m.color:'',ready:false,online:true,ver:0,reg:new Map(),last:null,_vd:null};
        M.pl.set(pid,r)}
      r.online=true;
      if(M.phase==='lobby'){
        if(m.name&&!r.ready)r.name=cleanName(m.name);
        if(m.color&&!r.ready&&COL.includes(m.color)&&!taken(pid).includes(m.color))r.color=m.color;
        M.bcast()}
      else if(r.last)M.send(pid,r.last);
      M.changed();return}
    if(!r)return;
    if(m.t==='map'){if(M.phase==='game'){const x=M.mapMsg(r,m.tid);if(x)M.send(pid,x)}return}
    if(m.t==='ready'&&M.phase==='lobby'){
      const n=cleanName(m.name);
      if(!n){M.send(pid,{t:'err',m:'Choisis un pseudo.'});return}
      if(!COL.includes(m.color)||taken(pid).includes(m.color)){M.send(pid,{t:'err',m:'Cette couleur est déjà prise.'});M.bcast();return}
      r.name=n;r.color=m.color;r.ready=true;M.bcast();M.changed();return}
    if(m.t==='edit'&&M.phase==='lobby'){r.ready=false;M.bcast();M.changed();return}
    if(m.t==='click'){
      if(m.v!==r.ver)return; // vue périmée : on ignore
      const f=r.reg.get(m.r);if(!f)return;
      const before=r.ver;
      try{f()}catch(e){console.error(e)}
      // si le clic n'a produit aucune nouvelle vue, on gèle le tableau de bord (évite les doubles appuis)
      setTimeout(()=>{if(r.ver===before)M.wait(r,'⏳ Action prise en compte…',true)},90)}
  };

  /* --- tableaux de bord --- */
  M.vd=p=>{
    let r=rec(p.pid);
    if(!r){r=M.ghost||(M.ghost={pid:'_',ver:0,reg:new Map(),name:p.name,ghost:true})}
    if(!r._vd){const d=document.createElement('div'),orig=d.replaceChildren.bind(d);
      d.replaceChildren=(...a)=>{orig(...a);M.pushDash(r,d)};r._vd=d}
    return r._vd};
  M.pushDash=(r,d)=>{
    const reg=new Map();let n=0;
    d.querySelectorAll('button').forEach(b=>{if(typeof b.onclick==='function'&&!b.disabled){b.dataset.r=++n;reg.set(n,b.onclick)}});
    r.reg=reg;r.ver++;
    const msg={t:'view',k:'dash',ver:r.ver,html:d.innerHTML};
    r.last=msg;if(!r.ghost)M.send(r.pid,msg);
    if(!M.par)M.hostPanel(r,d)};
  M.wait=(r,msg,withG)=>{
    const g=withG&&gp(r),d=document.createElement('div');
    if(g){d.append(bar(g,'En attente'));if(g.deck&&g.deck.length!==undefined&&g.engine!==undefined)d.append(gauges(g))}
    d.append(el('p',{className:'say',innerHTML:msg}));
    r.reg=new Map();r.ver++;
    const m={t:'view',k:'wait',ver:r.ver,html:d.innerHTML};r.last=m;M.send(r.pid,m)};
  M.inGame=()=>[...M.pl.values()].filter(r=>r.ready);
  M.waitAll=msg=>M.inGame().forEach(r=>M.wait(r,msg,false));
  M.turnWait=(p,msg)=>M.inGame().forEach(r=>{
    if(r.pid===p.pid)return;const g=gp(r);if(g&&g.done)return;
    M.wait(r,`⏳ Tour de <b>${p.name}</b>${msg?' · '+msg:''}`,true)});
  M.waitP=(p,msg)=>{const r=rec(p.pid);if(r)M.wait(r,msg,true)};
  M.finish=p=>{const r=rec(p.pid);if(r&&p.human)M.wait(r,`🏁 Vous terminez <b>${ordn(p.rank)}</b> ! Les autres roulent encore…`,false)};
  M.results=(rk,PT)=>M.inGame().forEach(r=>{const p=rk.find(x=>x.pid===r.pid);if(!p)return;
    M.wait(r,`🏁 Course terminée : vous finissez <b>${ordn(p.rank)}</b>${S.champ?` · +${PT[p.rank-1]||1} pts`:''}.<br><small>Regardez l’écran principal.</small>`,false)});

  /* --- écran principal : panneau d'état --- */
  M.hostPanel=(r,d)=>{
    const real=document.querySelector('#dash');if(!real||!d.children.length)return;
    const ch=[...d.children];let out;
    if(d.querySelector('.card.flip')){ // cartes révélées = information publique
      out=ch.map(n=>n.cloneNode(true));out.forEach(n=>n.querySelectorAll&&n.querySelectorAll('[data-r]').forEach(b=>b.removeAttribute('data-r')))}
    else{
      out=[ch[0].cloneNode(true)];const g=ch.find(n=>n.classList&&n.classList.contains('gauges'));
      if(g)out.push(g.cloneNode(true));
      out.push(el('p',{className:'say',innerHTML:`📱 <b>${r.name}</b> joue sur son téléphone…`}))}
    real.replaceChildren(...out)};
  M.planPanel=()=>{
    const real=document.querySelector('#dash');if(!real||!G)return;
    real.replaceChildren(el('h3',{textContent:'📱 Les pilotes choisissent leurs cartes'}),
      el('div',{className:'row'},...G.ps.filter(p=>p.human).map(p=>el('span',{className:'chip',innerHTML:`<i class="dot" style="background:${p.color}"></i>${p.name} ${M.planDone.has(p.id)?'✅':'🤔'}`}))),
      el('small',{className:'tag',textContent:'La course reprend quand tout le monde a validé.'}))};
  M.offline=()=>{
    let b=document.getElementById('offl');
    const off=M.phase==='game'?M.inGame().filter(r=>!r.online):[];
    if(!off.length&&M.online){if(b)b.remove();return}
    if(!b){b=el('div',{id:'offl'});document.body.append(b)}
    b.innerHTML=(M.online?'':'🟠 Connexion au serveur perdue… reconnexion<br>')+off.map(r=>`📵 <b>${r.name}</b> est déconnecté — la partie attend son retour`).join('<br>')};

  /* --- vue « Piste » privée sur le téléphone (circuit + voitures + fantôme du coup en préparation) --- */
  M.tid=0;M.trackSvg='';
  M.track=()=>{const m=document.querySelector('#map');if(!m)return;
    M.trackSvg=m.outerHTML.replace(/viewBox="[^"]*"/,`viewBox="0 0 ${W} ${H}"`);M.tid++};
  M.mapMsg=(r,tid)=>{
    const p=gp(r);if(!p||!M.trackSvg||!G||G.dead)return null;
    const q=(G.cur===p&&G.pv)||p.pvw||null,ln=p.lane?-8:8;let g='',c='';
    if(q){
      if(!q.ng){const pts=[];for(let s=p.pos;s<=q.pos;s+=.5)pts.push(pt(s,ln).slice(0,2).map(v=>v.toFixed(1)).join(','));
        g+=`<polyline points="${pts.join(' ')}" fill="none" stroke="#ffd166" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/>`;
        const[x,y,a]=pt(q.pos,ln);g+=carSVG(x,y,a,p.color,p.id,1)}
      for(const ab of q.hl||[]){const k=T.cs.find(k=>k.i==((ab%N)+N)%N);if(k){const[x,y]=pt(k.i,k.o);g+=`<circle cx="${x}" cy="${y}" r="13.5" fill="none" stroke="#ffd166" stroke-width="3" class="pls"/>`}}}
    for(const x of G.ps){if(x.done)continue;const[X,Y,A]=pt(x.vp,x.lane?-8:8);
      if(x===p)c+=`<circle cx="${X}" cy="${Y}" r="14" fill="${x.color}" opacity=".32" class="pls"/>`;
      c+=carSVG(X,Y,A,x.color,x.id,0,x.vfx||'')}
    let[cx,cy]=pt(p.vp,0),w=460;
    if(q){const[gx,gy]=pt(q.pos,0),d=Math.hypot(gx-cx,gy-cy);cx=(cx+gx)/2;cy=(cy+gy)/2;w=Math.min(W,Math.max(460,d*1.5+140))}
    const h=w*H/W,vb=[Math.max(0,Math.min(W-w,cx-w/2)),Math.max(0,Math.min(H-h,cy-h/2)),w,h].map(v=>+v.toFixed(1));
    const st=document.querySelector('#stand');
    return{t:'map',tid:M.tid,svg:tid===M.tid?undefined:M.trackSvg,W,H,gh:g,cars:c,vb,stand:st?st.innerHTML:'',pv:!!q&&!q.ng}};
  return M}

function startMulti(){
  if(MP)MP.close();
  MP=createMP();MP.connect();document.body.classList.add('mp');
  S.bots=0;S.humans=1;S.pl=[]}
function stopMulti(){
  if(MP){MP.close();MP=null}
  document.body.classList.remove('mp');S.pl=[];S.humans=1;S.bots=3}

/* ---------- Écran 0 : 1 écran ou plusieurs ---------- */
function s0(){
  if(G)G.dead=true;stopMulti();app.className='';
  app.replaceChildren(el('h2',{textContent:'🏁 Pedal Rush'}),el('small',{textContent:'Choisissez votre mode de jeu'}),
    el('div',{className:'modes'},
      el('button',{className:'mode',innerHTML:'<span>🖥</span><b>1 écran</b><small>Tout le monde joue sur cet appareil, chacun son tour (mode d’origine).</small>',onclick:()=>go(1)}),
      el('button',{className:'mode',innerHTML:'<span>📱</span><b>Plusieurs écrans</b><small>Cet écran affiche la course. Chaque joueur a son tableau de bord sur son smartphone.</small>',onclick:()=>{startMulti();go(1)}})))}

/* ---------- Salle multi-écrans (QR code + pilotes + options) ---------- */
function loadQR(cb){
  if(typeof qrcode!=='undefined')return cb(true);
  const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  s.onload=()=>cb(typeof qrcode!=='undefined');s.onerror=()=>cb(false);document.head.append(s)}
function drawQR(){
  const box=$('#qr');if(!box)return;const url=location.origin+'/play/?room='+MP.code;
  loadQR(ok=>{
    if(!ok||!document.body.contains(box)){if(!ok)box.innerHTML='<small style="line-height:1.3;color:#333">QR indisponible.<br>Ouvrez l’adresse ci-dessous.</small>';return}
    try{const q=qrcode(0,'M');q.addData(url);q.make();const n=q.getModuleCount();let d='';
      for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d+=`M${c+2},${r+2}h1v1h-1z`;
      box.innerHTML=`<svg viewBox="0 0 ${n+4} ${n+4}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`}
    catch(e){box.textContent='QR indisponible'}})}
function s1m(){
  app.className='';const M=MP;M.phase='lobby';M.bcast();
  const url=location.origin+'/play/?room='+M.code,local=/^(localhost|127\.|\[::1\])/.test(location.hostname);
  const rowM=(l,k,min,maxf)=>el('div',{className:'st'},el('span',{textContent:l}),btn('−',()=>{S[k]=Math.max(min,S[k]-1);s1m()},'',S[k]<=min),el('b',{textContent:S[k]}),btn('+',()=>{S[k]++;s1m()},'',S[k]>=maxf()));
  const tog=(k,l)=>el('div',{className:'st'},el('span',{textContent:l}),btn(S[k]?'Activé':'Désactivé',()=>{S[k]=!S[k];s1m()},S[k]?'on':''));
  S.bots=Math.min(S.bots,Math.max(0,6-Math.max(1,M.pl.size)));
  app.replaceChildren(el('h2',{textContent:'🏁 Pedal Rush · Salle multi-écrans'}),el('small',{textContent:'Étape 1/3 · Les joueurs scannent le QR code avec leur smartphone'}),
    el('div',{className:'lobby'},
      el('div',{className:'qrbox'},el('div',{id:'qr',className:'qr'}),el('div',{className:'tag',textContent:'Code de la salle'}),el('b',{className:'rc',textContent:M.code}),el('small',{textContent:url}),
        local?el('small',{className:'w',textContent:'⚠ Adresse « localhost » : les téléphones ne pourront pas se connecter. Ouvrez cette page via l’adresse du site Cloudflare ou l’IP de cet ordinateur.'}):'',
        btn('🔄 Nouveau code',()=>{localStorage.removeItem('pr_room');startMulti();go(1)})),
      el('div',{className:'lpl'},el('h3',{textContent:'Pilotes connectés'}),el('div',{id:'lpl'}),el('p',{className:'tag',id:'lst'}),el('button',{id:'gob',className:'go bigGo',textContent:'GO 🏁',disabled:true,onclick:launchM}))),
    rowM('Robots (en plus des joueurs)','bots',0,()=>Math.max(0,6-Math.max(1,M.pl.size))),
    rowM('Nombre de tours','laps',1,()=>3),
    el('div',{className:'st'},el('span',{textContent:'🔧 Module Garage (améliorations)'}),btn(S.garage||S.champ?'Activé':'Désactivé',()=>{if(!S.champ){S.garage=!S.garage;s1m()}},S.garage||S.champ?'on':'',S.champ)),
    ...(S.garage||S.champ?[el('div',{className:'row'},...[['basic','Basiques'],['adv','Avancées'],['all','Toutes']].map(([k,l])=>btn(l,()=>{S.glv=k;s1m()},S.glv==k?'on':'')))]:[]),
    el('div',{className:'st'},el('span',{textContent:'🏆 Championnat (saison)'}),btn(S.champ?'Activé':'Désactivé',()=>{S.champ=!S.champ;if(S.champ)S.garage=true;s1m()},S.champ?'on':'')),
    ...(S.champ?[rowM('Courses dans la saison','races',3,()=>5)]:[]),
    tog('sponsor','🏅 Cartes Sponsor + coin de la presse'),tog('weather','🌦 Météo + état de la piste'),tog('events','📰 Cartes Événement'),
    el('div',{className:'st'},el('span',{textContent:'💡 Guide d’aide sur l’écran principal'}),btn(S.guide?'Activé':'Désactivé',()=>{S.guide=!S.guide;applyGuide();s1m()},S.guide?'on':'')),
    el('div',{className:'row'},btn('← Mode de jeu',()=>s0())));
  M.onLobby=updLobby;updLobby();drawQR()}
function updLobby(){
  const L=$('#lpl');if(!L||!MP)return;const rs=[...MP.pl.values()];
  L.replaceChildren(...(rs.length?rs.map(r=>el('div',{className:'lp'+(r.ready?' rd':'')},
    el('i',{className:'dot',style:`background:${r.color||'#8a8f9c'}`}),el('span',{textContent:r.name||'…'}),
    el('span',{className:'ss',textContent:!r.online?'🔴 hors ligne':r.ready?'✅ Prêt':'✏ Configure son pilote…'}),
    btn('✕',()=>MP.kick(r.pid)))):[el('p',{className:'tag',textContent:'En attente de joueurs… scannez le QR code 📱'})]));
  const ok=rs.length>0&&rs.every(r=>r.ready&&r.online),g=$('#gob'),s=$('#lst');
  if(g)g.disabled=!ok;
  if(s)s.textContent=`${rs.filter(r=>r.ready).length}/${rs.length} prêt(s) · ${MP.online?'🟢 serveur connecté':'🟠 connexion au serveur…'}${rs.length&&!ok?' · GO s’active quand tout le monde est prêt (✕ pour retirer un joueur)':''}`}
function launchM(){
  const hs=[...MP.pl.values()].filter(r=>r.ready);if(!hs.length)return;
  S.bots=Math.min(S.bots,6-hs.length);S.humans=hs.length;
  S.pl=hs.map(r=>({name:r.name,color:r.color,custom:true,human:true,pid:r.pid}));
  const used=new Set(S.pl.map(q=>q.color));
  for(let i=0;i<S.bots;i++){const c=COL.find(c=>!used.has(c))||'#8a8f9c';used.add(c);S.pl.push({name:`Robot ${i+1}`,color:c,custom:true,human:false})}
  MP.phase='game';go(2)}

/* ---------- Plein écran (bouton ⛶ + touche F) ---------- */
function fsOn(){return document.fullscreenElement||document.webkitFullscreenElement}
function toggleFS(){const e=document.documentElement;
  if(fsOn())(document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else(e.requestFullscreen||e.webkitRequestFullscreen||(()=>{})).call(e)}
function fsBtn(){const b=btn('⛶',toggleFS);b.title='Plein écran (touche F)';
  const u=()=>{b.textContent=fsOn()?'🗗':'⛶'};document.addEventListener('fullscreenchange',u);document.addEventListener('webkitfullscreenchange',u);return b}
document.addEventListener('keydown',e=>{if((e.key==='f'||e.key==='F')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|TEXTAREA/.test((e.target||{}).tagName||''))toggleFS()});

/* ---------- Musique d'ambiance : Turbo Circuit (remplace la musique synthétisée) ---------- */
let MUS=null;
function musSync(){if(!MUS)return;MUS.volume=A.lv==1?.3:.45;
  if(A.mu){const r=MUS.play();if(r&&r.catch)r.catch(()=>{})}else MUS.pause()}
function mus(l){A.lv=l;if(!MUS){MUS=new Audio('/turbo-circuit.mp3');MUS.loop=true;MUS.preload='auto'}musSync()}

/* ---------- Plein écran de la carte du circuit (bouton ⛶ sur la piste) ---------- */
function toggleTrackFS(){const t=document.querySelector('#track');if(!t)return;
  if(fsOn())(document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else(t.requestFullscreen||t.webkitRequestFullscreen||(()=>{})).call(t)}
function trackFsBtn(){const b=btn('⛶ Carte plein écran',toggleTrackFS);b.className='cam fsT';b.title='Carte en plein écran (touche C)';
  const u=()=>{b.textContent=fsOn()?'🗗 Quitter':'⛶ Carte plein écran'};
  document.addEventListener('fullscreenchange',u);document.addEventListener('webkitfullscreenchange',u);return b}
document.addEventListener('keydown',e=>{if((e.key==='c'||e.key==='C')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|TEXTAREA/.test((e.target||{}).tagName||''))toggleTrackFS()});

/* Plein écran : on affiche le circuit ENTIER (sinon le mode « Suivre » en cache une partie), puis on rétablit la vue d'avant */
let prevView=null;
function trackFsSync(){
  const t=document.querySelector('#track'),on=!!t&&fsOn()===t,cb=t&&t.querySelector('.cam:not(.fsT)');
  if(typeof G==='undefined'||!G||!cb)return;
  if(on){if(prevView===null)prevView=G.view;G.view='map';cb.textContent='🎯 Suivre'}
  else if(prevView!==null){G.view=prevView;prevView=null;cb.textContent=G.view=='follow'?'🗺 Vue d’ensemble':'🎯 Suivre'}}
document.addEventListener('fullscreenchange',trackFsSync);document.addEventListener('webkitfullscreenchange',trackFsSync);
