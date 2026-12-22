// Relais local qui reproduit le protocole du Durable Object (pour tests sans Cloudflare)
const http=require('http'),fs=require('fs'),path=require('path');
const {WebSocketServer}=require('ws');
const PUB=path.resolve(__dirname,'../public');
const rooms=new Map();const R=n=>{if(!rooms.has(n))rooms.set(n,{host:null,key:null,players:new Map()});return rooms.get(n)};
const srv=http.createServer((req,res)=>{let u=new URL(req.url,'http://x').pathname;if(u.endsWith('/'))u+='index.html';
  const f=path.join(PUB,u);if(!f.startsWith(PUB)||!fs.existsSync(f)){res.writeHead(404);return res.end('nf')}
  res.writeHead(200,{'content-type':f.endsWith('.html')?'text/html; charset=utf-8':'text/plain'});fs.createReadStream(f).pipe(res)});
const wss=new WebSocketServer({noServer:true});
srv.on('upgrade',(req,sock,head)=>{const u=new URL(req.url,'http://x');if(u.pathname!=='/ws'){sock.destroy();return}
  wss.handleUpgrade(req,sock,head,ws=>{
    const room=R((u.searchParams.get('room')||'').toUpperCase()),role=u.searchParams.get('role');
    const sj=(w,o)=>{if(w&&w.readyState===1)w.send(JSON.stringify(o))};
    if(role==='host'){const key=u.searchParams.get('key');
      if(room.key&&room.key!==key){sj(ws,{sys:'denied'});ws.close(4403,'room-taken');return}
      room.key=key;if(room.host&&room.host!==ws)try{room.host.close(4000)}catch{}
      room.host=ws;sj(ws,{sys:'peers',pids:[...room.players.keys()]});room.players.forEach(p=>sj(p,{sys:'host',on:true}));
      ws.on('message',d=>{const s=d.toString();if(s==='ping')return ws.send('pong');let o;try{o=JSON.parse(s)}catch{return}
        if(o.to==='*')room.players.forEach(p=>sj(p,o.msg));else sj(room.players.get(o.to),o.msg)});
      ws.on('close',()=>{if(room.host===ws){room.host=null;room.players.forEach(p=>sj(p,{sys:'host',on:false}))}});
    }else{const pid=u.searchParams.get('pid');const old=room.players.get(pid);if(old)try{old.close(4001)}catch{}
      room.players.set(pid,ws);sj(ws,{sys:'host',on:!!room.host});sj(room.host,{sys:'join',pid});
      ws.on('message',d=>{const s=d.toString();if(s==='ping')return ws.send('pong');let m;try{m=JSON.parse(s)}catch{return}sj(room.host,{from:pid,msg:m})});
      ws.on('close',()=>{if(room.players.get(pid)===ws){room.players.delete(pid);sj(room.host,{sys:'leave',pid})}})}})});
srv.listen(8799,()=>console.log('mock up'));
