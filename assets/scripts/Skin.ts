// The game runs as a Web Mobile build. All sizes are in the same logical units as the camera projection.
export const skin=`
#farm {
 position:absolute;inset:0;overflow:hidden;z-index:3;user-select:none;touch-action:none;
 font-family:"Microsoft YaHei","PingFang SC",system-ui,sans-serif;line-height:1.24;
 color:#60371e; text-align:center; font-weight:800; -webkit-text-size-adjust:none;
 --paper:linear-gradient(#fffef0 0%,#fff2cd 82%,#f3ce88 100%);
 --wood:linear-gradient(#cd8951 0%,#a25430 85%,#864322);
 --edge:#703b20;--sh:0 3px 0 #7e411e,0 6px 0 #4120123d,0 9px 15px #2b1d1528;
 background:radial-gradient(ellipse 79% 81% at 50% 45%,transparent 52%,#1d451e26);
}
#farm * {box-sizing:border-box; -webkit-tap-highlight-color:transparent}
#farm [hidden]{display:none!important}
#farm .plane {position:absolute;top:0;left:0;transform-origin:0 0;overflow:hidden}
#farm button{font:inherit; color:inherit; outline:none; cursor:pointer; border:0; background:none; padding:0; display:flex;align-items:center; justify-content:center;transition:filter .14s,translate .12s; touch-action:none;}
#farm button>* {pointer-events:none}
#farm button:disabled{filter:grayscale(.65);cursor:default;opacity:.83}
@media (hover:hover){#farm button:enabled:hover{filter:brightness(1.09);translate:0 -2px}}
#farm button:enabled:active{translate:0 3px;filter:brightness(.96)}
#farm button:focus-visible{outline:4px solid #f0ff71}
#farm .ico{width:34px;height:34px;flex:none;display:block}
#farm .top,#farm .right,#farm .row,#farm .belt,#farm .zoom,#farm .choice,#farm .opts{display:flex; align-items:center;gap:12px}
#farm .top{position:absolute;top:17px;left:23px;right:23px;justify-content:space-between;pointer-events:none}
#farm .top button{pointer-events:auto}
#farm .plate,#farm button.plate,#farm .round,#farm button.round{background:var(--paper);border:3px solid var(--edge);box-shadow:inset 0 0 0 3px #fff9dc,var(--sh);border-radius:26px}
#farm button.round{width:49px;height:49px;border-radius:50%}
#farm .badge{position:relative;margin-left:23px;height:61px;min-width:173px;border-radius:23px;padding:0 15px 0 51px;flex-direction:column;gap:4px;}
#farm .badge strong{font-size:21px;letter-spacing:1px}
#farm .avatar{position:absolute;left:-29px;top:-8px;width:70px;height:70px;border-radius:50%;background:linear-gradient(#a1edcf,#6ecb72);box-shadow:0 0 0 3px #804020,0 4px 0 3px #72381777,inset 0 0 0 4px #ffdf83;overflow:hidden}
#farm .avatar img{width:102%;margin-top:3px;filter:drop-shadow(0 2px 1px #432b2155)}
#farm .badge small{font-size:13px;background:#498b46;color:#ffffda;padding:1px 11px 2px;border-radius:20px;box-shadow:inset 0 2px 1px #153c2755}
#farm .right{gap:16px}
#farm .counter{min-width:104px;height:42px;font:900 22px/1 system-ui,sans-serif;gap:9px;padding:0 15px 0 0;}
#farm .counter .ico{width:47px;height:47px;margin-left:-10px;filter:drop-shadow(0 2px #64351f33)}
#farm .counter span{min-width:34px}
#farm .belt,#farm .choice{position:absolute;left:50%;transform:translateX(-50%);bottom:19px;border:3px solid #66361f;background:var(--wood);padding:6px;box-shadow:inset 0 3px 0 #f9b963,0 4px 0 #6d351c,0 8px 10px #33210e57;border-radius:28px;gap:6px}
#farm .tool{position:relative;flex-direction:column;width:76px;height:79px;background:var(--paper);border:2px solid #713714;border-radius:20px;box-shadow:inset 0 -4px #deb069,inset 0 2px white,0 2px 0 #6d381b;font-size:16px;letter-spacing:1px;padding-bottom:5px;}
#farm .tool .ico{width:49px;height:49px;filter:drop-shadow(0 2px #7138142b)}
#farm .tool[data-do="build"],#farm .gold{background:linear-gradient(#ffec78,#ffc135);box-shadow:inset 0 -4px #ec8c25,inset 0 3px #fff4a9,0 3px 0 #884419}
#farm .spot{position:absolute;right:-3px;top:-5px;width:19px;height:19px;border-radius:20px;border:2px solid #a6371b;background:#ff5441;color:#fff;font-size:13px;}
#farm .quest{position:absolute;bottom:27px;left:22px;max-width:238px;border-radius:21px;padding:10px 16px 12px 10px;gap:9px;min-height:68px;text-align:left;}
#farm .quest .ico{width:45px;height:45px;}
#farm .quest b{display:block;font-size:17px}
#farm .quest small{display:block;margin-top:4px;color:#945930;font-size:14px;}
#farm .quest em{font-style:normal;color:#2c8145}
#farm .zoom{position:absolute;bottom:29px;right:24px;gap:9px}
#farm .zoom .ico{width:26px;height:26px}
#farm .zoom button{width:43px;height:43px}
#farm .zoom [data-do="home"] .ico{width:32px;height:32px}
#farm .marks,#farm .grid,#farm .sprinkles{position:absolute;inset:0;pointer-events:none;width:100%;height:100%}
#farm .marker{pointer-events:auto;position:absolute;transform:translate(-50%,-50%);width:51px;height:51px;}
#farm .marker .pin{display:flex;position:relative;justify-content:center;align-items:center;width:40px;height:40px;background:#fffceb;border:2.5px solid #784020;border-radius:50%;filter:drop-shadow(0 2px 1px #44210255);animation:float 2.3s ease-in-out infinite;}
#farm .marker .pin:before{content:"";position:absolute;background:inherit;width:9px;height:9px;bottom:-4px;left:50%;transform:translateX(-50%) rotate(45deg);border:solid #784020;border-width:0 2.5px 2.5px 0}
#farm .marker .ico{width:29px;height:29px;z-index:1}
#farm .marker .buildpin{background:linear-gradient(#ffea77,#f8b52f);height:49px;width:49px;box-shadow:0 0 0 5px #fffce177}
#farm .marker .pin.compact{border-radius:18px;font-size:16px;height:32px;min-width:54px;white-space:nowrap;}
#farm .marker .pin.compact span{z-index:1}
#farm .marker .pin.hot{background:#fff19e;}
#farm .marker.wide{width:112px;}
#farm .marker .pin.help{width:auto;padding:0 10px;white-space:nowrap;gap:4px;border-radius:20px;font-size:15px}
#farm .marker .pin.help .ico{width:24px}
#farm .sprinkles i {position:absolute;width:6px;height:6px;transform:rotate(45deg);background:#ffffbf;box-shadow:0 0 6px 2px #fffeb392;animation:firefly 4s ease-in-out infinite}
#farm .notice,#farm .hint{position:absolute;top:17%;left:50%;transform:translateX(-50%);background:#422714e6;box-shadow:0 3px 0 #44220a25;border:2px solid #fff2afa8;color:#fff8d6;padding:10px 22px;border-radius:30px;font-size:18px;white-space:nowrap;pointer-events:none}
#farm .notice{animation:pop .22s;z-index:6}
#farm .hint {top:4%;font-size:16px}
#farm .hint.bad{background:#a42e24e8}
#farm .choice{border-radius:24px;padding:6px;bottom:15px}
#farm .choice .tool{flex-direction:row;gap:4px;width:148px;height:63px;padding:3px 7px 7px 4px;letter-spacing:0}
#farm .choice .tool small{white-space:nowrap;font-size:12px;display:block;color:#9b5726}
#farm button.action{border-radius:18px;height:52px;padding:0 22px 3px;font-size:18px;border:2.5px solid #683418;gap:7px;white-space:nowrap;}
#farm .choice .action{height:60px;}
#farm .action .ico{width:27px;height:27px}
#farm button.green{color:white;background:linear-gradient(#a2d942,#52aa39);box-shadow:inset 0 -4px #378536,inset 0 3px #def982,0 3px 0 #653419;text-shadow:0 2px #28662b}
#farm .veil{position:absolute;inset:0;display:grid;place-items:center;background:#27392f69;z-index:4;backdrop-filter:blur(3px)}
#farm .dialog{position:relative;padding:23px 28px 27px;width:424px;border:5px solid #81411f;box-shadow:0 4px 0 #542509,inset 0 0 0 5px #ffdb85,0 13px 28px #1f0a0d42;border-radius:32px;background:linear-gradient(#fffcef,#fff0c5);animation:pop .17s;font-size:17px;}
#farm .dialog .close{position:absolute;right:-15px;top:-15px;width:43px;height:43px;background:#ffaf64;box-shadow:inset 0 3px #ffe792,0 3px #723716;}
#farm .close .ico{width:23px;height:23px}
#farm .dialog h2{font-size:26px;margin:2px 0 15px}
#farm .hero{width:88px;height:88px;display:inline-flex;align-items:center;justify-content:center;background:#ffdc85;box-shadow:inset 0 3px 7px #cc842957;border:3px solid white;border-radius:50%}
#farm .hero img,#farm .hero .ico{width:87px;height:87px;filter:drop-shadow(0 3px #88461928)}
#farm .dialog p{line-height:1.65;font-weight:600;margin:12px 0 17px}
#farm .opts{margin:16px 0 0;justify-content:center}
#farm .stat{font-size:20px;display:flex;align-items:center;justify-content:center;gap:5px;margin-top:12px;}
#farm .reward{display:flex;align-items:center;position:absolute;pointer-events:none;color:white;font-size:22px;white-space:nowrap;-webkit-text-stroke:4px #633716;paint-order:stroke fill;filter:drop-shadow(0 2px #42241499);animation:reward 1.35s ease-out forwards;z-index:3}
#farm .reward .ico{width:32px;height:32px}
#farm .turn {position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:13px;background:#193e47a8;backdrop-filter:blur(8px);color:#fff7d5;font-size:16px;text-shadow:0 2px #183b25}
#farm .turn img{width:124px;border-radius:50%;background:#fff4c3;box-shadow:0 4px 0 #693425}
#farm .turn b{font-size:27px}
#farm .bit{position:absolute;pointer-events:none;opacity:0;width:10px;height:10px;border-radius:2px;box-shadow:0 0 6px #fff398;background:#fff586;animation:burst .63s ease-out forwards}
#farm .bit.water{border-radius:50% 50% 50% 0;background:#74e4ff;border:1px solid #edffff;box-shadow:0 0 4px #adf5ff}
#farm .bit.sow{background:#a1e446;border-radius:50% 20%}
#farm .bit.friend{width:16px;height:16px}
@keyframes burst{0%{opacity:0;transform:scale(.3)}22%{opacity:1}65%{opacity:.95}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(220deg)}}
@keyframes reward{0%{opacity:0;transform:translate(-50%,0) scale(.6)}20%{opacity:1;transform:translate(-50%,-50%) scale(1.2)}75%{opacity:1}100%{transform:translate(-50%,-210%);opacity:0}}
@keyframes float{0%,100%{transform:translateY(-2px)}50%{transform:translateY(3px)}}
@keyframes pop{from{scale:.87;opacity:.45}to{scale:1;opacity:1}}
@keyframes firefly{0%,100%{opacity:0;translate:0 0}50%{opacity:.8;translate:10px -38px}}
`;
