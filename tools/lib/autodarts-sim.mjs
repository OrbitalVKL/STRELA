// Faux Board Manager d'Autodarts : /api/state et /api/version, forme 2.0 ou 2.1. Tests : port libre sur 127.0.0.1 ;
// poste/simulateur.mjs : port 3180 sur tout le réseau local (essayer Strela sans matériel).
import http from 'node:http';

const BEDS = { S: 'Single', D: 'Double', T: 'Triple' };

// 'T20' → { name, number, multiplier, bed } ; 'Bull', '25', 'Out'.
function parse(name) {
  const n = String(name).toUpperCase();
  if (n === 'BULL' || n === 'D25') return { name: 'Bull', number: 25, multiplier: 2, bed: 'Double' };
  if (n === '25') return { name: '25', number: 25, multiplier: 1, bed: 'Single' };
  if (n === 'OUT' || n === 'OUTSIDE' || n === '0') return { name: 'Outside', number: 0, multiplier: 1, bed: 'Outside' };
  const m = /^([SDT])(\d{1,2})$/.exec(n);
  if (!m) throw new Error('fléchette inconnue : ' + name);
  const mult = m[1] === 'D' ? 2 : m[1] === 'T' ? 3 : 1;
  return { name: n, number: Number(m[2]), multiplier: mult, bed: m[1] === 'S' ? 'SingleInner' : BEDS[m[1]] };
}

export async function startAutodartsSim({ shape = '2.0', version = '2.0.2', host = '127.0.0.1', port = 0 } = {}) {
  const sim = { shape, version, throws: [], event: null, status: 'Throw', takeoutOn: false, isDown: false, hits: 0 };

  function snapshot() {
    const out = sim.shape === '2.1'
      ? { connected: true, running: true, status: sim.takeoutOn ? 'takeoutInProgress' : 'throw', event: sim.event ?? 'throwDetected', takeoutInProgress: sim.takeoutOn }
      : { connected: true, running: true, status: sim.takeoutOn ? 'Takeout in progress' : 'Throw', event: sim.event ?? 'Throw detected', numThrows: sim.throws.length };
    if (sim.event === null && !sim.throws.length) delete out.event;
    if (sim.throws.length) {
      out.throws = sim.throws.map(t => {
        if (sim.shape === '2.1') {
          const o = { bed: t.bed, multiplier: t.multiplier, coordsX: t.x ?? 0, coordsY: t.y ?? 0 };
          if (t.bed === 'Outside') { o.bouncer = true; if (t.x === undefined) o.failed = true; } else { o.segmentName = t.name; o.segmentNumber = t.number; }
          return o;
        }
        return { segment: { name: t.name, number: t.number, bed: t.bed, multiplier: t.multiplier }, coords: { x: t.x ?? 0, y: t.y ?? 0 }, bouncer: t.bed === 'Outside' };
      });
    }
    return out;
  }

  const server = http.createServer((req, res) => {
    sim.hits++;
    if (sim.isDown) { req.socket.destroy(); return; }
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (req.url === '/api/state') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(sim.customState ?? snapshot())); }
    else if (req.url === '/api/version') { res.setHeader('Content-Type', 'text/plain'); res.end(sim.version); }
    else { res.statusCode = 404; res.end('introuvable'); }
  });
  await new Promise((r, j) => { server.once('error', j); server.listen(port, host, r); });
  sim.port = server.address().port;
  sim.url = `http://${host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host}:${sim.port}`;
  /** Une fléchette plantée : name 'T20', coords { x, y } au repère Autodarts (y vers le 20). */
  sim.throw = (name, coords = {}) => {
    sim.takeoutOn = false; sim.event = sim.shape === '2.1' ? 'throwDetected' : 'Throw detected';
    sim.throws.push({ ...parse(name), x: coords.x, y: coords.y });
  };
  /** Retrait des fléchettes : d'abord « en cours », puis la cible vide avec « fini ». */
  sim.takeout = (phase = 'all') => {
    if (phase === 'start' || phase === 'all') { sim.takeoutOn = true; sim.event = sim.shape === '2.1' ? 'takeoutStarted' : 'Takeout started'; }
    if (phase === 'all') { sim.takeoutOn = false; sim.throws = []; sim.event = sim.shape === '2.1' ? 'takeoutFinished' : 'Takeout finished'; }
    if (phase === 'finish') { sim.takeoutOn = false; sim.throws = []; sim.event = sim.shape === '2.1' ? 'takeoutFinished' : 'Takeout finished'; }
  };
  /** Autodarts corrige la fléchette de rang i (révision). */
  sim.revise = (i, name, coords = {}) => { sim.throws[i] = { ...parse(name), x: coords.x, y: coords.y }; };
  sim.setShape = s => { sim.shape = s; };
  sim.setState = obj => { sim.customState = obj; }; // instantané imposé (forme inconnue) ; null pour revenir
  sim.down = () => { sim.isDown = true; };
  sim.up = () => { sim.isDown = false; };
  sim.close = () => new Promise(r => { server.closeAllConnections?.(); server.close(r); });
  return sim;
}
