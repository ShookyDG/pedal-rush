import re,sys,pathlib
ROOT=pathlib.Path(__file__).resolve().parent.parent
SRC=pathlib.Path(sys.argv[1])
KA=(ROOT/'tools/keepawake.js').read_text(encoding='utf-8').replace('@MP4@',open(ROOT/'tools/ns.mp4.b64').read().strip()).replace('@WEBM@',open(ROOT/'tools/ns.webm.b64').read().strip())
h=SRC.read_text(encoding='utf-8')

def rep(old,new,cnt=1):
    global h
    n=h.count(old)
    assert n==cnt,f'attendu {cnt} occurrence(s), trouvé {n} pour: {old[:90]!r}'
    h=h.replace(old,new)

# --- méta inutile en hébergement
h=re.sub(r'<meta name="claude:search"[^>]*>\n','',h)

# --- état global
rep("let G,FIN,T,N,W=460,H=340;","let G,FIN,T,N,W=460,H=340,MP=null;")

# --- tableau de bord : conteneur propre à chaque joueur
rep("$('#dash').replaceChildren(el('div',{className:'dh'}","DD(p).replaceChildren(el('div',{className:'dh'}")
rep("const R=()=>{$('#dash').replaceChildren(bar(p,S.champ?'Atelier de saison'","const R=()=>{DD(p).replaceChildren(bar(p,S.champ?'Atelier de saison'")
rep("const R=()=>$('#dash').replaceChildren(bar(p,'Échange (dernier de la grille)')","const R=()=>DD(p).replaceChildren(bar(p,'Échange (dernier de la grille)')")

# --- jauge de rapport : par joueur (planification en parallèle)
rep("g=G.gh||p.gear;","g=(MP?p.gh:G.gh)||p.gear;")

# --- planification (en parallèle, sans aperçu fantôme public)
rep("G.cur=p;let g=p.gear,sel=[],d=1,insp=null;","if(!MP)G.cur=p;let g=p.gear,sel=[],d=1,insp=null;")
rep("G.gh=g;G.pv=cs.length?{pos:f.tgt,hl:f.hl}:null;if(f.rows.length&&cs.length)hint('corner');",
    "if(MP){p.gh=g;p.pvw=cs.length?{pos:f.tgt,hl:f.hl}:null}else{G.gh=g;G.pv=cs.length?{pos:f.tgt,hl:f.hl}:null}if(f.rows.length&&cs.length)hint('corner');")
rep("p.hand.forEach(c=>c.nw=0);G.pv=null;G.gh=0;if(g!=p.gear)","p.hand.forEach(c=>c.nw=0);G.pv=null;G.gh=0;p.gh=0;p.pvw=null;if(g!=p.gear)")
rep("  for(const p of ord)p.human?await planH(p):planB(p);\n",
    "  if(MP){MP.par=true;MP.planDone=new Set();MP.planPanel();\n   await Promise.all(ord.filter(p=>p.human).map(p=>planH(p).then(()=>{MP.planDone.add(p.id);MP.waitP(p,'✅ Coup validé. En attente des autres pilotes…');MP.planPanel()})));\n   MP.par=false;ord.filter(p=>!p.human).forEach(planB)}\n  else for(const p of ord)p.human?await planH(p):planB(p);\n")

# --- tour : les autres téléphones attendent
rep("async function turn(p,idx,ord){\n G.cur=p;","async function turn(p,idx,ord){\n G.cur=p;if(MP)MP.turnWait(p);")
rep("log(`🏁 ${p.name} termine ${p.rank}ᵉ`);if(G.ps.some","log(`🏁 ${p.name} termine ${p.rank}ᵉ`);if(MP)MP.finish(p);if(G.ps.some")

# --- atelier (garage)
rep("function pickH(p,m,r,n){return new Promise(async res=>{\n if(G.nh>1)","function pickH(p,m,r,n){return new Promise(async res=>{\n if(MP)MP.turnWait(p,'🔧 choisit une amélioration');\n if(G.nh>1)")
rep(" if(G.nh>1)await ask(p,`Dernier de la grille","if(MP)MP.turnWait(p,'🔧 échange une amélioration');\n if(G.nh>1)await ask(p,`Dernier de la grille")

# --- résultats / briefing / départ
rep("let h=`<ol>${r.map(p=>","if(MP)MP.results(r,PT);let h=`<ol>${r.map(p=>")
rep("await brief();if(G!==g0||G.dead)return;","if(MP)MP.waitAll('📋 Briefing de course<br><small>Regardez l’écran principal.</small>');await brief();if(G!==g0||G.dead)return;")
rep("hint('start');if(G.wxOn)hint('weather');if(G.spOn)hint('sponsor');mus(1);await startSeq();",
    "hint('start');if(G.wxOn)hint('weather');if(G.spOn)hint('sponsor');mus(1);if(MP)MP.waitAll('🚦 Départ imminent… tenez-vous prêt !');await startSeq();")
