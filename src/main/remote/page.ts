/**
 * Página web (móvil) del pick a distancia. Autocontenida: sin dependencias externas, así
 * funciona en una LAN sin internet. Todo texto que viene de la LCU se inserta con textContent.
 */
export const REMOTE_PAGE = /* html */ `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no" />
<meta name="theme-color" content="#060912" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<title>DownQ · Remoto</title>
<style>
:root{--ink:#060912;--ink2:#0b1120;--ink3:#121b2f;--ink4:#1a2540;--gold:#e2b65c;--gold-hi:#ffe2a3;--gold-lo:#8a6a2c;--arc:#5fd4e6;--text:#e8ecf4;--muted:#8792a8;--win:#3ad19e;--loss:#ff5d6c;--line:rgba(214,178,101,.18);--soft:rgba(255,255,255,.06);--tabs:64px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;background:var(--ink);color:var(--text);font:15px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;overscroll-behavior:none}
body{min-height:100dvh;background:radial-gradient(130% 55% at 50% -15%,rgba(226,182,92,.18),transparent 60%),radial-gradient(80% 40% at 100% 100%,rgba(95,212,230,.08),transparent 60%),var(--ink)}
button{font:inherit;color:inherit;cursor:pointer}
img{user-select:none;-webkit-user-drag:none}
.hidden{display:none!important}
.display{font-family:Georgia,"Times New Roman",serif;text-transform:uppercase;letter-spacing:.12em}
.gold{background:linear-gradient(180deg,var(--gold-hi),var(--gold) 55%,var(--gold-lo));-webkit-background-clip:text;background-clip:text;color:transparent}
.eyebrow{font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:var(--arc);font-weight:600}
.muted{color:var(--muted)}

/* ── acceso ── */
.login{min-height:100dvh;display:flex;flex-direction:column;justify-content:center;padding:24px;max-width:440px;margin:0 auto}
.crest{width:72px;height:72px;margin:0 auto 18px;border-radius:22px;display:grid;place-items:center;background:linear-gradient(160deg,var(--ink4),var(--ink2));border:1px solid var(--line);box-shadow:0 10px 40px rgba(226,182,92,.18)}
.login h1{font-size:26px;margin:6px 0 4px;text-align:center}
.login p{text-align:center;margin:0 0 22px;font-size:14px}
.field{display:block;margin-bottom:14px}
.field span{display:block;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:var(--muted);margin-bottom:6px}
input{width:100%;background:rgba(0,0,0,.35);border:1px solid var(--line);border-radius:14px;color:var(--text);padding:14px 16px;font-size:16px;outline:none;transition:border-color .2s}
input:focus{border-color:var(--gold)}
#pin{font-size:26px;letter-spacing:.5em;text-align:center;font-variant-numeric:tabular-nums}
.btn{appearance:none;border:0;border-radius:16px;padding:16px 20px;font-size:15px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;width:100%;background:linear-gradient(180deg,#f3d38f,var(--gold) 55%,#b88d3c);color:#1a1205;box-shadow:0 8px 24px rgba(226,182,92,.25),inset 0 1px 0 rgba(255,255,255,.4);transition:transform .1s,filter .2s}
.btn:active{transform:scale(.97)}
.btn:disabled{opacity:.35;filter:grayscale(.7);box-shadow:none}
.btn.ban{background:linear-gradient(180deg,#ff9aa3,var(--loss) 55%,#b83442);color:#22050a;box-shadow:0 8px 24px rgba(255,93,108,.25)}
.btn.ok{background:linear-gradient(180deg,#7ef0c7,var(--win) 55%,#1d9a70);color:#03140d;box-shadow:0 10px 30px rgba(58,209,158,.35)}
.btn.ghost{background:transparent;color:var(--muted);box-shadow:none;border:1px solid var(--soft);font-weight:600}
.err{color:var(--loss);font-size:13px;text-align:center;min-height:18px;margin-top:10px}

/* ── cabecera ── */
.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top)) 16px 10px;background:linear-gradient(var(--ink) 70%,rgba(6,9,18,0));}
.top .info{flex:1;min-width:0}
.top .title{font-size:19px;line-height:1.1;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.top .sub{font-size:12px;color:var(--muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ring{position:relative;width:52px;height:52px;flex:none}
.ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.ring circle{fill:none;stroke-width:3.5}
.ring .bg{stroke:var(--soft)}
.ring .arc{stroke:var(--gold);stroke-linecap:round;transition:stroke-dashoffset .25s linear,stroke .3s}
.ring.low .arc{stroke:var(--loss)}
.ring span{position:absolute;inset:0;display:grid;place-items:center;font:700 18px/1 Georgia,serif;color:var(--gold-hi);font-variant-numeric:tabular-nums}
.ring.low span{color:var(--loss)}
.dot{width:8px;height:8px;border-radius:50%;background:var(--win);box-shadow:0 0 0 0 rgba(58,209,158,.6);animation:ping 2s infinite;flex:none}
@keyframes ping{0%{box-shadow:0 0 0 0 rgba(58,209,158,.55)}80%,100%{box-shadow:0 0 0 10px rgba(58,209,158,0)}}

/* ── sin selección ── */
.idle{min-height:calc(100dvh - 90px);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px 28px 60px}
.orb{width:150px;height:150px;border-radius:50%;display:grid;place-items:center;margin-bottom:28px;position:relative;background:radial-gradient(circle at 50% 40%,var(--ink4),var(--ink2));border:1px solid var(--line)}
.orb::before,.orb::after{content:"";position:absolute;inset:-1px;border-radius:50%;border:1px solid var(--gold);opacity:0}
.orb.live::before{animation:wave 2.4s infinite}.orb.live::after{animation:wave 2.4s 1.2s infinite}
@keyframes wave{0%{transform:scale(1);opacity:.55}100%{transform:scale(1.7);opacity:0}}
.orb .big{font:700 30px/1 Georgia,serif;color:var(--gold-hi);font-variant-numeric:tabular-nums}
.orb .small{font-size:11px;color:var(--muted);margin-top:4px}
.idle h2{margin:0 0 8px;font-size:22px}
.idle p{margin:0;color:var(--muted);font-size:14px;max-width:320px}
.tip{margin-top:26px;font-size:12px;color:var(--muted);border:1px dashed var(--soft);border-radius:12px;padding:10px 14px;max-width:340px}

/* ── selección ── */
.sel{padding:0 14px calc(var(--tabs) + 96px + env(safe-area-inset-bottom))}
.hero{position:relative;border-radius:20px;overflow:hidden;min-height:132px;background:var(--ink3);border:1px solid var(--line);display:flex;align-items:flex-end}
.hero img.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 20%;opacity:.85}
.hero::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(6,9,18,.92) 0%,rgba(6,9,18,.55) 55%,rgba(6,9,18,.1)),linear-gradient(0deg,rgba(6,9,18,.6),transparent 60%)}
.hero .body{position:relative;z-index:1;padding:14px 16px;display:flex;align-items:flex-end;gap:12px;width:100%}
.hero .name{font-size:24px;line-height:1}
.hero .pos{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--arc);margin-bottom:6px}
.hero .spells{margin-left:auto;display:flex;gap:6px}
.spell{width:38px;height:38px;border-radius:10px;border:1px solid var(--line);background:var(--ink3);overflow:hidden;padding:0}
.spell img{width:100%;height:100%;display:block}
.turn{margin:12px 0 0;padding:11px 14px;border-radius:14px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:12px;display:flex;align-items:center;gap:8px;border:1px solid var(--soft);color:var(--muted);background:rgba(255,255,255,.02)}
.turn.live{border-color:rgba(226,182,92,.55);color:var(--gold-hi);background:linear-gradient(90deg,rgba(226,182,92,.16),rgba(226,182,92,.04));animation:glow 1.6s infinite}
.turn.ban.live{border-color:rgba(255,93,108,.55);color:#ffb3ba;background:linear-gradient(90deg,rgba(255,93,108,.16),rgba(255,93,108,.04))}
@keyframes glow{50%{box-shadow:0 0 22px rgba(226,182,92,.25)}}
.teams{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:12px 0 4px}
.side{display:flex;gap:5px}
.side.enemy{flex-direction:row-reverse}
.av{position:relative;width:30px;height:30px;border-radius:50%;background:var(--ink3);border:1.5px solid var(--soft);overflow:hidden;flex:none}
.av img{width:100%;height:100%;object-fit:cover;display:block}
.av.pending img{opacity:.45;filter:saturate(.4)}
.av.me{border-color:var(--gold);box-shadow:0 0 10px rgba(226,182,92,.4)}
.mine .av{border-color:rgba(95,212,230,.4)}.enemy .av{border-color:rgba(255,93,108,.35)}
.mine .av.me{border-color:var(--gold)}
.vs{font:700 10px/1 Georgia,serif;color:var(--muted);letter-spacing:.1em}
.bans{display:flex;justify-content:space-between;gap:6px;min-height:18px;margin-bottom:6px}
.bans div{display:flex;gap:3px}
.bans img{width:18px;height:18px;border-radius:4px;filter:grayscale(1);opacity:.6}

.searchbar{position:sticky;top:72px;z-index:5;padding:10px 0;background:linear-gradient(var(--ink) 75%,rgba(6,9,18,0))}
.searchbar input{padding:12px 14px 12px 40px;background:var(--ink2) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238792a8' stroke-width='2'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E") no-repeat 13px center/18px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(66px,1fr));gap:10px 8px}
.c{position:relative;border:0;padding:0;background:none;color:var(--muted);font-size:10.5px;text-align:center}
.c .img{position:relative;border-radius:14px;overflow:hidden;aspect-ratio:1;background:var(--ink3);border:2px solid transparent;transition:transform .15s,border-color .15s}
.c img{width:100%;height:100%;object-fit:cover;display:block;transform:scale(1.08)}
.c:active .img{transform:scale(.94)}
.c.sel .img{border-color:var(--gold);box-shadow:0 0 0 3px rgba(226,182,92,.22),0 6px 20px rgba(226,182,92,.3)}
.c.sel{color:var(--gold-hi)}
.c:disabled{opacity:.22;filter:grayscale(1)}
.c span{display:block;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.c.none .img{display:grid;place-items:center;border:2px dashed var(--soft);font-size:26px;color:var(--muted)}

.card{background:linear-gradient(180deg,var(--ink3),var(--ink2));border:1px solid var(--soft);border-radius:18px;padding:14px;margin-top:12px}
.card h3{margin:0 0 10px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:var(--arc);font-weight:700}
.chips{display:flex;gap:8px;overflow-x:auto;padding:12px 0 2px;scrollbar-width:none}
.chips::-webkit-scrollbar{display:none}
.chip{flex:none;border:1px solid var(--soft);background:var(--ink2);border-radius:999px;padding:8px 14px;font-size:12px;font-weight:600;color:var(--muted);white-space:nowrap}
.chip.on{border-color:var(--gold);color:var(--gold-hi);background:rgba(226,182,92,.12)}
.chip b{color:var(--win);margin-left:6px}
.runes{display:flex;gap:14px}
.tree{display:flex;flex-direction:column;align-items:center;gap:6px;flex:1}
.tree .style{width:22px;height:22px;opacity:.9}
.tree .key{width:54px;height:54px;border-radius:50%;background:rgba(0,0,0,.4);border:1px solid var(--line)}
.tree .minor{display:flex;gap:6px}
.tree .minor img{width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.35)}
.tree .shards img{width:20px;height:20px}
.tree small{font-size:10.5px;color:var(--muted);text-align:center}
.steps{display:flex;flex-direction:column;gap:8px}
.step{display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:12px;background:rgba(0,0,0,.22)}
.step .n{width:18px;font:700 11px Georgia,serif;color:var(--gold);text-align:center}
.step .parts{display:flex;gap:4px}
.step .parts img{width:24px;height:24px;border-radius:6px;opacity:.85}
.step .arrow{color:var(--gold-lo);font-size:12px}
.step .item{width:36px;height:36px;border-radius:8px;border:1px solid var(--gold-lo)}
.step .nm{font-size:12px;font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.step .pr{font-size:11px;color:var(--gold)}
.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.row img{width:34px;height:34px;border-radius:8px}
.skills{display:flex;gap:6px;align-items:center;font:700 15px Georgia,serif}
.skills b{width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:rgba(226,182,92,.14);color:var(--gold-hi);border:1px solid var(--line)}
.note{font-size:11px;color:var(--muted);margin-top:10px;text-align:center}
.empty{text-align:center;color:var(--muted);padding:44px 16px;font-size:14px}

.skins{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
.skin{position:relative;border:2px solid transparent;border-radius:16px;overflow:hidden;padding:0;background:var(--ink3);aspect-ratio:3/4;text-align:left}
.skin img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 18%}
.skin::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,rgba(6,9,18,.95),transparent 55%)}
.skin span{position:absolute;left:10px;right:10px;bottom:9px;z-index:1;font-size:12px;font-weight:700;line-height:1.2}
.skin.on{border-color:var(--gold);box-shadow:0 0 0 3px rgba(226,182,92,.2)}
.skin.locked{opacity:.4}
.skin.locked span::before{content:"🔒 "}
.chromas{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;padding:12px;border-radius:16px;background:var(--ink2);border:1px solid var(--soft)}
.chroma{width:34px;height:34px;border-radius:50%;border:2px solid var(--soft);padding:0}
.chroma.on{border-color:var(--gold);box-shadow:0 0 0 3px rgba(226,182,92,.25)}
.chroma:disabled{opacity:.3}

.chat{display:flex;flex-direction:column;gap:8px;padding-top:12px}
.msg{max-width:84%;padding:9px 12px;border-radius:16px 16px 16px 4px;background:var(--ink3);border:1px solid var(--soft);font-size:14px;align-self:flex-start;word-wrap:break-word}
.msg small{display:block;font-size:11px;font-weight:700;color:var(--arc);margin-bottom:2px}
.msg.mine{align-self:flex-end;border-radius:16px 16px 4px 16px;background:linear-gradient(180deg,rgba(226,182,92,.22),rgba(226,182,92,.1));border-color:rgba(226,182,92,.3)}
.msg.mine small{color:var(--gold-hi)}
.compose{position:fixed;left:0;right:0;bottom:calc(var(--tabs) + env(safe-area-inset-bottom));z-index:15;display:flex;gap:8px;padding:10px 14px;background:linear-gradient(rgba(6,9,18,0),var(--ink) 35%)}
.compose input{border-radius:999px;padding:12px 16px}
.compose button{flex:none;border:0;border-radius:50%;width:46px;height:46px;background:var(--gold);color:var(--ink);display:grid;place-items:center}

/* ── barra de acción y pestañas ── */
.action{position:fixed;left:0;right:0;bottom:calc(var(--tabs) + env(safe-area-inset-bottom));z-index:15;padding:10px 14px;background:linear-gradient(rgba(6,9,18,0),var(--ink) 30%)}
.action .pick{display:flex;align-items:center;gap:10px;margin-bottom:8px;font-size:13px}
.action .pick img{width:30px;height:30px;border-radius:8px}
.tabs{position:fixed;left:0;right:0;bottom:0;z-index:16;display:grid;grid-template-columns:repeat(4,1fr);height:calc(var(--tabs) + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);background:rgba(11,17,32,.96);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-top:1px solid var(--soft)}
.tabs button{position:relative;border:0;background:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:var(--muted);font-size:10.5px;font-weight:600;letter-spacing:.04em}
.tabs svg{width:22px;height:22px}
.tabs button.on{color:var(--gold-hi)}
.tabs button.on::before{content:"";position:absolute;top:0;left:30%;right:30%;height:2px;border-radius:2px;background:var(--gold)}
.badge{position:absolute;top:8px;left:calc(50% + 6px);min-width:17px;height:17px;border-radius:9px;background:var(--loss);color:#fff;font-size:10px;font-weight:800;display:grid;place-items:center;padding:0 4px}

/* ── partida encontrada ── */
.ready{position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:30px 26px calc(30px + env(safe-area-inset-bottom));background:radial-gradient(90% 60% at 50% 35%,rgba(58,209,158,.22),transparent 70%),rgba(4,6,12,.97);animation:fade .25s}
@keyframes fade{from{opacity:0}}
.ready h2{margin:0;font-size:28px;text-align:center;line-height:1.15}
.ready .ring{width:170px;height:170px}
.ready .ring circle{stroke-width:2.5}
.ready .ring .arc{stroke:var(--win)}
.ready .ring span{font-size:56px;color:#fff}
.ready .btn.ok{padding:22px;font-size:20px;animation:pulse 1.2s infinite}
@keyframes pulse{50%{box-shadow:0 10px 50px rgba(58,209,158,.6)}}
.ready .wait{color:var(--win);font-weight:700;letter-spacing:.1em;text-transform:uppercase;font-size:14px}

.flash{position:fixed;inset:0;z-index:40;display:grid;place-items:center;pointer-events:none;background:radial-gradient(circle,rgba(226,182,92,.28),rgba(6,9,18,.75) 70%);animation:flash 1.6s forwards}
.flash div{font:700 54px/1 Georgia,serif;letter-spacing:.08em;text-transform:uppercase;animation:pop 1.6s forwards}
@keyframes flash{0%{opacity:0}12%{opacity:1}75%{opacity:1}100%{opacity:0}}
@keyframes pop{0%{transform:scale(.6)}18%{transform:scale(1.08)}30%{transform:scale(1)}100%{transform:scale(1.04)}}

.sheet{position:fixed;inset:0;z-index:45;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;animation:fade .2s}
.sheet .panel{width:100%;background:var(--ink2);border-top:1px solid var(--line);border-radius:22px 22px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom));max-height:75dvh;overflow:auto;animation:up .25s}
@keyframes up{from{transform:translateY(40px);opacity:.5}}
.sheet h3{margin:4px 0 14px;text-align:center;font-size:13px;letter-spacing:.18em;text-transform:uppercase;color:var(--gold-hi)}
.spellgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.spellgrid button{border:2px solid transparent;background:none;padding:0;border-radius:14px;text-align:center;font-size:10.5px;color:var(--muted)}
.spellgrid img{width:100%;aspect-ratio:1;border-radius:12px;display:block}
.spellgrid button.on{border-color:var(--gold);color:var(--gold-hi)}
.spellgrid button.other{opacity:.35}
.slots{display:flex;gap:10px;justify-content:center;margin-bottom:16px}
.slots button{border:2px solid var(--soft);background:var(--ink3);border-radius:14px;padding:6px 12px 6px 6px;display:flex;align-items:center;gap:8px;font-weight:800}
.slots button.on{border-color:var(--gold);color:var(--gold-hi)}
.slots img{width:34px;height:34px;border-radius:9px}

.toast{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translate(-50%,-20px);z-index:60;background:var(--ink3);border:1px solid var(--line);padding:11px 18px;border-radius:999px;font-size:13px;font-weight:600;opacity:0;transition:all .25s;pointer-events:none;max-width:92vw;text-align:center}
.toast.show{opacity:1;transform:translate(-50%,0)}.toast.err{border-color:var(--loss);color:#ffb3ba}.toast.ok{border-color:var(--win);color:var(--win)}
</style>
</head>
<body>

<section id="login" class="login">
  <div class="crest"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#e2b65c" stroke-width="1.6"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg></div>
  <div class="eyebrow" style="text-align:center">DownQChallenge</div>
  <h1 class="display gold">Mando a distancia</h1>
  <p class="muted">Acepta partidas y haz toda la selección de campeones desde el móvil.</p>
  <label class="field"><span>Tu nombre</span><input id="name" maxlength="24" placeholder="Capitán" autocomplete="nickname" /></label>
  <label class="field"><span>PIN de DownQ Client</span><input id="pin" inputmode="numeric" maxlength="6" placeholder="······" autocomplete="one-time-code" /></label>
  <button class="btn" id="join" style="margin-top:6px">Conectar</button>
  <div class="err" id="loginErr"></div>
</section>

<div id="app" class="hidden">
  <header class="top">
    <div class="info">
      <div class="eyebrow" style="display:flex;align-items:center;gap:7px"><span class="dot"></span><span id="who">DownQ · Remoto</span></div>
      <div class="title display gold" id="title">Conectado</div>
      <div class="sub" id="sub"></div>
    </div>
    <div class="ring hidden" id="ring"><svg viewBox="0 0 44 44"><circle class="bg" cx="22" cy="22" r="19"/><circle class="arc" id="ringArc" cx="22" cy="22" r="19" stroke-dasharray="119.4" stroke-dashoffset="0"/></svg><span id="timer"></span></div>
  </header>

  <main id="idle" class="idle">
    <div class="orb" id="orb"><div><div class="big" id="orbBig">✓</div><div class="small" id="orbSmall"></div></div></div>
    <h2 class="display gold" id="idleTitle">Todo listo</h2>
    <p id="idleText"></p>
    <div class="tip" id="tip">💡 Deja esta página abierta y la pantalla encendida: cuando encuentres partida sonará y vibrará para que la aceptes desde aquí.</div>
  </main>

  <main id="sel" class="sel hidden">
    <div class="hero" id="hero">
      <img class="bg hidden" id="heroImg" alt="" />
      <div class="body">
        <div style="min-width:0">
          <div class="pos" id="heroPos"></div>
          <div class="name display gold" id="heroName">Sin campeón</div>
        </div>
        <div class="spells">
          <button class="spell" id="spellD" title="Hechizo D"></button>
          <button class="spell" id="spellF" title="Hechizo F"></button>
        </div>
      </div>
    </div>
    <div class="turn" id="turn"></div>
    <div class="teams"><div class="side mine" id="teamA"></div><span class="vs">VS</span><div class="side enemy" id="teamB"></div></div>
    <div class="bans"><div id="bansA"></div><div id="bansB"></div></div>

    <section id="tab-champ">
      <div class="searchbar"><input id="q" placeholder="Buscar campeón…" autocomplete="off" /></div>
      <div class="grid" id="grid"></div>
    </section>
    <section id="tab-build" class="hidden"><div id="build"></div></section>
    <section id="tab-skin" class="hidden"><div id="skinsBox"></div></section>
    <section id="tab-chat" class="hidden"><div class="chat" id="chat"></div></section>
  </main>

  <div class="action hidden" id="action">
    <div class="pick hidden" id="pickInfo"><img id="pickImg" alt="" /><span id="pickName"></span></div>
    <button class="btn" id="lockBtn" disabled>Fijar</button>
  </div>
  <form class="compose hidden" id="compose"><input id="msg" maxlength="200" placeholder="Escribe a tu equipo…" autocomplete="off" /><button type="submit" aria-label="Enviar"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5 21 12 3 3.5v6.6l12 1.9-12 1.9z"/></svg></button></form>

  <nav class="tabs hidden" id="tabs">
    <button data-tab="champ" class="on"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>Campeón</button>
    <button data-tab="build"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>Build</button>
    <button data-tab="skin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3 3 8l9 5 9-5z"/><path d="m3 13 9 5 9-5"/></svg>Aspecto</button>
    <button data-tab="chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h16v11H9l-5 4z" stroke-linejoin="round"/></svg>Chat<span class="badge hidden" id="badge"></span></button>
  </nav>
</div>

<div class="ready hidden" id="ready">
  <div class="eyebrow" style="color:var(--win)">DownQ Client</div>
  <h2 class="display">¡Partida<br/>encontrada!</h2>
  <div class="ring" id="readyRing"><svg viewBox="0 0 44 44"><circle class="bg" cx="22" cy="22" r="19"/><circle class="arc" id="readyArc" cx="22" cy="22" r="19" stroke-dasharray="119.4" stroke-dashoffset="0"/></svg><span id="readyNum">12</span></div>
  <div style="width:100%;max-width:380px;display:flex;flex-direction:column;gap:12px" id="readyBtns">
    <button class="btn ok" id="acceptBtn">Aceptar</button>
    <button class="btn ghost" id="declineBtn">Rechazar</button>
  </div>
  <div class="wait hidden" id="readyWait">✓ Aceptada · esperando al resto…</div>
</div>

<div class="sheet hidden" id="sheet"><div class="panel">
  <h3>Hechizos de invocador</h3>
  <div class="slots"><button id="slotD" class="on"></button><button id="slotF"></button></div>
  <div class="spellgrid" id="spellGrid"></div>
</div></div>

<div class="toast" id="toast"></div>

<script>
(() => {
  const $ = (id) => document.getElementById(id)
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e }
  const POS = { top: 'Top', jungle: 'Jungla', middle: 'Mid', bottom: 'ADC', utility: 'Support' }
  const PHASE = { PLANNING: 'Planificación', BAN_PICK: 'Baneos y selección', FINALIZATION: 'Últimos ajustes', GAME_STARTING: 'Empieza la partida' }
  const RING = 119.4
  let ws, pin = '', state = null, receivedAt = 0, query = '', tab = 'champ'
  let champions = [], byId = new Map(), spells = [], perks = {}, styles = {}
  let lastLock = '', selected = 0, wasTurn = false, wasReady = false, unread = 0
  let skins = [], chat = [], builds = null, buildIdx = 0, buildsFor = -1
  let audio = null, buzz = null
  const store = { get: (k) => { try { return localStorage.getItem(k) || '' } catch { return '' } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch {} } }
  $('name').value = store.get('dq-name'); $('pin').value = store.get('dq-pin')

  const asset = (path) => '/asset?pin=' + encodeURIComponent(pin) + '&path=' + encodeURIComponent(path)
  const icon = (id) => asset('/lol-game-data/assets/v1/champion-icons/' + id + '.png')
  const splash = (champ, skin) => asset('/lol-game-data/assets/v1/champion-splashes/' + champ + '/' + (skin || champ * 1000) + '.jpg')
  const img = (src, cls) => { const i = el('img', cls); i.src = src; i.alt = ''; i.loading = 'lazy'; return i }
  const mmss = (s) => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }
  const norm = (s) => s.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase()

  let toastT
  function toast(msg, kind) { const t = $('toast'); t.textContent = msg; t.className = 'toast show ' + (kind || ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 2400) }

  // ── sonido y vibración (necesitan un toque previo: el botón «Conectar») ──
  function beep(notes) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)()
      if (audio.state === 'suspended') audio.resume()
      let t = audio.currentTime
      for (const [f, d] of notes) {
        const o = audio.createOscillator(), g = audio.createGain()
        o.type = 'triangle'; o.frequency.value = f
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
        o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + d + 0.05); t += d * 0.8
      }
    } catch {}
  }
  const vibrate = (p) => { try { navigator.vibrate && navigator.vibrate(p) } catch {} }

  // ── conexión ──
  function connect() {
    pin = $('pin').value.trim(); const name = $('name').value.trim()
    if (!/^[0-9]{6}$/.test(pin)) { $('loginErr').textContent = 'El PIN tiene 6 cifras.'; return }
    store.set('dq-name', name); store.set('dq-pin', pin)
    beep([[1, 0.01]])
    open(name)
  }
  function open(name) {
    const proto = location.protocol === 'https:' ? 'wss://' : 'ws://'
    ws = new WebSocket(proto + location.host + '/ws?pin=' + encodeURIComponent(pin) + '&name=' + encodeURIComponent(name))
    let opened = false
    ws.onopen = () => { opened = true; $('login').classList.add('hidden'); $('app').classList.remove('hidden'); $('who').textContent = 'Conectado · ' + (name || 'Remoto') }
    ws.onmessage = (ev) => onMessage(JSON.parse(ev.data))
    ws.onclose = (ev) => {
      if (!opened) { $('loginErr').textContent = 'PIN incorrecto o DownQ Client no está compartiendo.'; return }
      if (ev.code === 4001 || ev.code === 1001) { showLogin(ev.reason || 'Conexión cerrada.'); return }
      // Corte de red: se reintenta solo.
      toast('Reconectando…'); setTimeout(() => open(name), 1500)
    }
  }
  function showLogin(reason) { $('app').classList.add('hidden'); $('ready').classList.add('hidden'); $('login').classList.remove('hidden'); $('loginErr').textContent = reason }
  $('join').onclick = connect
  $('pin').onkeydown = (e) => { if (e.key === 'Enter') connect() }
  const send = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)) }

  function onMessage(m) {
    if (m.type === 'hello') { champions = m.champions || []; byId = new Map(champions.map((c) => [c.id, c])); spells = m.spells || []; perks = m.perks || {}; styles = m.styles || {}; render() }
    else if (m.type === 'state') { state = m.state; receivedAt = Date.now(); render() }
    else if (m.type === 'skins') { skins = m.skins || []; if (tab === 'skin') renderSkins() }
    else if (m.type === 'chat') { chat = m.lines || []; renderChat() }
    else if (m.type === 'chatLine') { chat.push(m.line); if (tab !== 'chat' && !m.line.mine) { unread++; vibrate(60); beep([[880, 0.08]]) } renderChat() }
    else if (m.type === 'builds') { builds = m; buildIdx = 0; renderBuild() }
    else if (m.type === 'result') {
      if (!m.ok) toast(m.error || 'No se pudo', 'err')
      else if (m.intent === 'lock') toast(lastLock === 'ban' ? 'Baneado' : '¡Fijado!', 'ok')
      else if (m.intent === 'import') toast('Runas y hechizos importados', 'ok')
      else if (m.intent === 'accept') toast('¡Partida aceptada!', 'ok')
      else if (m.intent === 'spells') toast('Hechizos cambiados', 'ok')
    }
  }

  // ── pintado ──
  function render() {
    if (!state) return
    const sel = state.select
    $('idle').classList.toggle('hidden', !!sel)
    $('sel').classList.toggle('hidden', !sel)
    $('tabs').classList.toggle('hidden', !sel)
    renderReady()
    if (!sel) { renderIdle(); $('action').classList.add('hidden'); $('compose').classList.add('hidden'); $('ring').classList.add('hidden'); wasTurn = false; return }
    renderSelect(sel)
  }

  function renderIdle() {
    const f = state.flow, orb = $('orb')
    let title = 'Todo listo', text = 'Cuando encuentres partida te avisaremos aquí para que la aceptes.', big = '✓', small = '', live = false
    if (f === 'Matchmaking') { title = 'Buscando partida'; text = 'Te avisaremos en cuanto la encuentre.'; live = true }
    else if (f === 'ReadyCheck') { title = '¡Partida encontrada!'; big = '!' }
    else if (f === 'InProgress' || f === 'GameStart' || f === 'Reconnect') { title = 'En partida'; text = '¡Mucha suerte! Aquí volverá todo cuando acabe.'; big = '⚔' }
    else if (f === 'WaitingForStats' || f === 'PreEndOfGame' || f === 'EndOfGame') { title = 'Partida terminada'; text = 'Cuando volváis a la cola, aparecerá aquí.'; big = 'GG' }
    else if (f === 'Lobby') { text = 'Estás en una sala. Cuando el líder busque partida, te avisaremos aquí.' }
    orb.classList.toggle('live', live)
    $('orbBig').textContent = big; $('orbSmall').textContent = small
    $('idleTitle').textContent = title; $('idleText').textContent = text
    $('title').textContent = title; $('sub').textContent = ''
    $('tip').classList.toggle('hidden', f === 'InProgress')
  }

  function renderReady() {
    const rc = state.readyCheck
    $('ready').classList.toggle('hidden', !rc)
    if (!rc) { wasReady = false; clearInterval(buzz); buzz = null; document.title = 'DownQ · Remoto'; return }
    const accepted = rc.response === 'Accepted'
    $('readyBtns').classList.toggle('hidden', accepted || rc.response === 'Declined')
    $('readyWait').classList.toggle('hidden', !accepted)
    if (!wasReady) {
      wasReady = true
      const alarm = () => { if (state.readyCheck && state.readyCheck.response === 'None') { vibrate([400, 150, 400, 150, 400]); beep([[660, 0.18], [880, 0.18], [1100, 0.3]]) } }
      alarm(); clearInterval(buzz); buzz = setInterval(alarm, 2200)
      document.title = '¡PARTIDA ENCONTRADA!'
    }
    if (accepted) { clearInterval(buzz); buzz = null }
  }
  $('acceptBtn').onclick = () => { send({ type: 'accept' }); clearInterval(buzz); buzz = null }
  $('declineBtn').onclick = () => { if (confirm('¿Rechazar la partida?')) send({ type: 'decline' }) }

  function renderSelect(s) {
    const a = s.myAction, me = s.me
    const turn = !!(a && a.isInProgress)
    const ban = !!(a && a.type === 'ban')
    $('title').textContent = PHASE[s.phase] || s.phase
    $('sub').textContent = me ? (POS[me.position] || '') : ''
    $('ring').classList.toggle('hidden', s.timeLeftMs < 0)

    // aviso de turno
    if (turn && !wasTurn) {
      vibrate([200, 100, 200]); beep([[740, 0.12], [988, 0.22]])
      const f = el('div', 'flash'); const t = el('div', 'display gold', ban ? 'Tu turno · Banea' : 'Tu turno'); f.append(t); document.body.append(f); setTimeout(() => f.remove(), 1700)
      if (tab !== 'champ') setTab('champ')
      selected = 0
    }
    wasTurn = turn

    // héroe
    const champ = me && me.championId ? byId.get(me.championId) : null
    $('heroName').textContent = champ ? champ.name : 'Sin campeón'
    $('heroPos').textContent = me && POS[me.position] ? POS[me.position] : (me && me.locked ? 'Fijado' : 'Elige campeón')
    const skin = me && skins.find((k) => k.id === me.skinId)
    const hi = $('heroImg')
    if (champ) { const src = skin && skin.splashPath ? asset(skin.splashPath) : splash(champ.id, me.skinId); if (hi.dataset.src !== src) { hi.src = src; hi.dataset.src = src } hi.classList.remove('hidden') } else hi.classList.add('hidden')
    setSpell($('spellD'), me && me.spell1Id); setSpell($('spellF'), me && me.spell2Id)

    // turno
    const tEl = $('turn')
    tEl.className = 'turn' + (turn ? ' live' : '') + (ban ? ' ban' : '')
    tEl.textContent = turn ? (ban ? '⚔ Tu turno · banea un campeón' : '★ Tu turno · elige y fija') : a ? 'Declara tu campeón mientras esperas' : s.phase === 'FINALIZATION' ? 'Elige aspecto, runas y hechizos' : 'Esperando tu turno…'

    // equipos
    const team = (list, mine) => list.map((p) => { const d = el('div', 'av' + (p.locked ? '' : ' pending') + (mine && p.cellId === s.localCellId ? ' me' : '')); if (p.championId > 0) d.append(img(icon(p.championId))); return d })
    $('teamA').replaceChildren(...team(s.myTeam, true)); $('teamB').replaceChildren(...team(s.theirTeam, false))
    $('bansA').replaceChildren(...s.bans.ally.map((id) => img(icon(id)))); $('bansB').replaceChildren(...s.bans.enemy.map((id) => img(icon(id))))

    // barra de acción
    const showAction = tab === 'champ' && !!a
    $('action').classList.toggle('hidden', !showAction)
    $('compose').classList.toggle('hidden', tab !== 'chat')
    const lock = $('lockBtn')
    lock.className = 'btn' + (ban ? ' ban' : '')
    lock.textContent = !turn ? 'Declarar' : ban ? (selected === -1 ? 'No banear' : 'Banear') : 'Fijar'
    const taken = new Set(s.unavailable), allowed = ban ? new Set() : owned()
    lock.disabled = !a || !selected || (selected > 0 && (taken.has(selected) || (allowed.size > 0 && !allowed.has(selected)))) || (selected === -1 && !ban)
    const pc = selected > 0 ? byId.get(selected) : null
    $('pickInfo').classList.toggle('hidden', !pc)
    if (pc) { $('pickImg').src = icon(pc.id); $('pickName').textContent = pc.name }

    if (tab === 'champ') renderGrid()
    if (tab === 'build' && me && me.championId !== buildsFor) loadBuilds()
    renderBadge()
  }

  function setSpell(btn, id) {
    const sp = spells.find((x) => x.id === id)
    btn.replaceChildren(); if (sp) btn.append(img(asset(sp.icon)))
  }

  /** Campeones que tienes. Si la lista del cliente no cuadra con los campeones, no se usa. */
  function owned() {
    const s = state && state.select, ids = new Set((s && s.pickable) || [])
    let hits = 0
    for (const c of champions) if (ids.has(c.id)) hits++
    return hits >= Math.min(10, champions.length) ? ids : new Set()
  }

  function renderGrid() {
    const s = state && state.select; if (!s) return
    const a = s.myAction, ban = !!(a && a.type === 'ban' && a.isInProgress)
    const taken = new Set(s.unavailable), q = norm(query)
    // Como en el escritorio: al banear solo se apagan los ya cogidos o baneados.
    const allowed = ban ? new Set() : owned()
    const blocked = (id) => taken.has(id) || (allowed.size > 0 && !allowed.has(id))
    // Al elegir no salen los campeones que no tienes (los ya cogidos o baneados sí, apagados).
    const mine = (id) => ban || allowed.size === 0 || allowed.has(id) || taken.has(id)
    const list = champions.filter((c) => mine(c.id) && (!q || norm(c.name).includes(q) || c.alias.toLowerCase().includes(q)))
    const tiles = []
    if (ban && !q) { const b = el('button', 'c none' + (selected === -1 ? ' sel' : '')); const box = el('div', 'img', '⦸'); b.append(box, el('span', '', 'Ninguno')); b.onclick = () => { selected = -1; render() }; tiles.push(b) }
    for (const c of list) {
      const b = el('button', 'c' + (c.id === selected ? ' sel' : '')); b.disabled = blocked(c.id)
      const box = el('div', 'img'); box.append(img(icon(c.id))); b.append(box, el('span', '', c.name))
      b.onclick = () => { selected = c.id; if (a) send({ type: 'hover', championId: c.id }); render() }
      tiles.push(b)
    }
    $('grid').replaceChildren(...tiles)
  }
  $('q').oninput = (e) => { query = e.target.value; renderGrid() }
  $('lockBtn').onclick = () => {
    const s = state && state.select, a = s && s.myAction; if (!a || !selected) return
    if (!a.isInProgress) return send({ type: 'hover', championId: selected })
    lastLock = a.type
    send({ type: 'lock', championId: selected === -1 ? 0 : selected })
  }

  // ── pestañas ──
  function setTab(t) {
    tab = t
    for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('on', b.dataset.tab === t)
    for (const id of ['champ', 'build', 'skin', 'chat']) $('tab-' + id).classList.toggle('hidden', id !== t)
    if (t === 'chat') { unread = 0; renderChat(); setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 50) }
    if (t === 'skin') renderSkins()
    if (t === 'build') { const me = state && state.select && state.select.me; if (!builds || (me && me.championId !== buildsFor)) loadBuilds(); else renderBuild() }
    render()
  }
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => setTab(b.dataset.tab)
  function renderBadge() { const b = $('badge'); b.classList.toggle('hidden', !unread); b.textContent = unread > 9 ? '9+' : unread }

  // ── build ──
  function loadBuilds() {
    const me = state && state.select && state.select.me
    buildsFor = me ? me.championId : 0
    if (!buildsFor) { builds = null; renderBuild(); return }
    $('build').replaceChildren(el('div', 'empty', 'Buscando la mejor build…'))
    send({ type: 'builds' })
  }
  function renderBuild() {
    const box = $('build')
    const me = state && state.select && state.select.me
    if (!me || !me.championId) return box.replaceChildren(el('div', 'empty', 'Elige un campeón para ver su mejor build.'))
    if (!builds) return
    const list = (builds.result && builds.result.builds) || []
    if (!list.length) return box.replaceChildren(el('div', 'empty', (builds.result && builds.result.error) || 'No hay builds para este campeón.'))
    const b = list[Math.min(buildIdx, list.length - 1)], items = builds.items || {}
    const out = []

    const chips = el('div', 'chips')
    list.forEach((x, i) => { const c = el('button', 'chip' + (i === buildIdx ? ' on' : ''), x.title); if (x.winRate) { const w = el('b', '', (x.winRate * (x.winRate <= 1 ? 100 : 1)).toFixed(1) + '%'); c.append(w) } c.onclick = () => { buildIdx = i; renderBuild() }; chips.append(c) })
    out.push(chips)

    // runas
    const r = b.runes, ids = r.selectedPerkIds || []
    const runeCard = el('div', 'card'); runeCard.append(el('h3', '', 'Runas'))
    const runes = el('div', 'runes')
    const tree = (styleId, keyId, minors, label) => {
      const t = el('div', 'tree'); const st = styles[styleId]
      if (st) t.append(img(asset(st.icon), 'style'))
      if (keyId && perks[keyId]) t.append(img(asset(perks[keyId].icon), 'key'))
      const m = el('div', 'minor'); for (const id of minors) if (perks[id]) m.append(img(asset(perks[id].icon))); t.append(m)
      t.append(el('small', '', keyId && perks[keyId] ? perks[keyId].name : (st ? st.name : label)))
      return t
    }
    runes.append(tree(r.primaryStyleId, ids[0], ids.slice(1, 4), 'Principal'), tree(r.subStyleId, 0, ids.slice(4, 6), 'Secundaria'))
    runeCard.append(runes)
    const shards = el('div', 'minor shards'); shards.style.cssText = 'display:flex;gap:8px;justify-content:center;margin-top:10px'
    for (const id of ids.slice(6, 9)) if (perks[id]) shards.append(img(asset(perks[id].icon)))
    runeCard.append(shards)
    out.push(runeCard)

    // hechizos y habilidades
    const sc = el('div', 'card'); sc.append(el('h3', '', 'Hechizos y habilidades'))
    const row = el('div', 'row')
    for (const id of b.spells) { const sp = spells.find((x) => x.id === id); if (sp) row.append(img(asset(sp.icon))) }
    if (b.skillOrder && b.skillOrder.length) {
      const sk = el('div', 'skills'); sk.style.marginLeft = 'auto'
      b.skillOrder.slice(0, 3).forEach((k, i) => { if (i) sk.append(el('span', 'muted', '›')); sk.append(el('b', '', k)) })
      row.append(sk)
    }
    sc.append(row); out.push(sc)

    // objetos: inicio + orden de compra con componentes
    const ic = el('div', 'card'); ic.append(el('h3', '', 'Orden de compra'))
    if (b.items.starter && b.items.starter.length) {
      const st = el('div', 'row'); st.style.marginBottom = '10px'; st.append(el('span', 'muted', 'Inicio')); st.firstChild.style.cssText = 'font-size:11px;width:44px'
      for (const id of b.items.starter) if (items[id]) st.append(img(asset(items[id].icon)))
      ic.append(st)
    }
    const core = b.items.core.filter(Boolean)
    const order = [core[0]].concat(b.items.boots ? [b.items.boots] : [], core.slice(1)).filter(Boolean)
    const steps = el('div', 'steps')
    order.forEach((id, i) => {
      const it = items[id]; if (!it) return
      const st = el('div', 'step'); st.append(el('span', 'n', String(i + 1)))
      const parts = (it.from || []).filter((c) => items[c]).sort((x, y) => (items[y].price || 0) - (items[x].price || 0))
      if (parts.length) { const p = el('div', 'parts'); for (const c of parts) p.append(img(asset(items[c].icon))); st.append(p, el('span', 'arrow', '→')) }
      st.append(img(asset(it.icon), 'item'), el('span', 'nm', it.name))
      if (it.price) st.append(el('span', 'pr', it.price + ''))
      steps.append(st)
    })
    ic.append(steps)
    if (b.items.situational && b.items.situational.length) {
      const sit = el('div', 'row'); sit.style.marginTop = '10px'; const lb = el('span', 'muted', 'Según partida'); lb.style.cssText = 'font-size:11px;width:100%'; sit.append(lb)
      for (const id of b.items.situational) if (items[id]) sit.append(img(asset(items[id].icon)))
      ic.append(sit)
    }
    out.push(ic)

    const imp = el('button', 'btn', 'Importar runas, hechizos y objetos'); imp.style.marginTop = '14px'
    imp.onclick = () => send({ type: 'import', index: buildIdx })
    out.push(imp)
    out.push(el('div', 'note', 'Datos de ' + (b.source || 'estadísticas') + (b.games ? ' · ' + b.games.toLocaleString('es-ES') + ' partidas' : '') + '. Destello se queda en la tecla en la que lo llevas.'))
    box.replaceChildren(...out)
  }

  // ── aspectos ──
  function renderSkins() {
    const box = $('skinsBox'), s = state && state.select, me = s && s.me
    if (!me || !me.championId) return box.replaceChildren(el('div', 'empty', 'Elige un campeón para ver sus aspectos.'))
    if (!skins.length) return box.replaceChildren(el('div', 'empty', 'Cargando aspectos…'))
    const grid = el('div', 'skins'), out = [grid]
    let current = null
    for (const k of skins) {
      const on = k.id === me.skinId || k.chromas.some((c) => c.id === me.skinId)
      if (on) current = k
      const b = el('button', 'skin' + (on ? ' on' : '') + (k.unlocked ? '' : ' locked'))
      b.append(img(k.splashPath ? asset(k.splashPath) : splash(k.championId, k.id)), el('span', '', k.name || 'Aspecto clásico'))
      b.onclick = () => { if (!k.unlocked) return toast('No tienes este aspecto', 'err'); send({ type: 'skin', skinId: k.id }) }
      grid.append(b)
    }
    if (current && current.chromas.length) {
      const ch = el('div', 'chromas'); const lb = el('div', 'muted', 'Cromas · ' + current.name); lb.style.cssText = 'width:100%;font-size:11px'; ch.append(lb)
      for (const c of current.chromas) {
        const b = el('button', 'chroma' + (c.id === me.skinId ? ' on' : '')); b.disabled = !c.unlocked
        const cols = c.colors && c.colors.length ? c.colors : ['#888', '#444']
        b.style.background = 'linear-gradient(135deg,' + cols[0] + ' 50%,' + (cols[1] || cols[0]) + ' 50%)'
        b.onclick = () => send({ type: 'skin', skinId: c.id }); ch.append(b)
      }
      out.unshift(ch)
    }
    box.replaceChildren(...out)
  }

  // ── chat ──
  function renderChat() {
    renderBadge()
    if (tab !== 'chat') return
    const box = $('chat')
    if (!chat.length) return box.replaceChildren(el('div', 'empty', 'Nadie ha escrito todavía. ¡Saluda a tu equipo!'))
    box.replaceChildren(...chat.map((l) => { const m = el('div', 'msg' + (l.mine ? ' mine' : '')); m.append(el('small', '', l.author), document.createTextNode(l.body)); return m }))
    window.scrollTo(0, document.body.scrollHeight)
  }
  $('compose').onsubmit = (e) => { e.preventDefault(); const v = $('msg').value.trim(); if (!v) return; send({ type: 'chat', body: v }); $('msg').value = '' }

  // ── hechizos ──
  let slot = 'D'
  function openSheet(which) { slot = which; $('sheet').classList.remove('hidden'); renderSheet() }
  function renderSheet() {
    const me = state && state.select && state.select.me; if (!me) return
    const cur = { D: me.spell1Id, F: me.spell2Id }
    for (const k of ['D', 'F']) { const b = $('slot' + k); b.className = slot === k ? 'on' : ''; b.replaceChildren(); const sp = spells.find((x) => x.id === cur[k]); if (sp) b.append(img(asset(sp.icon))); b.append(document.createTextNode(k)); b.onclick = () => { slot = k; renderSheet() } }
    $('spellGrid').replaceChildren(...spells.map((sp) => {
      const b = el('button', sp.id === cur[slot] ? 'on' : sp.id === cur[slot === 'D' ? 'F' : 'D'] ? 'other' : ''); b.append(img(asset(sp.icon)), el('div', '', sp.name))
      b.onclick = () => {
        let d = cur.D, f = cur.F
        if (slot === 'D') { if (sp.id === f) f = d; d = sp.id } else { if (sp.id === d) d = f; f = sp.id }
        send({ type: 'spells', spell1Id: d, spell2Id: f }); $('sheet').classList.add('hidden')
      }
      return b
    }))
  }
  $('spellD').onclick = () => openSheet('D'); $('spellF').onclick = () => openSheet('F')
  $('sheet').onclick = (e) => { if (e.target === $('sheet')) $('sheet').classList.add('hidden') }

  // ── relojes ──
  setInterval(() => {
    if (!state) return
    const el2 = Date.now() - receivedAt
    const s = state.select
    if (s && s.timeLeftMs >= 0) {
      const left = Math.max(0, s.timeLeftMs - el2), sec = Math.ceil(left / 1000)
      $('timer').textContent = sec
      $('ring').classList.toggle('low', sec <= 10)
      $('ringArc').style.strokeDashoffset = String(RING * (1 - (s.totalMs > 0 ? Math.min(1, left / s.totalMs) : 0)))
    }
    if (state.flow === 'Matchmaking' && state.queue && !s) {
      $('orbBig').textContent = mmss(state.queue.time + el2 / 1000)
      $('orbSmall').textContent = state.queue.estimate ? 'estimado ' + mmss(state.queue.estimate) : ''
    }
    const rc = state.readyCheck
    if (rc) {
      const left = Math.max(0, rc.secondsLeft - el2 / 1000)
      $('readyNum').textContent = Math.ceil(left)
      $('readyArc').style.strokeDashoffset = String(RING * (1 - left / 12))
    }
  }, 200)
})()
</script>
</body>
</html>`
