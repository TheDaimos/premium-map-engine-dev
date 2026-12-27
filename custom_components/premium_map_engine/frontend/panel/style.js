export const CSS = `
:host{--bg:#07121f;--card:#0d1e34;--deep:#091728;--line:#22405f;--gold:#d9b76a;--text:#e3e9f1;--mute:#96a9c0;--ok:#5fc98f;--warn:#e9b44c;--bad:#f0705f;display:block;min-height:100%;color:var(--text);background:radial-gradient(1100px 460px at 80% -12%,#15324f,#07121f 62%) var(--bg);font:15px/1.5 var(--ha-font-family-body,system-ui,sans-serif);color-scheme:dark}
*{box-sizing:border-box}[hidden]{display:none!important}
.shell{display:grid;grid-template-columns:232px minmax(0,1fr);min-height:100vh;min-height:100dvh}
nav{border-right:1px solid var(--line);padding:calc(18px + env(safe-area-inset-top)) 12px 24px calc(12px + env(safe-area-inset-left));background:#081524b3;position:sticky;top:0;height:100vh;height:100dvh;overflow:auto}
.brand{padding:0 8px 16px}.brand b{display:block;font-size:19px;line-height:1.2;background:linear-gradient(100deg,#fff1c4,#d9b76a 45%,#a8773f 78%,#f0d99a);-webkit-background-clip:text;background-clip:text;color:transparent}.brand small{color:var(--mute)}
nav button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;text-align:left;padding:9px 10px;border-radius:9px;color:#c4d0de}
nav button:hover{background:#12263f}nav button[aria-current=page]{background:#1a3151;color:var(--gold);box-shadow:inset 3px 0 0 var(--gold)}
nav button .badge{margin-left:auto}
main{min-width:0;padding:calc(20px + env(safe-area-inset-top)) max(22px,env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom)) 22px;max-width:1240px;width:100%}
.head{display:flex;align-items:center;gap:12px;margin-bottom:16px}.head h1{margin:0;font-size:24px;font-weight:650;flex:1;letter-spacing:.01em}#menu{display:none}
h2{font-size:17px;margin:0 0 10px;color:var(--gold);font-weight:600}h3{font-size:15px;margin:16px 0 6px}
p{margin:0 0 10px;max-width:75ch}.mute{color:var(--mute)}
button,select,input[type=text]{font:inherit;color:var(--text);background:#11263f;border:1px solid var(--line);border-radius:9px;min-height:40px;padding:7px 13px;touch-action:manipulation}
button{cursor:pointer;transition:border-color .16s,background-color .16s}button:hover:not(:disabled),select:hover{border-color:var(--gold)}button:disabled{opacity:.45;cursor:default}
button.main{background:linear-gradient(180deg,#e3c47c,#bf9447);border-color:#e3c47c;color:#1b1406;font-weight:600}button.risk{border-color:#8d443b;color:#ffc4bb}button.link{border:0;background:none;color:var(--gold);padding:4px 0;min-height:32px}
:focus-visible{outline:2px solid var(--gold);outline-offset:2px}input{accent-color:var(--gold)}
.card{background:linear-gradient(180deg,#0f2239,#0a182a);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:14px;min-width:0}
.grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));margin-bottom:14px}.grid>.card{margin:0}
.hero{display:flex;gap:18px;align-items:center;flex-wrap:wrap}.hero .big{font-size:26px;font-weight:650;line-height:1.2}.hero .seal{width:54px;height:54px}.hero .num{margin-left:auto;text-align:right;font-variant-numeric:tabular-nums}.hero .num b{font-size:26px;font-weight:600}.hero .num span{display:block;color:var(--mute)}
.levels{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 14px}.levels button{text-align:left;padding:12px 14px;background:var(--card);border-radius:12px}.levels b{display:flex;gap:8px;align-items:center;font-weight:600}.levels span{color:var(--mute);font-variant-numeric:tabular-nums}
.mark{flex:none;width:11px;height:11px;display:inline-block;background:var(--mute);border-radius:50%}.pass{background:var(--ok)}.warn{background:var(--warn);border-radius:2px}.fail{background:var(--bad);border-radius:0;transform:rotate(45deg)}.inactive,.not_required{background:none;border:2px solid #6d8199}.not_checkable{background:none;border:2px dashed #6d8199}
.badge{font-size:12px;border:1px solid var(--line);border-radius:99px;padding:1px 9px;color:var(--mute);white-space:nowrap}.badge.gold{color:var(--gold);border-color:#7c6432}.badge.alert{background:#4a2320;color:#ffc4bb;border-color:#8d443b}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.row>.grow{flex:1 1 170px;min-width:0}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.item{border-top:1px solid #1a3450;padding:12px 0}.item:first-of-type{border-top:0}.item:last-child{padding-bottom:0}
details{border-top:1px solid #1a3450}details>summary{cursor:pointer;display:flex;gap:10px;align-items:center;padding:10px 0;min-height:44px;list-style:none}details>summary::-webkit-details-marker{display:none}details>summary::after{content:"";width:8px;height:8px;border-right:2px solid var(--mute);border-bottom:2px solid var(--mute);transform:rotate(45deg);margin:0 6px 4px auto;transition:transform .16s;flex:none}details[open]>summary::after{transform:rotate(-135deg);margin-bottom:-4px}summary .name{min-width:0;overflow-wrap:anywhere}summary .count{color:var(--mute);font-variant-numeric:tabular-nums;white-space:nowrap}
ul.checks{list-style:none;margin:0 0 12px;padding:0 0 0 21px;display:grid;gap:7px}ul.checks li{display:grid;grid-template-columns:11px minmax(0,1fr) auto;gap:3px 10px;align-items:center}ul.checks .say{color:var(--mute);font-size:13px;white-space:nowrap}ul.checks p{grid-column:2/4;margin:0;color:var(--mute);font-size:14px;overflow-wrap:anywhere}ul.checks code{font-size:12px;color:#8398b1}
dl{display:grid;grid-template-columns:minmax(0,auto) minmax(0,1fr);gap:5px 18px;margin:0}dt{color:var(--mute)}dd{margin:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
.tags{display:flex;gap:6px;flex-wrap:wrap}.tags span{font-size:13px;padding:2px 9px;border-radius:7px;background:#12273f;color:#bccadb}.tags .plus{background:#14392b;color:#a8ecc8}.tags .minus{background:#40221f;color:#ffc4bb}
code{font-family:var(--ha-font-family-code,ui-monospace,monospace);font-size:13px;color:#b9c8da}
.bar{height:14px;border-radius:7px;background:#12273f;overflow:hidden;display:flex;gap:2px;margin:8px 0}.bar i{display:block;height:100%}.bar .own{background:#d9b76a}.bar .shared{background:#4d86bf}
.key{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}
label.field{display:grid;gap:4px;margin:0 0 12px}label.field span{color:var(--mute);font-size:14px}label.field input,label.field select{width:100%}
.features{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:2px 16px;margin-bottom:12px}.features label{display:flex;gap:9px;align-items:center;min-height:36px}.features input{width:18px;height:18px;flex:none}
dialog{color:var(--text);background:#0d1e34;border:1px solid #8a6c35;border-radius:16px;padding:20px;width:min(560px,calc(100vw - 28px));max-height:calc(100dvh - 40px);overflow:auto;box-shadow:0 24px 80px #000a}dialog::backdrop{background:#030914b8}dialog h2{font-size:19px}
.toast{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#10263f;border:1px solid var(--line);border-radius:12px;padding:11px 18px;z-index:9;max-width:calc(100vw - 28px);box-shadow:0 10px 34px #0009}.toast.bad{border-color:#8d443b;background:#35191a}
.stage{height:min(60vh,520px);border:1px solid #1c3552;border-radius:12px;overflow:hidden;background:#081526;display:grid;place-items:center;color:var(--mute)}.stage>*{width:100%;height:100%}.stage>p{height:auto;text-align:center;margin:0;padding:0 20px}
.sim{color:var(--gold);letter-spacing:.06em;font-weight:600}
nav button.host{display:none;margin-bottom:8px;color:var(--mute);border-bottom:1px solid var(--line);border-radius:0}
@media (max-width:870px){nav button.host{display:flex}.shell{grid-template-columns:minmax(0,1fr)}#menu{display:inline-flex}nav{position:fixed;inset:0 auto 0 0;width:min(290px,84vw);z-index:8;transform:translateX(-104%);visibility:hidden;transition:transform .2s,visibility .2s;background:#081524;box-shadow:0 0 50px #000c}.open nav{transform:none;visibility:visible}.veil{position:fixed;inset:0;background:#030914a6;z-index:7}main{padding:calc(14px + env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) calc(40px + env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left))}.head h1{font-size:21px}.card{padding:14px}.hero .num{margin-left:0;text-align:left}}
@media (max-width:480px){dl{grid-template-columns:1fr;gap:0}dd{margin-bottom:8px}.actions button{flex:1 1 auto}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
@media (forced-colors:active){.mark{forced-color-adjust:none}}
`;