rep("const ps=S.pl.map((q,i)=>({id:i,human:q.human,name:q.name,","const ps=S.pl.map((q,i)=>({id:i,pid:q.pid,human:q.human,name:q.name,")
rep("G={ps,L,nh:ps.filter(p=>p.human).length,","G={ps,L,nh:MP?0:ps.filter(p=>p.human).length,")


# --- fantôme jaune : absent en multi pendant la planification (le coup reste secret)
rep("cases (fantôme jaune sur la carte)`","cases${MP?'':' (fantôme jaune sur la carte)'}`")
rep("innerHTML:TIPS[k]||''})};","innerHTML:MP?(TIPS[k]||'').replace(/ ?Le fantôme jaune montre où vous arriverez\\./,''):(TIPS[k]||'')})};")


# --- plein écran + vue piste
rep("document.body.append(el('div',{className:'snd'},gb,m,f))","document.body.append(el('div',{className:'snd'},gb,m,f,fsBtn()))")
rep("camLoop();\n}\n\nfunction camLoop","camLoop();if(MP)MP.track();\n}\n\nfunction camLoop")


# --- musique : on remplace la musique synthétisée par le MP3
import re as _re
_m=_re.search(r"function mus\(l\)\{.*?\},40\)\}\n",h,_re.S)
assert _m,'mus() introuvable'
h=h.replace(_m.group(0),"")
rep("if(A.mg)A.mg.gain.value=A.mu?.28:0});const f=btn","if(A.mg)A.mg.gain.value=A.mu?.28:0;musSync()}),f=btn") if False else None
rep("m.style.opacity=A.mu?1:.4;if(A.mg)A.mg.gain.value=A.mu?.28:0}","m.style.opacity=A.mu?1:.4;if(A.mg)A.mg.gain.value=A.mu?.28:0;musSync()}")


# --- bouton plein écran de la carte
rep("e.target.textContent=G.view=='follow'?'🗺 Vue d’ensemble':'🎯 Suivre'}}));\n camLoop();","e.target.textContent=G.view=='follow'?'🗺 Vue d’ensemble':'🎯 Suivre'}}));\n $('#track').append(trackFsBtn());\n camLoop();")

# --- astuces affichées sur l'écran principal : désactivées en multi (le guide reste dans le tableau de bord)
rep("function hint(k){if(!S.guide||","function hint(k){if(MP||!S.guide||")

# --- écrans
rep("el('div',{className:'row'},btn('Suivant : choisir le circuit →'","el('div',{className:'row'},btn('← Mode de jeu',()=>s0()),btn('Suivant : choisir le circuit →'")
rep("function s2(){\n app.replaceChildren(","function s2(){\n app.className='';if(MP)MP.waitAll('🗺 Le circuit se choisit sur l’écran principal…');\n app.replaceChildren(")
rep("el('div',{className:'row'},btn('☰ Menu',()=>go(1))));start()}","el('div',{className:'row'},btn('☰ Menu',()=>go(1))));app.className=MP?'race':'';start()}")
rep("const go=n=>{if(G)G.dead=true;mus(n==3?1:0);[s1,s2,s3][n-1]()};","const go=n=>{if(G)G.dead=true;mus(n==3?1:0);[MP?s1m:s1,s2,s3][n-1]()};")
rep("\ngo(1);\n</script>","\n"+(ROOT/'tools/host_extra.js').read_text(encoding='utf-8')+KA+"\ns0();\n</script>")

# --- CSS + lib QR
css=(ROOT/'tools/host_extra.css').read_text(encoding='utf-8')
rep("</style></head>",css+"</style></head>")
rep("<body>\n<div id=\"app\"></div>","<body>\n<div id=\"app\"></div>\n<script src=\"https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js\"></script>")
(ROOT/'public/index.html').write_text(h,encoding='utf-8')

# --- page manette : réutilise le CSS d'origine
orig=SRC.read_text(encoding='utf-8')
m=re.search(r'<style>(.*?)</style>',orig,re.S)
tpl=(ROOT/'tools/play_template.html').read_text(encoding='utf-8')
(ROOT/'public/play/index.html').write_text(tpl.replace('/*ORIGINAL_CSS*/',m.group(1)).replace('/*KEEPAWAKE*/',KA),encoding='utf-8')
print('OK',len(h),'octets (hôte)')
