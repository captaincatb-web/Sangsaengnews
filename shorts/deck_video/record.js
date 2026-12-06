// node record.js <timeline.json> <out_dir> [preview]
const { chromium } = require(process.env.PLAYWRIGHT_PATH||'/opt/node22/lib/node_modules/playwright');
const fs=require('fs');
(async()=>{
 const [tlPath,out,mode]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
 const TL=JSON.parse(fs.readFileSync(tlPath,'utf8'));
 const b=await chromium.launch({args:['--force-device-scale-factor=1']});
 const p=await b.newPage({viewport:{width:1080,height:1920}});
 p.on('console',m=>{if(m.type()==='warning'||m.type()==='error')console.log('[page]',m.text())});
 await p.goto(process.env.WRAP_URL||'http://127.0.0.1:8765/wrap.html');await p.waitForFunction(()=>window.ready===true);
 await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(1500);
 const end=TL[TL.length-1].t1;
 if(mode==='preview'){
   await p.evaluate(TL=>start(TL),TL);const t0=Date.now();
   const shots=[];TL.forEach((x,i)=>{shots.push([x.t0+(x.t1-x.t0)*0.3,i,'a']);shots.push([x.t1-0.15,i,'b'])});
   for(const [t,i,s] of shots){const w=t*1000-(Date.now()-t0);if(w>0)await p.waitForTimeout(w);
     await p.screenshot({path:`${out}/p${String(i+1).padStart(2,'0')}${s}.jpg`,type:'jpeg',quality:70});}
 }else{
   const cdp=await p.context().newCDPSession(p);const frames=[];let first=null;
   cdp.on('Page.screencastFrame',async f=>{const ts=f.metadata.timestamp;if(first===null)first=ts;
     const name=`f${String(frames.length).padStart(5,'0')}.jpg`;fs.writeFileSync(`${out}/${name}`,Buffer.from(f.data,'base64'));
     frames.push([ts,name]);cdp.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{})});
   await cdp.send('Page.startScreencast',{format:'jpeg',quality:92,maxWidth:1080,maxHeight:1920,everyNthFrame:1});
   await p.waitForTimeout(600);
   const startTs=await p.evaluate(TL=>{start(TL);return Date.now()/1000},TL);
   await p.waitForTimeout(end*1000+800);
   await cdp.send('Page.stopScreencast');await p.waitForTimeout(300);
   fs.writeFileSync(`${out}/frames.json`,JSON.stringify({start:startTs,frames}));
   console.log('frames',frames.length);
 }
 await b.close();})();
