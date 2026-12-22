/**
 * Pedal Rush — Worker Cloudflare + Durable Object "Room"
 *
 * Rôle : simple relais WebSocket entre UN écran principal (role=host)
 * et plusieurs smartphones (role=player). Toute la logique du jeu reste
 * sur l'écran principal ; les téléphones ne sont que des tableaux de bord.
 *
 *   /ws?room=ABCDE&role=host&key=SECRET   → écran principal
 *   /ws?room=ABCDE&role=player&pid=ID     → smartphone
 *   tout le reste                         → fichiers statiques (public/)
 */

const safeSend = (ws, data) => { try { ws.send(data); } catch (_) { /* socket fermée */ } };
const OPEN = 1;

export class Room {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    // Les "ping"/"pong" des clients sont traités sans réveiller l'objet.
    this.state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  hosts() { return this.state.getWebSockets('host').filter(w => w.readyState === OPEN); }

  toHost(obj) { const s = JSON.stringify(obj); for (const w of this.hosts()) safeSend(w, s); }

  toPlayers(obj) {
    const s = JSON.stringify(obj);
    for (const w of this.state.getWebSockets()) {
      if (this.state.getTags(w).some(t => t.startsWith('p:'))) safeSend(w, s);
    }
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('WebSocket attendu', { status: 426 });
    }
    const url = new URL(request.url);
    const role = url.searchParams.get('role');
    const [client, server] = Object.values(new WebSocketPair());

    if (role === 'host') {
      const key = (url.searchParams.get('key') || '').slice(0, 80);
      const owner = await this.state.storage.get('owner');
      const now = Date.now();
      // Un code de salle appartient au premier écran principal qui l'utilise (12 h).
      if (owner && owner.key !== key && now - owner.ts < 12 * 3600 * 1000) {
        this.state.acceptWebSocket(server, ['denied']);
        safeSend(server, JSON.stringify({ sys: 'denied' }));
        server.close(4403, 'room-taken');
        return new Response(null, { status: 101, webSocket: client });
      }
      await this.state.storage.put('owner', { key, ts: now });
      this.state.acceptWebSocket(server, ['host']);
      for (const w of this.state.getWebSockets('host')) { if (w !== server) { try { w.close(4000, 'replaced'); } catch (_) {} } }
      const pids = this.state.getWebSockets()
        .flatMap(w => this.state.getTags(w)).filter(t => t.startsWith('p:')).map(t => t.slice(2));
      safeSend(server, JSON.stringify({ sys: 'peers', pids }));
      this.toPlayers({ sys: 'host', on: true });
    } else {
      const pid = (url.searchParams.get('pid') || '').replace(/[^\w-]/g, '').slice(0, 40);
      if (!pid) return new Response('pid manquant', { status: 400 });
      for (const w of this.state.getWebSockets('p:' + pid)) { try { w.close(4001, 'replaced'); } catch (_) {} }
      this.state.acceptWebSocket(server, ['p:' + pid]);
      safeSend(server, JSON.stringify({ sys: 'host', on: this.hosts().length > 0 }));
      this.toHost({ sys: 'join', pid });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, data) {
    if (typeof data !== 'string') return;
    const tags = this.state.getTags(ws);
    if (tags.includes('host')) {
      if (data.length > 400000) return;
      let o; try { o = JSON.parse(data); } catch (_) { return; }
      const out = JSON.stringify(o.msg);
      if (o.to === '*') {
        for (const w of this.state.getWebSockets()) {
          const t = this.state.getTags(w);
          if (t.some(x => x.startsWith('p:'))) safeSend(w, out);
        }
      } else if (typeof o.to === 'string') {
        for (const w of this.state.getWebSockets('p:' + o.to)) safeSend(w, out);
      }
    } else {
      const tag = tags.find(t => t.startsWith('p:'));
      if (!tag || data.length > 4000) return;
      let m; try { m = JSON.parse(data); } catch (_) { return; }
      this.toHost({ from: tag.slice(2), msg: m });
    }
  }

  closed(ws, code) {
    const ok = Number.isInteger(code) && code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code);
    try { ws.close(ok ? code : 1000, 'bye'); } catch (_) {}
    const tags = this.state.getTags(ws);
    if (tags.includes('host')) {
      if (this.hosts().filter(w => w !== ws).length === 0) this.toPlayers({ sys: 'host', on: false });
    } else {
      const tag = tags.find(t => t.startsWith('p:'));
      if (tag) {
        const alive = this.state.getWebSockets(tag).some(w => w !== ws && w.readyState === OPEN);
        if (!alive) this.toHost({ sys: 'leave', pid: tag.slice(2) });
      }
    }
  }

  webSocketClose(ws, code) { this.closed(ws, code); }
  webSocketError(ws) { this.closed(ws, 1011); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/ws') {
      const room = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      if (!room) return new Response('room manquante', { status: 400 });
      return env.ROOM.get(env.ROOM.idFromName(room)).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
