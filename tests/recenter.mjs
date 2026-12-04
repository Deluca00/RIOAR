import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
import {createHandRecenter} from '../public/hand-recenter.js';

function hand(deg=0,side='Right',flipPalm=false){
  const a=deg*Math.PI/180;
  // Normal right palm toward the glasses has negative raw chirality; the
  // production helper normalizes it to positive specifically for Right.
  const xSign=flipPalm?1:-1;
  const lm=Array.from({length:21},()=>({x:.5,y:.5,z:0}));
  for(const [i,rx,y] of [[0,0,.1],[9,0,0],[5,-.06,0],[17,.06,0],[4,-.14,-.08],[8,-.06,-.14],[12,0,-.16],[16,.03,-.14],[20,.06,-.12]]){
    const x=rx*xSign;
    lm[i]={x:.5+x*Math.cos(a)-y*Math.sin(a),y:.5+x*Math.sin(a)+y*Math.cos(a),z:0};
  }
  return {landmarks:[lm],handedness:[[{categoryName:side,score:.99}]]};
}

let calls=0;
let lastRender=null;
const make=()=>createHandRecenter({
  project:p=>({x:p.x*640,y:p.y*480}),
  onReset:()=>calls++,
  render:s=>{lastRender=s;},
});

let g=make();
// 1. Left hand never resets even if twisted
for(let t=0;t<2000;t+=100)g.update(hand(70,'Left'),t);
assert.equal(calls,0,'Left hand never resets');

// 2. Back of right hand stays untouched: no loading ring, no reset
for(let t=2100;t<5000;t+=100)g.update(hand(0,'Right',true),t);
assert.equal(calls,0,'Back of right hand never resets');
assert.equal(g.phase,'idle');
assert.equal(lastRender,null,'Back of right hand never shows loading ring');

// 3. Wrist twist alone must never reset: only an inward palm flip is valid.
for(let t=5100;t<=5500;t+=100)g.update(hand(70,'Right',true),t);
assert.equal(g.phase,'idle');
assert.equal(lastRender,null,'Wrist twist never shows a reset ring');
g.update(hand(0,'Right',true),5600);
assert.equal(g.phase,'idle');
assert.equal(calls,0,'Wrist twist never resets');

// 4. Flip right palm inward & hold >= 850ms until ring is full -> fires once
for(let t=6000;t<=6900;t+=100)g.update(hand(0,'Right',false),t);
assert.equal(calls,1,'Full hold fires reset once');
assert.equal(g.phase,'fired');

// 5. Staying held does not repeat
for(let t=7000;t<9500;t+=100)g.update(hand(0,'Right',false),t);
assert.equal(calls,1,'Held gesture must not repeat');
g.update({},9600);g.update({},10000);
assert.equal(g.phase,'idle');

// 6. Right palm toward glasses & holding full resets
g=make();
for(let t=0;t<950;t+=100)g.update(hand(0,'Right',false),t);
assert.equal(calls,2,'Right palm hold resets when ring full');

// 7. Tracking loss cancels hold; blocked interactions never reset
g=make();
for(let t=0;t<600;t+=100)g.update(hand(0,'Right',false),t);
g.update({},600);
for(let t=700;t<1200;t+=100)g.update(hand(0,'Right',false),t);
assert.equal(calls,2,'Tracking loss must restart hold');
g=make();
for(let t=0;t<2000;t+=100)g.update(hand(0,'Right',false),t,true);
assert.equal(calls,2,'Blocked interactions never reset');
console.log('PASS gesture: actual inward right palm holds to reset; back of hand and left hand stay idle.');

const server=spawn('python',['-u','-c',"import http.server; s=http.server.ThreadingHTTPServer(('127.0.0.1',0),lambda *a,**kw:http.server.SimpleHTTPRequestHandler(*a,directory='public',**kw)); print(s.server_address[1],flush=True); s.serve_forever()"],{stdio:['ignore','pipe','ignore']});
const port=await new Promise((res,rej)=>{server.stdout.once('data',d=>res(Number(d.toString().trim())));server.on('error',rej);});
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 await page.goto(`http://127.0.0.1:${port}/`);
 await page.waitForFunction(()=>document.querySelector('#model-status')?.dataset.state==='ready');
 const workerResult=await page.evaluate(async()=>{
   const img=new Image();img.src='marker-0.svg';await img.decode();
   const c=document.createElement('canvas');c.width=320;c.height=240;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,320,240);ctx.drawImage(img,60,20,200,200);
   const w=new Worker('marker-worker.js');
   try{return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker timeout')),8000);w.onerror=e=>{clearTimeout(timer);reject(Error(e.message));};w.onmessage=e=>{clearTimeout(timer);resolve(e.data);};const pixels=ctx.getImageData(0,0,320,240).data.buffer;w.postMessage({pixels,width:320,height:240,focal:320,id:0},[pixels]);});}finally{w.terminate();}
 });
 assert(workerResult.pose,JSON.stringify(workerResult));
 const result=await page.evaluate(async()=>{
   const app=await import(document.querySelector('script[src*="app.js"]').src);
   app.camera.position.set(4,2,5);app.controls.target.set(1,1,1);app.camera.lookAt(app.controls.target);
   const before=app.camera.position.toArray();const ok=app.recenterFront();
   const after=app.camera.position.toArray();
   app.markerHeading.setEnabled(true);const missing=app.recenterFront();app.markerHeading.setEnabled(false);
   return {before,after,ok,missing,badges:document.querySelectorAll('.hand-recenter-badge').length};
 });
 assert(result.ok);assert.notDeepEqual(result.before,result.after);assert.equal(result.missing,false);assert.equal(result.badges,2);
 assert.deepEqual(errors,[]);
 console.log('PASS browser: actual marker image detection + pose, front reset, reject stale marker, two-eye badges, no runtime errors');
}finally{await browser.close();server.kill();}
