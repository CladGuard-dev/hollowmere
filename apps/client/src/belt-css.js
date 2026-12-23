// Dark oak, a stone edge, bronze corners and gold headings for the toolbelt, quick bar, loadouts and loot filter.
const CSS = `
#box.bt{position:relative;display:flex;flex-direction:column;overflow:hidden;width:min(620px,100%);max-height:94dvh;padding:16px;border-radius:8px;background:linear-gradient(#ffffff17,#ffffff0a),url(/site/stone.webp) 0 0/240px 29px,#2b2925;box-shadow:0 0 0 2px #0d0b09,0 18px 50px #000d}
#box.bt::after{content:'';position:absolute;inset:3px;border:40px solid transparent;border-image:url(/site/frame.webp) 72/40px stretch;pointer-events:none;filter:brightness(1.25) drop-shadow(0 2px 3px #000a)}
#box.bt .in{position:relative;flex:1 1 auto;min-height:0;overflow:auto;border:0;border-radius:3px;padding:14px 18px 10px;background:linear-gradient(#0003,#0006),url(/site/wood.webp) center/900px auto,#2c1d12;box-shadow:inset 0 0 0 2px #0c0805,inset 0 0 40px #000b}
#box.bt h2{margin:0;text-align:center;font:700 22px/1.2 Cinzel,Georgia,serif;letter-spacing:.03em;text-transform:uppercase;color:#e9bd62;text-shadow:0 2px 3px #000}
#box.bt .bt-sub{margin:0 0 8px;text-align:center;color:#e8d3a4;font:600 15px 'Sofia Sans Semi Condensed',system-ui,sans-serif}
#box.bt .bt-inner{position:relative;border:2px solid #7a5626;border-radius:6px;padding:11px 10px 8px;background:#1b110acc;box-shadow:0 0 0 1px #000,inset 0 0 0 1px #000,inset 0 0 26px #000a}
.bt-inner::before{content:'';position:absolute;left:50%;top:-7px;width:10px;height:10px;transform:translateX(-50%) rotate(45deg);background:linear-gradient(135deg,#f3c26a,#8a5a1c);border:1px solid #1a0e04}
.bt-inner::after{content:'';position:absolute;inset:3px;pointer-events:none;background:
  radial-gradient(circle,#c99a48 0 2px,#3a2408 3px,#0000 4px) 0 0/8px 8px no-repeat,radial-gradient(circle,#c99a48 0 2px,#3a2408 3px,#0000 4px) 100% 0/8px 8px no-repeat,
  radial-gradient(circle,#c99a48 0 2px,#3a2408 3px,#0000 4px) 0 100%/8px 8px no-repeat,radial-gradient(circle,#c99a48 0 2px,#3a2408 3px,#0000 4px) 100% 100%/8px 8px no-repeat}
.bt-auto{display:flex;align-items:center;justify-content:center;gap:8px;margin:0 0 8px!important;font:600 14px Manrope,system-ui,sans-serif}
.bt-tick{display:inline-grid;place-items:center;width:20px;height:20px;border:2px solid #a87a3e;border-radius:3px;background:#140c06;color:#ffd36a;font:800 14px/1 system-ui}
.bt-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:0;padding:0;list-style:none}
.bt-grid li{display:flex}
#box button.bt-card,#box.bt button.bt-card{display:flex;flex-direction:column;width:100%;min-height:80px;padding:0;overflow:hidden;text-align:center;background:linear-gradient(#3d2a19,#2a1c10);border:2px solid #6e4e26;border-radius:6px;color:#fff6e4;box-shadow:0 2px 4px #000a,inset 0 0 12px #0006}
.bt-card b{display:block;padding:7px 4px 0;font:800 13px/1.2 Manrope,system-ui,sans-serif}
.bt-card span{display:block;flex:1;padding:2px 4px 6px;color:#d9c6a0;font:500 12px/1.25 Manrope,system-ui,sans-serif}
.bt-card em{display:block;padding:5px 2px;background:#170e07;color:#f0a844;font:700 11.5px/1.2 Manrope,system-ui,sans-serif;font-style:normal}
#box.bt button.bt-card[aria-pressed=true]{border-color:#f0b24c;box-shadow:0 0 0 1px #000,0 0 12px #e89a2c99,inset 0 0 14px #e89a2c33}
.bt-say{display:flex;align-items:center;gap:10px;margin:9px 0 0;padding:8px 10px;background:#120b06;border:1px solid #5d421f;border-radius:6px;min-height:54px}
.bt-say img{width:38px;height:38px;flex:none}.bt-say span{flex:1;color:#eadcc0;font:500 13px/1.35 Manrope,system-ui,sans-serif}
.bt-label{margin:10px 0 5px!important;font:700 12px Cinzel,Georgia,serif;letter-spacing:.06em;color:#c9a25c!important;text-align:center}
.bt-grid.two{grid-template-columns:repeat(2,minmax(0,1fr))}
.bt-grid.two button.bt-card{min-height:72px}
.bt-foot{margin:10px 0 0!important;text-align:center;color:#d9c6a0!important;font:500 13px/1.4 Manrope,system-ui,sans-serif}
.bt-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin-top:8px}
#box.bt button:not(.slot):not(.bt-card){min-height:44px;padding:6px 14px;background:linear-gradient(#4a3019,#2a1b0d);border:2px solid #8a6434;border-radius:6px;color:#ffe9bd;font:700 13.5px Manrope,system-ui,sans-serif;box-shadow:0 2px 5px #0009,inset 0 0 8px #0008}
#box.bt button:disabled{filter:grayscale(.7) brightness(.75)}
#box.bt button[aria-pressed=true]:not(.bt-card){border-color:#f3d48a;background:linear-gradient(#e2b85a,#b68a35)!important;color:#24170a!important}
#box.bt .in>.row{justify-content:center!important;margin:8px 0 0}
.bt-check{display:flex;align-items:center;gap:10px;min-height:44px;color:#f1e6cc;font:600 14px/1.3 Manrope,system-ui,sans-serif;cursor:pointer}
.bt-check input{appearance:none;flex:none;width:24px;height:24px;margin:0;border:2px solid #a87a3e;border-radius:4px;background:#140c06;display:inline-grid;place-items:center;cursor:pointer}
.bt-check input:checked{background:#e9bd62}
.bt-check input:checked::after{content:'';width:6px;height:12px;margin-top:-3px;border:solid #2a1a0c;border-width:0 3px 3px 0;transform:rotate(45deg)}
#box.bt input:focus-visible,#box.bt button:focus-visible,#quickbar button:focus-visible{outline:3px solid #ffe2a0;outline-offset:1px}
#box.bt input[type=text],#box.bt input[type=number]{min-height:44px;min-width:0;padding:8px 10px;border:2px solid #6b4d2a;border-radius:6px;background:#160d06;color:#fff3d8;font:600 15px Manrope,system-ui,sans-serif;box-shadow:inset 0 2px 8px #000c}

.bt-rows{display:grid;gap:6px;margin:0;padding:0;list-style:none}
.bt-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:4px 8px 4px 10px;background:linear-gradient(#3a2717,#291b0f);border:2px solid #6e4e26;border-radius:7px;color:#fff3dc;min-height:56px}
.bt-row.on{border-color:#f0b24c;box-shadow:0 0 12px #e89a2c88,inset 0 0 14px #e89a2c22}
.bt-row .n{color:#f0b24c;font:800 15px Manrope,system-ui,sans-serif}
.bt-row .nm{flex:1 1 110px;min-width:0;overflow-wrap:anywhere;font:700 15px Manrope,system-ui,sans-serif}
.bt-row.empty .nm{color:#b7a27a;font-weight:500}
.bt-icons{display:flex;flex:2 1 180px;align-items:center;gap:2px;min-width:0;overflow:hidden}
.bt-icons img{width:28px;height:28px;flex:none}.bt-icons small{color:#d9c6a0;font:700 12px Manrope}
.bt-row .go{margin-left:auto}
.bt-manage{display:flex;flex-wrap:wrap;gap:6px;width:100%}
.bt-manage input{flex:1 1 150px}
#box.bt .bt-manage button{flex:1 0 auto;padding:6px 8px}
.bt-note{margin:10px 0 0;padding:8px 10px;border:1px solid #b5622e;border-radius:6px;background:#2a1208;color:#ffd3ae;font:600 13px/1.45 Manrope,system-ui,sans-serif}
.bt-note:empty{display:none}
.bt-note ul{margin:4px 0 0;padding-left:18px}

.bt-opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px}
.bt-nums{display:flex;flex-wrap:wrap;gap:6px 20px;margin-top:4px}
.bt-nums label{display:inline-flex;align-items:center;gap:8px;color:#d9c6a0;font:600 13.5px Manrope,system-ui,sans-serif}
#box.bt .bt-nums input[type=number]{width:88px}
.bt-rule{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.bt-rule input{flex:1 1 180px}
.bt-count{display:inline-block;margin:8px 0 0!important;padding:6px 12px;border:1px solid #5d421f;border-radius:6px;background:#120b06;color:#f0a844;font:700 13px Manrope}
.bt-chips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 0;padding:0;list-style:none}
.bt-head{margin:8px 0 0!important;font:700 12px Cinzel,Georgia,serif;letter-spacing:.06em;color:#c9a25c!important}

#quickbar{position:absolute;z-index:3;display:flex;gap:0;padding:2px;border:2px solid #7a5626;border-radius:8px;background:linear-gradient(#0002,#0005),url(/site/wood.webp) center/600px auto,#2c1d12;box-shadow:0 0 0 1px #0c0805,0 6px 16px #000a;right:auto;left:50%;transform:translateX(-50%);max-width:100%}
#quickbar[hidden]{display:none}
#quickbar button{position:relative;flex:none;width:48px;height:48px;min-height:0;padding:0;display:grid;place-items:center;border:2px solid #6e4e26;border-radius:6px;background:radial-gradient(circle at 50% 40%,#3a2918,#170f08);box-shadow:inset 0 2px 6px #000b}
#quickbar button.on,#quickbar button:hover,#quickbar button:active{border-color:#f0b24c;box-shadow:0 0 10px #e89a2c99,inset 0 0 10px #e89a2c33}
#quickbar button img{width:34px;height:34px;pointer-events:none;filter:drop-shadow(0 2px 2px #000a)}
#quickbar button i{position:absolute;left:3px;top:1px;color:#f3d48a;font:800 10px/1.2 Manrope,system-ui,sans-serif;font-style:normal;text-shadow:0 1px 2px #000,0 0 3px #000}
#quickbar button.more{width:44px;color:#e9bd62;font:700 11px/1.1 Cinzel,Georgia,serif}
@media(max-width:480px){#quickbar{padding:0;border-width:1px;border-radius:6px}#quickbar button{width:44px;height:46px;border-width:1px}#quickbar button.more{display:none}#quickbar button img{width:32px;height:32px}}
@media(pointer:coarse){#quickbar button i{display:none}}
@media(max-width:820px){body.qb #dwbadge{top:156px}}
@media(max-width:820px) and (max-height:700px){body.qb #chatlog{height:46px}body.qb #chat.min #chatlog{height:30px}}

@media(max-width:560px){
  #box.bt{padding:10px}
  #box.bt::after{border-width:28px;border-image-width:28px;inset:1px}
  #box.bt .in{padding:12px 8px 8px}
  #box.bt h2{font-size:18px}
  .bt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  #box.bt button.bt-card{min-height:80px}
  .bt-opts{grid-template-columns:minmax(0,1fr)}
  .bt-grid li{min-width:0}
  .bt-row .go{margin-left:0;width:100%}
  .bt-row.empty .go{width:auto;margin-left:auto}
}
`;

export function injectBeltCss() {
  if (document.getElementById('beltcss')) return;
  const s = document.createElement('style');
  s.id = 'beltcss';
  s.textContent = CSS;
  document.head.appendChild(s);
}
