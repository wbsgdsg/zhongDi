// Run against a served release of the default Farm.scene with Chrome and playwright-core.
const {chromium}=require('playwright-core');
const {mkdirSync}=require('node:fs');
mkdirSync('temp/qa',{recursive:true});
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const [w=844,h=390,tag='mobile',url='http://127.0.0.1:8189/']=process.argv.slice(2);
const touch=+w<1000;
const p=await browser.newPage({viewport:{width:+w,height:+h},hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?2:1});
const pause=n=>p.waitForTimeout(n);
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('sproutpaw.farm.v1')));
const snap=async label=>{await pause(380);await p.screenshot({path:'temp/qa/'+tag+'_'+label+'.png',scale:'css'})};
const err=[];
p.on('pageerror',e=>{console.log(e.stack.slice(0,500));err.push(e.message)});
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,190))});
const button=k=>p.locator('button[data-do="'+k+'"]:visible').last();
const click=async k=>{const el=button(k); if(touch)await el.tap();else await el.click(); await pause(135)};
const tap=async(x,y)=>{if(touch)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);await pause(120)};
const boot=async()=>{await p.locator('#farm .belt').waitFor({timeout:18000});await pause(460)};
// Default orthographic camera and build bounds. Adapt these after editing the scene.
const px=(x,z)=>[w*.5+(x+.6)*h/11.952,h*.5+(z-1.42)*.913545*h/11.952];
try{
 await p.goto(url);await boot();await snap('landing');
 await click('plus');await pause(650);await click('home');await pause(650);
 await click('build');
 await click('place-field');
 await tap(...px(-7,0));assert(await button('confirm').isDisabled());
 await click('cancel');await click('place-pot');
 await tap(...px(4.8,-1.2));await click('confirm');await pause(480);
 let saved=await state();assert.equal(saved.coins,22);
 await snap('grid');
 const [x,y]=px(-2.4,-1.2),[xd,yd]=px(0,1.2);
 if(touch){
   const client=await p.context().newCDPSession(p);
   const send=(type,x,y)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
   await send('touchStart',x,y);await pause(220);
   for(let i=1;i<=5;i++)await send('touchMove',x+(xd-x)*i/5,y+(yd-y)*i/5);
   await send('touchEnd');await pause(130); // A fast tap after dragging used to lose the rotation.
 }else{
   await p.mouse.move(x,y);await p.mouse.down();await pause(210);await p.mouse.move(xd,yd,{steps:9});await p.mouse.up();
 }
 await click('rotate');await snap('drag');await click('confirm');
 saved=await state();
 assert.deepEqual([saved.fields[0].x,saved.fields[0].z,saved.fields[0].yaw,saved.fields[0].stage,saved.coins],[0,1.2,90,'ripe',22]);
 await tap(...px(-5.4,3.6));await click('rotate');await tap(...px(-2.4,2.4));await click('confirm');
 await click('done');await snap('final');
 await p.reload();await boot();
 saved=await state();
 assert.deepEqual([saved.stall.x,saved.stall.z,saved.stall.yaw,saved.coins],[-2.4,2.4,90,22]);
 await click('harvest');await click('sell');await click('sell-all');
 assert.equal((await state()).coins,28);
 if(touch){
   await p.setViewportSize({width:+h,height:+w});await pause(530);await snap('portrait');
   await p.setViewportSize({width:+w,height:+h});await pause(580);await snap('again');await click('build');await click('done');
 }
 assert.deepEqual(err,[]);
 console.log('PASS',tag,'edge, cancel, placement, drag crop, rotate stall, reload and sale');
} catch(e){console.error(e);await snap('error');console.log(await state());process.exitCode=1} finally{await browser.close()}
})();
