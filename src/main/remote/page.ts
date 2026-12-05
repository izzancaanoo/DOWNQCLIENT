/**
 * Página web (móvil) del pick a distancia. Autocontenida: sin dependencias externas,
 * así funciona en una LAN sin internet. Todo texto que viene de la LCU se inserta
 * con textContent.
 */
export const REMOTE_PAGE = /* html */ `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
<meta name="theme-color" content="#070a12" />
<title>DownQ · Pick a distancia</title>
<style>
  :root{--ink:#070a12;--ink2:#0c1220;--ink3:#131c30;--gold:#e2b65c;--gold-hi:#ffe2a3;--gold-lo:#8a6a2c;--arc:#5fd4e6;--text:#e8ecf4;--muted:#8b95a9;--win:#3ad19e;--loss:#ff5d6c;--line:rgba(214,178,101,.16)}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  html,body{margin:0;background:var(--ink);color:var(--text);font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  body{min-height:100dvh;background:radial-gradient(120% 60% at 50% -10%,rgba(226,182,92,.16),transparent 60%),var(--ink)}
  .wrap{max-width:720px;margin:0 auto;padding:16px 16px calc(120px + env(safe-area-inset-bottom))}
  h1{font:600 22px/1.1 Georgia,"Times New Roman",serif;letter-spacing:.12em;margin:0;text-transform:uppercase;background:linear-gradient(180deg,var(--gold-hi),var(--gold) 55%,var(--gold-lo));-webkit-background-clip:text;background-clip:text;color:transparent}
  .eyebrow{font-size:11px;letter-spacing:.28em;text-transform:uppercase;color:var(--arc)}
  .card{background:linear-gradient(180deg,var(--ink3),var(--ink2));border:1px solid var(--line);border-radius:14px;padding:16px}
  input{width:100%;background:var(--ink);border:1px solid var(--line);border-radius:10px;color:var(--text);padding:12px 14px;font-size:16px;outline:none}
  input:focus{border-color:var(--gold)}
  label{display:block;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted);margin:14px 0 6px}
  .btn{appearance:none;border:1px solid var(--gold);background:linear-gradient(180deg,#f0cd83,var(--gold) 50%,#b88d3c);color:#1a1205;font-weight:700;letter-spacing:.16em;text-transform:uppercase;border-radius:999px;padding:14px 22px;font-size:14px;width:100%;cursor:pointer}
  .btn.ghost{background:transparent;color:var(--gold)}
  .btn.ban{background:linear-gradient(180deg,#ff8a95,var(--loss) 55%,#b83442);border-color:var(--loss);color:#1a0508}
  .btn:disabled{opacity:.35;filter:grayscale(.6)}
  .row{display:flex;gap:10px;align-items:center}
  .head{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px}
  .timer{font:600 30px/1 Georgia,serif;color:var(--gold-hi);min-width:56px;text-align:right}
  .timer.low{color:var(--loss)}
  .status{font-size:13px;color:var(--muted);margin-top:4px}
  .turn{margin:12px 0;padding:12px 14px;border-radius:12px;border:1px solid rgba(95,212,230,.35);background:rgba(95,212,230,.07);color:var(--arc);font-weight:600;letter-spacing:.08em;text-transform:uppercase;font-size:13px}
  .turn.idle{border-color:var(--line);background:transparent;color:var(--muted)}
  .teams{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
  .team{display:flex;flex-direction:column;gap:6px}
  .p{display:flex;align-items:center;gap:8px;padding:6px;border-radius:10px;background:rgba(255,255,255,.02);border:1px solid transparent;font-size:12px;min-width:0}
  .p.me{border-color:rgba(226,182,92,.45)}
  .p img,.p .ph{width:30px;height:30px;border-radius:8px;flex:none;background:var(--ink3);object-fit:cover}
  .p.hover img{opacity:.55}
  .p span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .theirs .p{flex-direction:row-reverse;text-align:right}
  .bans{display:flex;gap:4px;flex-wrap:wrap;min-height:22px}
  .bans img{width:22px;height:22px;border-radius:5px;filter:grayscale(1);opacity:.7}
  .search{position:sticky;top:0;z-index:2;padding:10px 0;background:linear-gradient(var(--ink) 75%,transparent)}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px}
  .c{position:relative;border:0;padding:0;background:none;color:var(--muted);font-size:10px;text-align:center;cursor:pointer}
  .c img{display:block;width:100%;aspect-ratio:1;border-radius:10px;border:2px solid transparent;object-fit:cover;background:var(--ink3)}
  .c.sel img{border-color:var(--gold);box-shadow:0 0 0 3px rgba(226,182,92,.25),0 0 18px rgba(226,182,92,.35)}
  .c.sel{color:var(--gold-hi)}
  .c:disabled{opacity:.25;filter:grayscale(1)}
  .c span{display:block;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .bar{position:fixed;left:0;right:0;bottom:0;padding:12px 16px calc(12px + env(safe-area-inset-bottom));background:linear-gradient(transparent,var(--ink) 30%);display:flex;gap:10px;max-width:720px;margin:0 auto}
  .toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);background:var(--ink3);border:1px solid var(--line);padding:10px 16px;border-radius:999px;font-size:13px;opacity:0;transition:opacity .25s;pointer-events:none;max-width:90vw}
  .toast.show{opacity:1}.toast.err{border-color:var(--loss);color:var(--loss)}.toast.ok{border-color:var(--win);color:var(--win)}
  .empty{text-align:center;color:var(--muted);padding:40px 10px}
  .hidden{display:none!important}
</style>
</head>
<body>
<div class="wrap">
  <section id="login" class="card" style="margin-top:12vh">
    <div class="eyebrow">DownQChallenge</div>
    <h1>Pick a distancia</h1>
    <p class="status">Introduce el PIN que aparece en DownQ Client.</p>
    <label for="name">Tu nombre</label>
    <input id="name" maxlength="24" placeholder="Capitán / Organizador" autocomplete="nickname" />
    <label for="pin">PIN</label>
    <input id="pin" inputmode="numeric" maxlength="6" placeholder="000000" autocomplete="one-time-code" />
    <div style="height:16px"></div>
    <button class="btn" id="join">Conectar</button>
    <p class="status" id="loginErr"></p>
  </section>

  <section id="app" class="hidden">
    <div class="head">
      <div><div class="eyebrow">DownQ · Remoto</div><h1 id="phase">Conectado</h1><div class="status" id="sub"></div></div>
      <div class="timer" id="timer"></div>
    </div>
    <div id="empty" class="empty">Esperando a que empiece la selección de campeones…</div>
    <div id="draft" class="hidden">
      <div class="turn idle" id="turn"></div>
      <div class="teams">
        <div class="team mine"><div class="bans" id="bansA"></div><div id="teamA"></div></div>
        <div class="team theirs"><div class="bans" id="bansB" style="justify-content:flex-end"></div><div id="teamB"></div></div>
      </div>
      <div class="search"><input id="q" placeholder="Buscar campeón…" autocomplete="off" /></div>
      <div class="grid" id="grid"></div>
    </div>
  </section>
</div>
<div class="bar hidden" id="bar">
  <button class="btn ghost" id="hoverBtn" disabled>Previsualizar</button>
  <button class="btn" id="lockBtn" disabled>Fijar</button>
</div>
<div class="toast" id="toast"></div>
<script>
(() => {
  const $ = (id) => document.getElementById(id)
  const POS = { top: 'Top', jungle: 'Jungla', middle: 'Mid', bottom: 'ADC', utility: 'Support' }
  const PHASE = { PLANNING: 'Planificación', BAN_PICK: 'Selección', FINALIZATION: 'Preparación', GAME_STARTING: 'Comenzando' }
  let ws, pin = '', champions = [], byId = new Map(), state = null, receivedAt = 0, selected = 0, query = ''
  const store = { get: (k) => { try { return localStorage.getItem(k) || '' } catch { return '' } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch {} } }
  $('name').value = store.get('dq-name'); $('pin').value = store.get('dq-pin')

  const icon = (id) => '/asset?pin=' + encodeURIComponent(pin) + '&path=' + encodeURIComponent('/lol-game-data/assets/v1/champion-icons/' + id + '.png')
  let toastT
  function toast(msg, kind) { const t = $('toast'); t.textContent = msg; t.className = 'toast show ' + (kind || ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 2200) }

  function connect() {
    pin = $('pin').value.trim(); const name = $('name').value.trim()
    if (!/^\\d{6}$/.test(pin)) { $('loginErr').textContent = 'El PIN tiene 6 cifras.'; return }
    store.set('dq-name', name); store.set('dq-pin', pin)
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://'
    ws = new WebSocket(proto + location.host + '/ws?pin=' + encodeURIComponent(pin) + '&name=' + encodeURIComponent(name))
    let opened = false
    ws.onopen = () => { opened = true; $('login').classList.add('hidden'); $('app').classList.remove('hidden') }
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.type === 'hello') { champions = m.champions; byId = new Map(champions.map((c) => [c.id, c])); renderGrid() } else if (m.type === 'state') { state = m.state; receivedAt = Date.now(); render() } else if (m.type === 'result') { if (!m.ok) toast(m.error || 'Error', 'err'); else if (m.intent === 'lock') toast('¡Fijado!', 'ok') } }
    ws.onclose = (ev) => {
      if (!opened) { $('loginErr').textContent = 'PIN incorrecto o servidor no disponible.'; return }
      $('app').classList.add('hidden'); $('bar').classList.add('hidden'); $('login').classList.remove('hidden')
      $('loginErr').textContent = ev.reason || 'Conexión cerrada.'
    }
  }
  $('join').onclick = connect
  $('pin').onkeydown = (e) => { if (e.key === 'Enter') connect() }

  function player(p, mine, hovering) {
    const el = document.createElement('div'); el.className = 'p' + (mine ? ' me' : '') + (hovering ? ' hover' : '')
    if (p.championId > 0) { const img = document.createElement('img'); img.src = icon(p.championId); img.alt = ''; el.append(img) } else { const ph = document.createElement('div'); ph.className = 'ph'; el.append(ph) }
    const s = document.createElement('span'); const champ = byId.get(p.championId)
    s.textContent = (champ ? champ.name : (POS[p.position] || '—')) + ' · ' + p.name; el.append(s); return el
  }
  function bans(el, ids) { el.replaceChildren(...ids.map((id) => { const i = document.createElement('img'); i.src = icon(id); i.alt = ''; return i })) }

  function render() {
    const has = !!state
    $('empty').classList.toggle('hidden', has); $('draft').classList.toggle('hidden', !has)
    if (!has) { $('phase').textContent = 'Conectado'; $('sub').textContent = ''; $('bar').classList.add('hidden'); return }
    $('phase').textContent = PHASE[state.phase] || state.phase
    const a = state.myAction
    const turn = $('turn')
    if (a && a.isInProgress) { turn.className = 'turn'; turn.textContent = a.type === 'ban' ? 'Tu turno · Banea un campeón' : 'Tu turno · Elige campeón' }
    else if (a) { turn.className = 'turn'; turn.textContent = 'Declara tu campeón (planificación)' }
    else { turn.className = 'turn idle'; turn.textContent = state.phase === 'FINALIZATION' ? 'Selección terminada' : 'Esperando turno…' }
    $('sub').textContent = state.myTeam.find((p) => p.cellId === state.localCellId)?.name || ''
    $('teamA').replaceChildren(...state.myTeam.map((p) => player(p, p.cellId === state.localCellId, !p.locked)))
    $('teamB').replaceChildren(...state.theirTeam.map((p) => player(p, false, !p.locked)))
    bans($('bansA'), state.bans.ally); bans($('bansB'), state.bans.enemy)
    if (a && a.championId && !selected) selected = a.championId
    $('bar').classList.toggle('hidden', !a)
    const lock = $('lockBtn'); lock.textContent = a && a.type === 'ban' ? 'Banear' : 'Fijar'; lock.classList.toggle('ban', !!a && a.type === 'ban')
    renderGrid()
  }

  function renderGrid() {
    const grid = $('grid'); if (!grid) return
    const taken = new Set(state ? state.unavailable : [])
    const q = query.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()
    const list = champions.filter((c) => !q || c.name.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().includes(q) || c.alias.toLowerCase().includes(q))
    grid.replaceChildren(...list.map((c) => {
      const b = document.createElement('button'); b.className = 'c' + (c.id === selected ? ' sel' : ''); b.disabled = taken.has(c.id)
      const img = document.createElement('img'); img.loading = 'lazy'; img.src = icon(c.id); img.alt = ''
      const s = document.createElement('span'); s.textContent = c.name
      b.append(img, s); b.onclick = () => { selected = c.id; send('hover'); renderGrid() }
      return b
    }))
    const a = state && state.myAction
    $('hoverBtn').disabled = !a || !selected
    $('lockBtn').disabled = !a || !a.isInProgress || !selected || taken.has(selected)
  }
  $('q').oninput = (e) => { query = e.target.value; renderGrid() }

  function send(type) { if (ws && ws.readyState === 1 && selected && state && state.myAction) ws.send(JSON.stringify({ type, championId: selected })) }
  $('hoverBtn').onclick = () => send('hover')
  $('lockBtn').onclick = () => send('lock')

  setInterval(() => {
    if (!state || state.timeLeftMs < 0) { $('timer').textContent = ''; return }
    const left = Math.max(0, state.timeLeftMs - (Date.now() - receivedAt))
    const s = Math.ceil(left / 1000); $('timer').textContent = s; $('timer').classList.toggle('low', s <= 10)
  }, 250)
})()
</script>
</body>
</html>`
