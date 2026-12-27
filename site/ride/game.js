// 압축해 둔 도시 데이터(.json.gz)를 받아서 푼다
const gz=async f=>{const q=await fetch(f+'.gz');if(!q.ok)throw Error(q.status);return new Response(q.body.pipeThrough(new DecompressionStream('gzip'))).json()};
var envDirty=true;
{
const $=i=>document.getElementById(i),cv=$('c'),touch=matchMedia('(pointer:coarse)').matches,low=touch,TEST=self.__test;
const R=new THREE.WebGLRenderer({preserveDrawingBuffer:!!self.__test,canvas:cv,antialias:true,powerPreference:'high-performance'});R.autoClear=true;R.info.autoReset=true;
let pr=Math.min(devicePixelRatio||1,low?1.6:2);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(60,1,.5,40000);scene.matrixAutoUpdate=false;
let world=new THREE.Group();scene.add(world);
const sky=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),mSky);sky.frustumCulled=false;sky.renderOrder=-10;scene.add(sky);
const size=()=>{const w=innerWidth,h=innerHeight;R.setPixelRatio(pr);R.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();post&&post.size(w*pr,h*pr)};
let post=null;try{post=makePost(R,low)}catch(e){console.warn(e)}let Qm='자동',Qv=post?2:0;addEventListener('resize',size);size();

// ---------- 그림자 ----------
const rt=(w,h)=>{const t=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});t.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);return t};
const z0=low?1536:2048,s0=rt(z0,z0);let s1=null;U.uS0.value=s0.depthTexture;
const farMap=()=>{s1&&(s1.depthTexture.dispose(),s1.dispose());s1=rt(...CT.sh);U.uR.value.set(z0,z0,...CT.sh);U.uS1.value=s1.depthTexture};
const sc=new THREE.OrthographicCamera();sc.layers.set(1);
const dyn=[];
function castTo(t,m){const o=scene.overrideMaterial;scene.overrideMaterial=mDepth;R.setRenderTarget(t);R.clear();R.render(scene,sc);R.setRenderTarget(null);scene.overrideMaterial=o;m.value.multiplyMatrices(sc.projectionMatrix,sc.matrixWorldInverse)}
const X=V3(),Y=V3(),Z=V3();
function aim(c,h,dep,n){Z.copy(U.uSun.value);sc.up.set(0,0,-1);sc.position.copy(c).addScaledVector(Z,dep);sc.lookAt(c);sc.updateMatrixWorld();
 if(n){X.setFromMatrixColumn(sc.matrixWorld,0);Y.setFromMatrixColumn(sc.matrixWorld,1);const px=2*h/n,a=c.dot(X),b=c.dot(Y);sc.position.addScaledVector(X,Math.round(a/px)*px-a).addScaledVector(Y,Math.round(b/px)*px-b);
  sc.left=sc.bottom=-h;sc.right=sc.top=h;sc.near=1;sc.far=dep*2;sc.updateProjectionMatrix();sc.updateMatrixWorld()}}
// 라이더 둘레만 찍는 고해상도 그림자
const zn=low?1024:2048,s2=rt(zn,zn);U.uS2.value=s2.depthTexture;U.uR2.value=zn;let near2=[];
function nearShadow(){const v=dyn.map(o=>o.visible);for(const o of dyn)o.visible=near2.includes(o)&&v[dyn.indexOf(o)];world.visible=false;aim(V3(P.x+Math.sin(P.h)*7,P.y,-(P.u+Math.cos(P.h)*7)),low?17:24,70,zn);castTo(s2,U.uM2);world.visible=true;dyn.forEach((o,i)=>o.visible=v[i])}
// 주변 풍경을 담는 반사 큐브맵: 한 번에 한 면씩 갱신한다
let cb=null,envI=0,envT=0;function envStep(all){if(!post)return;if(!cb){const o={type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter},n=low?96:192;cb=[0,1].map(()=>new THREE.CubeCamera(1.2,5000,new THREE.WebGLCubeRenderTarget(low?64:128,o)));all=true}
 if(!all&&(envT++%(low?3:2)))return;const c=cb[1],T=c.renderTarget;if(all||envI===0){envI=0;c.position.set(P.x,P.y+1.7,-P.u);c.updateMatrixWorld(true)}
 const v=dyn.map(o=>o.visible);for(const o of dyn)o.visible=false;const e=U.uEx.value,k=U.uEk.value;U.uEx.value=1;U.uEk.value=0;U.uPost.value=1;
 do{T.texture.generateMipmaps=envI===5;R.setRenderTarget(T,envI);R.clear();R.render(scene,c.children[envI]);envI++}while(all&&envI<6);R.setRenderTarget(null);
 U.uEx.value=e;U.uEk.value=k;dyn.forEach((o,i)=>o.visible=v[i]);if(envI>5){envI=0;cb.reverse();U.uEnv.value=cb[0].renderTarget.texture;U.uEk.value=1}}
function farShadow(){const c=V3(0,0,-CT.mid),[a0,a1,b0,b1]=CT.shadow;aim(c,0,14000);const inv=sc.matrixWorld.clone().invert(),b=new THREE.Box3();for(const x of[a0,a1])for(const y of[0,480])for(const z of[-b0,-b1])b.expandByPoint(V3(x,y,z).applyMatrix4(inv));
 sc.left=b.min.x;sc.right=b.max.x;sc.bottom=b.min.y;sc.top=b.max.y;sc.near=-b.max.z-50;sc.far=-b.min.z+50;sc.updateProjectionMatrix();for(const o of dyn)o.visible=false;castTo(s1,U.uM1);for(const o of dyn)o.visible=true}

let hm=null;function heightMap(){hm&&hm.dispose();const[a,b,e,f]=CT.shadow,W2=CT.sh[0]/2,H2=CT.sh[1]/2;hm=new THREE.WebGLRenderTarget(W2,H2,{generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter});
 const o=scene.overrideMaterial,k=new THREE.OrthographicCamera(-(b-a)/2,(b-a)/2,(f-e)/2,-(f-e)/2,1,2000);k.layers.set(1);k.up.set(0,0,-1);k.position.set((a+b)/2,1500,-(e+f)/2);k.lookAt((a+b)/2,0,-(e+f)/2);k.updateMatrixWorld();
 const v=dyn.map(x=>x.visible);for(const x of dyn)x.visible=false;const pk=W.pk.map(q=>[q[1].visible,q[2].visible]);for(const q of W.pk)q[1].visible=q[2].visible=false;
 scene.overrideMaterial=mHeight;const cc=R.getClearColor(new THREE.Color()).clone(),ca=R.getClearAlpha();R.setClearColor(0,0);U.uH.value=null;R.setRenderTarget(hm);R.clear();R.render(scene,k);R.setRenderTarget(null);R.setClearColor(cc,ca);scene.overrideMaterial=o;
 dyn.forEach((x,i)=>x.visible=v[i]);W.pk.forEach((q,i)=>{q[1].visible=pk[i][0];q[2].visible=pk[i][1]});U.uH.value=hm.texture;U.uHb.value.set(a,-f,1/(b-a),1/(f-e))}

// ---------- 시간대 ----------
const T=[['낮',[.34,.54,.77],[2.84,2.64,2.36],[.070,.150,.33],[.30,.375,.45],[.21,.255,.33],0,1/9000],
 ['노을',[-.86,.20,.34],[2.35,1.22,.60],[.09,.15,.33],[.74,.40,.22],[.27,.26,.34],.42,1/11000],
 ['밤',[-.35,.72,.40],[.13,.17,.26],[.006,.012,.032],[.092,.074,.086],[.065,.075,.115],1,1/9000],
 ['오후',[-.74,.43,.52],[3.55,2.62,1.66],[.080,.165,.33],[.56,.50,.45],[.185,.225,.30],0,1/5600]];
const pick=(e,i)=>[...e.children].forEach((b,k)=>b.setAttribute('aria-pressed',k===i));const WX=['맑음','비','눈','안개'];let wx=0;function setWx(i){wx=i;U.uWet.value=i===1?1:0;U.uSnow.value=i===2?1:0;pick($('wxs'),i);setTime(tod)}
const W0={};let tod=0;function setTime(i){tod=i;const t=T[i];U.uSun.value.set(...t[1]).normalize();U.uSunC.value.set(...t[2]);U.uTop.value.set(...t[3]);U.uHor.value.set(...t[4]);U.uAmb.value.set(...t[5]);U.uNight.value=t[6];U.uFog.value=t[7];if(wx){const n=t[6],k=wx===3?.75:.16;U.uSunC.value.multiplyScalar(k);U.uHor.value.set(.42,.46,.50).multiplyScalar(1-.86*n);U.uTop.value.set(.27,.31,.36).multiplyScalar(1-.9*n);U.uFog.value=wx===3?1/900:wx===2?1/2600:1/3800}W.sun=U.uSunC.value.clone();W.amb=U.uAmb.value.clone().multiplyScalar(wx===1||wx===2?1.25:1);pick($('tods'),i);envDirty=true;if(ready)farShadow()}

// ---------- 자전거와 라이더 ----------
const bike=new THREE.Group(),wh=[],leg=[],arm=[];
{const P=new Prop(),f='#d8232a',k='#17181a',sv='#b9bec2';
 const BB=[0,.29,-.02],ST=[0,.80,-.20],HT=[0,.80,.40],HB=[0,.62,.46],RA=[0,.34,-.50],FA=[0,.34,.62];
 P.rod(BB,ST,.020,f,1,8);P.rod(BB,HB,.026,f,1,8);P.rod(ST,HT,.019,f,1,8);P.rod(HB,HT,.022,f,1,8);P.rod(ST,[0,.93,-.245],.014,sv,9,6);P.ball(.10,0,.95,-.25,k,0,.75,.35,1.35);
 for(const s of[-1,1]){P.rod([s*.02,.29,-.02],[s*.06,.34,-.50],.010,f,1,6);P.rod([s*.02,.78,-.19],[s*.06,.34,-.50],.009,f,1,6);P.rod([s*.035,.61,.465],[s*.05,.34,.62],.012,k,0,6);P.rod([0,.94,.40],[s*.27,.99,.36],.013,k,0,6);P.rod([s*.20,.985,.365],[s*.29,.99,.33],.019,'#333',0,6)}
 P.rod(HT,[0,.95,.39],.016,k,0,6);P.box(.05,.05,.03,0,.72,-.25,'#ff2018',4);P.box(.06,.05,.05,0,.90,.47,'#fff',3);
 // 앞 바구니(철망), 짐받이, 흙받이
 {const x=.17,y0=.70,y1=.90,z0=.47,z1=.73,q=(a,b,c=.0045)=>P.rod(a,b,c,'#2b2d2f',0,4);for(const y of[y0,(y0+y1)/2,y1]){const k=y===y1?1:.88,c=y===y1?.008:.0045;q([-x*k,y,z0],[x*k,y,z0],c);q([-x*k,y,z1*k+.07*(1-k)],[x*k,y,z1*k+.07*(1-k)],c);for(const s of[-1,1])q([s*x*k,y,z0],[s*x*k,y,z1*k+.07*(1-k)],c)}for(let i=0;i<=8;i++){const t=-1+i/4;q([t*x*.88,y0,z0],[t*x,y1,z0]);q([t*x*.88,y0,.65],[t*x,y1,z1]);if(i<7)for(const s of[-1,1])q([s*x*.88,y0,z0+i*.03],[s*x,y1,z0+i*.043])}for(let i=0;i<7;i++)q([-x*.88,y0,z0+i*.03],[x*.88,y0,z0+i*.03]);P.rbox(.22,.13,.17,0,.775,.57,'#8a6a45',15)}
 for(const s of[-1,1]){P.rod([s*.055,.72,-.24],[s*.055,.725,-.72],.007,k,0,5);P.rod([s*.055,.72,-.68],[s*.055,.35,-.52],.006,k,0,5)}for(let i=0;i<5;i++)P.rod([-.055,.725,-.34-i*.09],[.055,.725,-.34-i*.09],.005,k,0,4);
 for(const[z,t0,t1]of[[-.50,.5,2.9],[.62,.9,2.6]]){const m=new THREE.Matrix4().makeRotationY(-Math.PI/2).setPosition(0,.34,z);P.add(new THREE.TorusGeometry(.365,.022,5,18,t1-t0).rotateZ(t0+(z>0?0:-.25)),'#202224',0,m)}
 P.rbox(.07,.045,.03,0,.70,-.735,'#e01810',4);
 // 몸통: 단면을 이어 옷 모양으로
 const jk='#b98a2c',jd='#2a2f36',sk='#c98f6b',bp='#26443f';
 P.body([[.962,0,-.23,.150,.130],[.968,0,-.228,.172,.152],[1.03,0,-.21,.168,.142],[1.10,0,-.175,.146,.116],[1.20,0,-.115,.152,.114],[1.30,0,-.045,.172,.118],[1.38,0,.015,.186,.116],[1.435,0,.050,.160,.098],[1.475,0,.075,.092,.074],[1.51,0,.090,.066,.062]],jk,11,18);
 P.body([[.915,0,-.225,.09,.10],[.955,0,-.228,.160,.142],[1.0,0,-.22,.158,.132],[1.01,0,-.215,.12,.10]],'#1f2836',11,16);
 for(const s of[-1,1]){const S=[s*.185,1.395,.045],E=[s*.262,1.175,.190],H=[s*.245,1.015,.345];P.ball(.068,...S,jk,11,1,1,1,10);P.rod(S,E,.062,jk,11,10,.048);P.ball(.049,...E,jk,11,1,1,1,10);P.rod(E,H,.048,jk,11,10,.036);P.rod([s*.247,1.035,.325],[s*.244,1.005,.355],.040,jd,11,9,.038);P.rbox(.075,.055,.105,s*.243,1.0,.372,'#1c1d20',15,.25,.7);
  P.rod([s*.10,1.475,.035],[s*.125,1.37,.125],.020,bp,11,6);P.rod([s*.125,1.37,.125],[s*.145,1.20,.02],.020,bp,11,6)}
 // 배낭
 P.rbox(.285,.40,.15,0,1.275,-.215,bp,11,-.50,.42);P.rbox(.225,.19,.07,0,1.20,-.325,'#1e3733',11,-.50,.42);P.rbox(.25,.07,.13,0,1.455,-.125,'#1e3733',11,-.50,.5);P.rod([-.045,1.50,-.10],[.045,1.50,-.10],.010,'#141617',0,5);P.rod([-.095,1.275,-.352],[.095,1.275,-.352],.0055,'#c9ced1',9,4);P.box(.05,.03,.006,0,1.215,-.366,'#dfe3e4',0,0);for(const s of[-1,1])P.rbox(.05,.17,.09,s*.15,1.18,-.245,'#1e3733',11,-.5,.5);
 // 목, 머리, 헬멧
 P.body([[1.47,0,.075,.056,.056],[1.53,0,.098,.052,.054],[1.57,0,.112,.055,.060]],sk,15,12);P.body([[1.475,0,.078,.075,.070],[1.515,0,.088,.066,.064]],jd,11,14);
 P.body([[1.535,0,.155,.030,.030],[1.56,0,.145,.058,.066],[1.60,0,.135,.072,.086],[1.65,0,.130,.078,.094],[1.70,0,.128,.077,.092],[1.73,0,.125,.05,.06]],sk,15,16);
 P.rod([0,1.640,.222],[0,1.605,.238],.012,sk,15,6,.016);for(const s of[-1,1])P.rbox(.018,.048,.032,s*.080,1.635,.120,sk,15,0,.7);
 P.body([[1.575,0,.075,.045,.035],[1.61,0,.085,.074,.062],[1.67,0,.095,.083,.080],[1.70,0,.10,.08,.08]],'#1d1512',15,14);
 P.body([[1.668,0,.122,.094,.122],[1.690,0,.120,.108,.143],[1.725,0,.116,.110,.146],[1.765,0,.110,.099,.132],[1.798,0,.105,.075,.103],[1.818,0,.100,.040,.058],[1.823,0,.100,.01,.015]],'#e4e5e2',16,22);
 for(const x of[-.060,-.021,.021,.060])for(const[z0,z1]of[[-.02,.045],[.065,.14],[.16,.215]]){const y=z=>{const a=(z-.108)/.150,b=x/.112;return 1.690+.137*Math.sqrt(Math.max(0,1-a*a-b*b))};P.rod([x,y(z0)-.004,z0],[x,y(z1)-.004,z1],.0095,'#15171a',0,6)}
 P.body([[1.660,0,.122,.096,.124],[1.674,0,.122,.098,.128]],'#1a1c1f',0,20);for(const s of[-1,1])P.rod([s*.088,1.68,.12],[s*.030,1.555,.15],.0045,'#17181a',0,4);P.rbox(.15,.035,.03,0,1.652,.215,'#0f1114',2,0,.6);P.rbox(.05,.022,.016,0,1.70,-.022,'#d01a12',4);
 bike.add(P.mesh());
 for(const z of[-.50,.62]){const w=new Prop();w.add(new THREE.TorusGeometry(.322,.021,9,40).rotateY(Math.PI/2),'#141414');w.add(new THREE.TorusGeometry(.300,.010,6,36).rotateY(Math.PI/2),sv,9);for(let i=0;i<16;i++){const a=i/16*6.283;w.rod([(i&1?.025:-.025),0,0],[0,Math.sin(a)*.3,Math.cos(a)*.3],.0016,sv,9,3)}w.rod([-.05,0,0],[.05,0,0],.022,sv,9,8);const m=w.mesh();m.position.set(0,.34,z);wh.push(m);bike.add(m)}
 const c=new Prop();c.add(new THREE.CylinderGeometry(.09,.09,.006,20).rotateZ(Math.PI/2),sv,9,new THREE.Matrix4().setPosition(.045,0,0));for(const s of[-1,1]){c.rod([s*.06,0,0],[s*.075,s*.17,0],.012,sv,9,6);c.box(.09,.018,.07,s*.12,s*.17,0,k)}const cm=c.mesh();cm.position.set(...BB);bike.crank=cm;bike.add(cm);
 const pt='#1f2836';for(const s of[-1,1]){const a=new Prop().body([[0,0,0,.092,.096],[.25,0,0,.092,.094],[.6,0,0,.078,.080],[.92,0,0,.064,.068],[1.03,0,0,.055,.058]],pt,11,12).mesh(),b=new Prop().body([[-.04,0,0,.054,.058],[.10,0,0,.062,.066],[.32,0,-.008,.060,.064],[.62,0,0,.047,.050],[.80,0,0,.047,.050]],pt,11,12).body([[.79,0,0,.035,.038],[1,0,0,.032,.036]],'#e7e5de',11,10).mesh(),h=new Prop().rbox(.088,.075,.255,0,.028,.045,'#e9e8e3',15,0,.55).rbox(.092,.030,.268,0,-.006,.045,'#f7f6f2',0,0,.45).rbox(.07,.05,.10,0,.062,-.02,'#c9c8c2',15,0,.6).mesh();leg.push([s,a,b,h]);bike.add(a,b,h)}
 scene.add(bike)}
const up=V3(0,1,0),A=V3(),B=V3(),D=V3();
const bone=(m,a,b)=>{D.subVectors(b,a);const l=D.length();m.position.copy(a);m.scale.set(1,l,1);m.quaternion.setFromUnitVectors(up,D.divideScalar(l))};
function pedal(ph){bike.crank.rotation.x=ph;for(const[s,a,b,h]of leg){const t=ph+(s>0?0:Math.PI);A.set(s*.10,.99,-.20);const fy=.29+Math.cos(t)*.17+.075,fz=-.02+Math.sin(t)*.17-.03;B.set(s*.12,fy,fz);
 const dy=fy-A.y,dz=fz-A.z,d=Math.hypot(dy,dz),l1=.44,l2=.43,k=(d*d+l1*l1-l2*l2)/(2*d),q=Math.sqrt(Math.max(0,l1*l1-k*k));const kn=V3(s*.13,A.y+dy/d*k+ -dz/d*q*-1,A.z+dz/d*k+-dy/d*q);bone(a,A,kn);bone(b,kn,B);h.position.set(s*.12,fy-.05,fz+.03)}}

let rainL,snowP;{const n=low?1500:3200,q=[],z=[];for(let i=0;i<n;i++){const a=[Math.random()*28,Math.random()*22,Math.random()*28];q.push(...a,0,...a,.5)}for(let i=0;i<n;i++)z.push(Math.random()*28,Math.random()*22,Math.random()*28,2);
 const mk=(v,C)=>{const g=new THREE.BufferGeometry();g.setAttribute('q',new THREE.Float32BufferAttribute(v,4));g.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(v.length/4*3),3));const o=new C(g,mRain);o.frustumCulled=false;o.renderOrder=20;o.visible=false;scene.add(o);return o};rainL=mk(q,THREE.LineSegments);snowP=mk(z,THREE.Points)}
// ---------- 거리 소품: 차, 사람, 가로수, 가로등 ----------
const lerpT=(T,z)=>{if(z<=T[0][0])return T[0][1];for(let i=1;i<T.length;i++)if(z<=T[i][0]){const a=T[i-1],b=T[i];return a[1]+(b[1]-a[1])*(z-a[0])/(b[0]-a[0])}return T[T.length-1][1]};
function carGeo(kind,far=0){Prop.q=far?2:1;const P=new Prop(),bus=kind===2,mir=(x,y,z)=>[[x,y,z],[-x,y,z]];
 const wheel=(x,z,R)=>{const s=Math.sign(x),m=o=>new THREE.Matrix4().setPosition(x+s*o,R,z);if(far){P.add(new THREE.CylinderGeometry(R,R,.22,9).rotateZ(Math.PI/2),'#17181a',0,m(0));P.add(new THREE.CylinderGeometry(R*.6,R*.6,.02,7).rotateZ(Math.PI/2),'#8c9094',9,m(.105));return}P.add(new THREE.CylinderGeometry(R,R,.22,16).rotateZ(Math.PI/2),'#17181a',0,m(0));P.add(new THREE.CylinderGeometry(R*.66,R*.66,.02,14).rotateZ(Math.PI/2),'#3a3d40',0,m(.105));for(let i=0;i<5;i++){const t=i/5*6.283;P.rod([x+s*.12,R,z],[x+s*.118,R+Math.sin(t)*R*.60,z+Math.cos(t)*R*.60],.030,'#b4b9bd',9,4)}P.add(new THREE.TorusGeometry(R*.63,.018,4,16).rotateY(Math.PI/2),'#b4b9bd',9,m(.115))};
 if(bus){const L=11.4,W=1.25,sec=[];for(const[z,k,yb,yt]of[[-L/2,.93,.42,2.92],[-L/2+.10,.985,.34,3.02],[-L/2+.35,1,.32,3.06],[L/2-.5,1,.32,3.06],[L/2-.14,.985,.34,2.98],[L/2,.93,.42,2.84]]){const h=[[W*k,yb],[W*k,yb+.35],[W*k,1.3],[W*k*.995,2.45],[W*k*.97,yt-.16],[W*k*.88,yt-.03],[W*k*.6,yt],[0,yt+.02]];sec.push([...h.map(q=>[q[0],q[1],z]),...h.slice(0,-1).reverse().map(q=>[-q[0],q[1],z])])}P.skin(sec,'#ffffff',1,false,true);
  for(const s of[-1,1]){P.box(.03,.98,L-1.5,s*(W+.002),1.92,-.15,'#0d1013',2);for(let i=0;i<8;i++)P.box(.045,.98,.07,s*(W+.004),1.92,-4.6+i*1.29,'#14171a',0);P.box(.03,.16,L-.8,s*(W+.004),.62,0,'#e9eaea',0);P.box(.05,.06,L-.9,s*(W+.004),1.40,0,'#1a1d20',0);for(const z of[-3.35,3.45]){P.add(new THREE.CylinderGeometry(.56,.56,.05,18).rotateZ(Math.PI/2),'#0c0d0e',0,new THREE.Matrix4().setPosition(s*(W+.005),.52,z));wheel(s*(W-.10),z,.48)}P.rod([s*W,2.35,L/2-.2],[s*(W+.32),2.15,L/2+.22],.025,'#15171a',0,5);P.rbox(.10,.36,.10,s*(W+.32),2.0,L/2+.22,'#15171a',0)}
  for(const z of[1.0,4.75])for(const o of[-.34,.34]){P.box(.05,1.95,.62,-(W+.012),1.42,z+o,'#101418',2);P.box(.06,2.0,.04,-(W+.012),1.42,z+o*2,'#1b1e21',0)}
  P.rbox(2.26,1.42,.10,0,1.93,L/2+.005,'#0c0f12',2,0,.2);P.box(1.7,.24,.05,0,2.72,L/2+.01,'#15120a',0);P.box(1.3,.13,.05,0,2.72,L/2+.025,'#ffb52e',3);P.rbox(2.1,.85,.10,0,2.05,-L/2-.005,'#0c0f12',2,0,.2);P.box(1.2,.5,.04,0,.95,-L/2-.02,'#23272a',0);P.rbox(1.5,.25,2.6,0,3.12,-1.6,'#d9dcdc',0);P.box(2.4,.2,L-.2,0,.36,0,'#191b1d',0);P.box(.5,.13,.03,0,.62,L/2+.04,'#e8e6dc');P.box(.5,.13,.03,0,.58,-L/2-.04,'#e8e6dc');
  for(const s of[-1,1]){P.rbox(.42,.17,.10,s*.88,.80,L/2+.0,'#fffbe8',3);P.rbox(.17,.42,.08,s*1.0,1.05,-L/2-.0,'#c41414',4)}Prop.q=0;return P.geo()}
 const su=kind===1,t=su?.20:0,TY=su?[[-2.24,.86],[-2.16,1.10],[-1.7,1.16],[.95,1.13],[1.5,1.08],[2.0,.98],[2.2,.80],[2.27,.62]]:[[-2.30,.72],[-2.20,.93],[-1.75,.99],[-1.2,.985],[1.0,.94],[1.6,.87],[2.05,.75],[2.22,.62],[2.28,.50]],HW=[[-2.30,.66],[-2.18,.80],[-1.7,.90],[-.6,.925],[.8,.925],[1.6,.905],[2.05,.82],[2.2,.73],[2.28,.60]],yb=.30+t*.3;
 const zs=far?[-2.29,-2.15,-1.6,.2,1.3,1.9,2.15,2.27]:[-2.29,-2.24,-2.12,-1.85,-1.4,-.7,.2,1.0,1.5,1.85,2.08,2.2,2.27],S=[];
 for(const z of zs){const h=lerpT(TY,z),w=lerpT(HW,z),e=z<-2.2||z>2.18?.10:0,b=yb+e,q=[[w*.93,b],[w*.985,b+(h-b)*.18],[w,b+(h-b)*.45],[w*.992,b+(h-b)*.68],[w*.955,h-.055],[w*.86,h-.012],[w*.5,h+.012],[0,h+.02]];S.push([...q.map(v=>[v[0],v[1],z]),...q.slice(0,-1).reverse().map(v=>[-v[0],v[1],z])])}
 P.skin(S,'#ffffff',1,false,true);
 // 유리와 지붕
 const RY=su?[[-2.08,1.16],[-1.95,1.48],[-1.72,1.68],[-1.2,1.75],[-.2,1.755],[.35,1.70],[.75,1.47],[1.18,1.13]]:[[-1.98,1.0],[-1.55,1.20],[-1.15,1.36],[-.7,1.445],[-.1,1.46],[.35,1.42],[.8,1.21],[1.30,.94]],zz=RY.map(q=>q[0]),G=[],R=[];
 const yR=z=>lerpT(RY,z),mx=su?1.755:1.46;for(const z of zz){const y=yR(z),b=Math.min(lerpT(TY,z)-.03,y),f=(y-b)/(mx-.95-t),w=.80,wt=w-(.19-t*.35)*Math.max(0,f),q=[[w,b],[w*.5+wt*.5+.012,b+(y-b)*.5],[wt+.005,y-.07*Math.max(0,f)],[wt*.88,y-.012],[wt*.45,y+.012],[0,y+.018]];G.push([...q.map(v=>[v[0],v[1],z]),...q.slice(0,-1).reverse().map(v=>[-v[0],v[1],z])])}
 P.skin(G,'#0b0e11',2);
 {const a=su?-1.86:-1.12,b=.40,N=6;for(let i=0;i<=N;i++){const z=a+(b-a)*i/N,y=yR(z)+.012,wt=.80-(.19-t*.35)*Math.max(0,(y-lerpT(TY,z)+.02)/(mx-.95-t))+.008;const q=[[wt,y-.085],[wt*.97,y-.04],[wt*.86,y-.004],[wt*.45,y+.014],[0,y+.02]];R.push([...q.map(v=>[v[0],v[1],z]),...q.slice(0,-1).reverse().map(v=>[-v[0],v[1],z])])}P.skin(R,'#ffffff',1)}
 for(const s of[-1,1]){const by=lerpT(TY,.9)-.02,cy=lerpT(TY,-1.5)-.02,tw=.655+t*.33;P.rod([s*.80,by,1.17],[s*tw,mx-.08,.36],.032,'#ffffff',1,5,.028);P.rod([s*.795,by,-.34],[s*(tw+.005),mx-.05,-.38],.030,'#0e1012',0,5);if(su){P.rod([s*.80,cy,-1.35],[s*tw,mx-.07,-1.28],.035,'#ffffff',1,5);P.rod([s*.79,cy,-2.02],[s*tw,mx-.12,-1.80],.055,'#ffffff',1,5)}else P.rod([s*.79,cy,-1.72],[s*(tw+.01),mx-.09,-1.02],.060,'#ffffff',1,6,.045);
  for(const z of[1.42,-1.42]){P.add(new THREE.CylinderGeometry(.40+t*.2,.40+t*.2,.03,far?9:18).rotateZ(Math.PI/2),'#0b0c0d',0,new THREE.Matrix4().setPosition(s*lerpT(HW,z)*.992,.37+t*.2,z));wheel(s*(lerpT(HW,z)-.115),z,.33+t*.18)}
  P.rbox(.17,.12,.10,s*.99,lerpT(TY,.8)+.07,.86,'#ffffff',1);P.box(.012,.012,2.5,s*.795,by+.035,-.1,'#a9adb0',9);if(!far)for(const z of[-.36,.86,-1.32])P.box(.008,.46,.012,s*.926,.70+t,z>0?.86:z,'#1a1b1c');if(!far)for(const z of[-.62,.52])P.rbox(.03,.03,.17,s*.928,.84+t,z,'#ffffff',1);P.box(.05,.10,2.25,s*.90,yb+.02,0,'#141517');
  P.rbox(.34,.13,.22,s*.60,.665+t*.95,2.13,'#fdfbf0',3,.1,.55);P.rbox(.32,.13,.14,s*.63,.82+t*.95,-2.215,'#b81010',4,0,.5)}
 P.rbox(.92,.17,.10,0,.475+t*.8,2.235,'#101214',0);P.box(1.35,.10,.10,0,yb+.13,2.19,'#141618',0);P.box(.46,.11,.02,0,.50+t,2.295,'#ece9de');P.box(.46,.11,.02,0,.70+t,-2.305,'#ece9de');P.box(1.3,.14,.08,0,yb+.13,-2.22,'#17191b');P.rod([.5,yb+.02,-2.2],[.5,yb+.02,-2.32],.03,'#8a8d90',9,7);
 if(kind===3){P.rbox(.62,.15,.20,0,1.555,-.12,'#fff3cf',3,0,.4)}
 Prop.q=0;return P.geo()}
function manGeo(k){const P=new Prop(),sk='#c9956f';
 for(const s of[-1,1]){const L=s<0?7:8;P.rod([s*.085,.90,0],[s*.09,.48,.01],.088,'#8d95a8',L,9,.066);P.rod([s*.09,.49,.01],[s*.09,.08,0],.066,'#8d95a8',L,9,.046);P.box(.095,.08,.26,s*.09,.045,.055,k===1?'#e8e6e0':'#1b1b1b',L,0,.8);
  const A=s<0?20:21;P.ball(.068,s*.195,1.41,0,'#ffffff',A,1,1,1,8);P.rod([s*.20,1.41,0],[s*.235,1.13,-.01],.056,'#ffffff',A,8,.047);P.rod([s*.235,1.14,-.01],[s*.235,.90,.05],.046,'#ffffff',A,8,.037);P.ball(.045,s*.235,.86,.06,sk,A===20?22:23,.8,1.2,1,7)}
 P.rod([0,.86,0],[0,1.12,0],.150,'#ffffff',25,11,.142);P.rod([0,1.12,0],[0,1.40,0],.142,'#ffffff',25,11,.178);P.ball(.178,0,1.40,0,'#ffffff',25,1.08,.52,.74,11);
 P.rod([0,1.44,0],[0,1.55,.01],.052,sk,24,8);P.ball(.102,0,1.625,.012,sk,24,.88,1.18,1,11);P.ball(.022,0,1.615,.115,sk,24,.8,1.1,1,6);
 const H=k===1?'#3a2415':'#17120f';P.ball(.112,0,1.665,-.018,H,0,.94,1,1.02,11);
 if(k===1){P.rod([0,1.68,-.06],[0,1.38,-.10],.10,H,0,9,.075);P.rod([0,.95,0],[0,.52,0],.155,'#ffffff',25,11,.235)}
 if(k===2){P.rbox(.30,.42,.17,0,1.22,-.20,'#2c3440',11);P.rod([0,1.70,0],[0,1.76,-.01],.118,'#39465c',0,11,.085);P.box(.15,.015,.12,0,1.695,.14,'#39465c')}
 return P.geo()}
// 0 벤치, 1 쓰레기통, 2 화분, 3 볼라드
function furnGeo(k){const P=new Prop();
 if(k===0){for(let i=0;i<4;i++)P.box(1.7,.035,.09,0,.45,-.17+i*.115,'#7d5a3a',5);for(let i=0;i<3;i++)P.box(1.7,.09,.03,0,.58+i*.13,-.24-i*.03,'#7d5a3a',5);for(const x of[-.7,.7]){P.box(.05,.45,.44,x,.225,0,'#26292b');P.rod([x,.42,-.21],[x,.9,-.31],.022,'#26292b',0,5);P.rod([x,.62,.16],[x,.62,-.24],.018,'#26292b',0,5)}}
 else if(k===1){P.body([[0,0,0,.24,.24],[.05,0,0,.27,.27],[.80,0,0,.28,.28],[.84,0,0,.30,.30],[.90,0,0,.30,.30],[1.0,0,0,.19,.19]],'#3d4a45',13,14);P.box(.30,.10,.05,0,.76,.265,'#0c0d0e');P.box(.24,.18,.01,0,.45,.285,'#cfd3cf')}
 else if(k===2){P.body([[0,0,0,.42,.42],[.46,0,0,.56,.56],[.55,0,0,.58,.58],[.55,0,0,.50,.50]],'#8f8b84',13,16);for(let i=0;i<11;i++){const a=i*2.4,q=.36*Math.sqrt(i/11);P.ball(.17+.05*(i%3),Math.cos(a)*q,.68+.16*(1-q*2)+.05*(i%2),Math.sin(a)*q,['#34491f','#425a26','#2b4020'][i%3],15,1,.85,1,7)}for(let i=0;i<14;i++){const a=i*1.9,q=.42*Math.sqrt((i+3)/17);P.ball(.035,Math.cos(a)*q,.92-q*.32,Math.sin(a)*q,['#d8a7b8','#e6d9c0','#b3546b'][i%3],15,1,1,1,5)}}
 else{for(const x of[-1.5,0,1.5]){P.rod([x,0,0],[x,.86,0],.065,'#33383a',0,10);P.ball(.068,x,.86,0,'#33383a',0,1,.6,1,10);P.rod([x,.70,0],[x,.77,0],.067,'#d9dcdc',0,10)}}
 return P.geo()}
function lampGeo(){const P=new Prop();P.rod([0,0,0],[0,.9,0],.14,'#39423f',0,8,.09);P.rod([0,.9,0],[0,7.6,0],.07,'#4b5552',0,6,.05);P.rod([0,7.4,0],[0,8.2,2.2],.045,'#4b5552',0,5);P.box(.28,.12,.75,0,8.2,2.5,'#5a6461');P.box(.22,.04,.6,0,8.12,2.5,'#ffe2ae',3);return P.geo()}
function poleGeo(){const P=new Prop(),G='#8f8d86',L=34;P.rod([0,0,0],[0,11.5,0],.19,G,0,8,.12);for(const y of[10.9,10.2])P.box(2.2,.10,.10,0,y,0,'#77746c');P.rod([.34,8.0,0],[.34,9.0,0],.26,'#a3a6a4',0,9);P.box(.4,.6,.25,-.3,6.4,0,'#6d706d');for(let y=.5;y<2;y+=.36)P.rod([0,y,0],[0,y+.18,0],.20,'#d9b32a',0,8);
 for(const[x,y,s,r]of[[-1,11,1.0,.016],[0,11,1.1,.016],[1,11,1.0,.016],[-.7,10.3,1.2,.014],[.7,10.3,1.2,.014],[.15,8.6,1.6,.03],[-.15,8.2,1.8,.028],[.1,7.7,1.7,.022]]){let v=null;for(let i=0;i<=6;i++){const f=i/6,q=[x,y-s*4*f*(1-f),f*L];v&&P.rod(v,q,r,'#17181a',0,3);v=q}}return P.geo()}
function sigGeo(){const P=new Prop();P.rod([0,0,0],[0,6.6,0],.13,'#5d6466',0,8,.10);P.rod([0,6.3,0],[-5.2,6.6,0],.08,'#5d6466',0,6,.05);P.box(1.35,.46,.26,-4.4,6.45,-.05,'#1a1c1c');for(const[i,k]of[[0,'#3a0d0a'],[1,'#3a2c08'],[2,'#0fae62']])P.add(new THREE.CylinderGeometry(.15,.15,.05,12).rotateX(Math.PI/2),k,i===2?10:0,new THREE.Matrix4().setPosition(-4.82+i*.42,6.45,-.2));P.box(.4,.8,.24,-.05,2.9,-.12,'#1a1c1c');P.box(.26,.26,.03,-.05,3.08,-.25,'#c4281c',10);return P.geo()}
const inst=(g,m,n)=>{const o=new THREE.InstancedMesh(g,m,n);o.setColorAt(0,new THREE.Color());o.count=0;o.frustumCulled=false;o.layers.enable(1);scene.add(o);dyn.push(o);return o};
const NP=low?420:750,NT=low?380:700,NL=220,NC=low?90:150,NM=low?170:320;
const park=[inst(carGeo(0,1),mProp,NP),inst(carGeo(1,1),mProp,NP)],parkN=[inst(carGeo(0),mProp,60),inst(carGeo(1),mProp,60)],trees=inst(treeGeo(),mTree,NT),lamps=inst(lampGeo(),mProp,NL),mv=[inst(carGeo(0),mProp,NC),inst(carGeo(1),mProp,NC),inst(carGeo(2),mProp,24),inst(carGeo(3),mProp,NC)],men=[0,1,2].map(k=>inst(manGeo(k),mProp,NM)),poles=inst(poleGeo(),mProp,120),sigs=inst(sigGeo(),mProp,70),furn=[0,1,2,3].map(k=>inst(furnGeo(k),mProp,k===2?120:80));
dyn.push(bike);near2=[bike,...men,...parkN,...mv,...furn];
const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),O1=V3(1,1,1),col=new THREE.Color(),paint=['#e8e9ea','#1c1e21','#7d8287','#b9bdc1','#2b3d5c','#6d1a1c','#34453a','#d9d4c5','#0f1012'].map(c=>new THREE.Color(c).convertSRGBToLinear()),cloth=['#33415c','#8c2f39','#e9e4d8','#20242b','#4f6d7a','#c08a3e','#6b705c','#b56576','#f1f1f1'].map(c=>new THREE.Color(c).convertSRGBToLinear()),cab=new THREE.Color('#f7b500').convertSRGBToLinear(),krCab=['#c9ccce','#d9691e','#c9ccce'].map(c=>new THREE.Color(c).convertSRGBToLinear()),krBus=['#1c5fb0','#2f9a4a','#1c5fb0'].map(c=>new THREE.Color(c).convertSRGBToLinear());
const place=(m,i,x,y,u,hd,c)=>{Q.setFromAxisAngle(up,hd);m.setMatrixAt(i,M.compose(V3(x,y===G0?gndY(x,u):y,-u),Q,O1));c&&m.setColorAt(i,c)};
const near=(x,u,r)=>{const s=new Set();for(let a=Math.floor((x-r)/128);a<=Math.floor((x+r)/128);a++)for(let b=Math.floor((u-r)/128);b<=Math.floor((u+r)/128);b++)for(const g of W.sgrid.get(a*4096+b)||[])s.add(g);return s};
const at=(s,d)=>{const S=s.S;let i=1;while(i<S.length-1&&d>S[i])i++;const l=S[i]-S[i-1]||1,f=(d-S[i-1])/l,a=s.p[i-1],b=s.p[i];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,(b[0]-a[0])/l,(b[1]-a[1])/l]};
let fx=1e9,fu=1e9;
function dress(x,u){if(Math.hypot(x-fx,u-fu)<45)return;fx=x;fu=u;const L=[[],[],[],[],[],[]],F=[[],[],[],[]];const rr=low?230:330;
 for(const s of near(x,u,rr)){if(s.br||s.L<34)continue;const e0=(s.E?Math.max(s.E[0],1):4)+7,e1=(s.E?Math.max(s.E[1],1):4)+7;const kr=CT.kr,inP=kr?s.h>5:Math.abs(s.p[0][0]+355)<430&&s.p[0][1]>7990&&s.p[0][1]<12030;
  if(kr&&CT.pole&&s.h<4.3&&s.L>40)for(let d=6,i=0;d<s.L-36;d+=34,i++){const[a,b,dx,du]=at(s,d),e=at(s,d+34);if(e[2]*dx+e[3]*du<.992)continue;const o=s.h+.45,X=a+du*o,Y=b-dx*o,D=(X-x)**2+(Y-u)**2;if(D<190*190&&hitB(X,Y)<0)L[4].push([D,X,Y,Math.atan2(dx,-du)])}
  if(s.E&&s.h>(kr?4.6:4))for(const[z,q,k]of[[0,s.E[0],-1],[1,s.E[1],1]]){if(q<0||s.L<45||(s.one&&!z))continue;const[a,b,dx,du]=at(s,z?s.L-q-.4:q+.4),o=(s.h+.7)*k,X=a+du*o,Y=b-dx*o,D=(X-x)**2+(Y-u)**2;if(D<260*260&&hitB(X,Y)<0)L[5].push([D,X,Y,Math.atan2(dx*k,-du*k)])}
  if(!inP)for(let d=e0,i=0;d<s.L-e1;d+=5.9,i++)for(const z of[-1,1]){const h=hash(s.id*3.7+i*1.13+z*.4);if(h<(kr?.55:.24)||(s.h>8&&z<0)||s.h<(kr?2.5:3)||(kr&&s.h<3.6&&z<0))continue;const[a,b,dx,du]=at(s,d),o=(s.h-1.05)*z,X=a+du*o,Y=b-dx*o,D=(X-x)**2+(Y-u)**2;if(D<rr*rr&&(!kr||hitB(X,Y)<0))L[h>.62?1:0].push([D,X,Y,Math.atan2(dx,-du)+(z<0?Math.PI:0),h])}
  if(s.h>3.3)for(let d=e0+5,i=0;d<s.L-e1;d+=13,i++)for(const z of[-1,1]){const h=hash(s.id*5.1+i*3.7+z*1.7);if(h>.62)continue;const k=h<.17?0:h<.27?1:h<.50?2:3,[a,b,dx,du]=at(s,d),o=(s.h+(k===3?.55:k===1?1.3:2.0))*z,X=a+du*o,Y=b-dx*o,D=(X-x)**2+(Y-u)**2;if(D<150*150&&hitB(X,Y)<0&&hitB(a+du*(s.h+3.6)*z,b-dx*(s.h+3.6)*z)<0&&!W.roadNear(X,Y,.4))F[k].push([D,X,Y,k===3?Math.atan2(-du,-dx)+Math.PI/2*0:Math.atan2(du*z,dx*z)+Math.PI*0])}
  for(let d=e0,i=0;d<s.L-e1+4;d+=11,i++)for(const z of(s.one?[1]:[-1,1])){const h=hash(s.id*1.9+i*2.3+z);const[a,b,dx,du]=at(s,d),o=(s.h+1.5)*z,X=a+du*o,Y=b-dx*o,D=(X-x)**2+(Y-u)**2;if(D>rr*rr||(kr&&(s.h<3.4||W.roadNear(X,Y,.2))))continue;
   if(h<(s.h>8?.38:.62)&&(kr||!(X>-640&&X<-300&&Y>6450&&Y<7200))){if(hitB(X,Y)<0)L[2].push([D,X,Y,.62+h*.5])}else if(i%3===0&&(!kr||hitB(X,Y)<0))L[3].push([D,X,Y,Math.atan2(-du*z,-dx*z)])}}
 if(W.hill&&(hy(x,u)>1||hy(x+90,u)+hy(x-90,u)+hy(x,u+90)+hy(x,u-90)>1))for(let a=-15;a<=15;a++)for(let b=-15;b<=15;b++){const X=Math.round(x/9+a)*9,Y=Math.round(u/9+b)*9,h=hash(X*.37+Y*1.31);if(h<.62&&hy(X,Y)>1.5&&hitB(X,Y)<0&&!W.roadNear(X,Y,2)){const X2=X+h*7,Y2=Y+hash(h*99)*7;if(CT.clear){const q=loc(CT.clear[0],CT.clear[1]);if(Math.hypot(X2-q[0],Y2-q[1])<CT.clear[2])continue}L[2].push([(X2-x)**2+(Y2-u)**2,X2,Y2,.65+h])}}
 if(W.clr)for(const k of[0,1,2,3])L[k]=L[k].filter(a=>Math.hypot(a[1]-W.clr[0],a[2]-W.clr[1])>(k===2?12:9.5));
 for(const l of L)l.sort((a,b)=>a[0]-b[0]);
 F.forEach((l,k)=>{l.sort((a,b)=>a[0]-b[0]);const m=furn[k],n=Math.min(m.instanceMatrix.count,l.length);for(let i=0;i<n;i++)place(m,i,l[i][1],G0,l[i][2],l[i][3]);m.count=n;m.instanceMatrix.needsUpdate=true});
 W.pk=[...L[0],...L[1]].filter(q=>q[0]<14400);
 for(const k of[0,1]){const m=park[k],q=parkN[k],l=L[k];let i=0,c=0;for(;i<l.length&&c<60&&l[i][0]<(low?3600:6400);i++,c++){const[,X,Y,hd,h]=l[i];place(q,c,X,G0,Y,hd,paint[Math.floor(h*977)%9])}q.count=c;let n=0;for(;i<l.length&&n<NP;i++,n++){const[,X,Y,hd,h]=l[i];place(m,n,X,G0,Y,hd,paint[Math.floor(h*977)%9])}m.count=n;for(const o of[m,q])o.instanceMatrix.needsUpdate=o.instanceColor.needsUpdate=true}
 {const n=Math.min(NT,L[2].length);for(let i=0;i<n;i++)setTree(trees,i,L[2][i][1],L[2][i][2],L[2][i][3],gndY(L[2][i][1],L[2][i][2]));trees.count=n;trees.instanceMatrix.needsUpdate=trees.instanceColor.needsUpdate=true}
 for(const[m,k,N]of[[poles,4,120],[sigs,5,70]]){const n=Math.min(N,L[k].length);for(let i=0;i<n;i++)place(m,i,L[k][i][1],G0,L[k][i][2],L[k][i][3]);m.count=n;m.instanceMatrix.needsUpdate=true}
 {const n=Math.min(NL,L[3].length);for(let i=0;i<n;i++)place(lamps,i,L[3][i][1],G0,L[3][i][2],L[3][i][3]);lamps.count=n;lamps.instanceMatrix.needsUpdate=true}}
// 움직이는 차와 사람
const cars=[],folk=[];
function spawn(o,x,u,r0,r1,man){const l=[...near(x,u,r1)];for(let t=0;t<14;t++){const s=l[Math.random()*l.length|0];if(!s||s.L<20||(man&&s.br))continue;const d=Math.random()*s.L,[a,b]=at(s,d),D=Math.hypot(a-x,b-u);if(D<r0||D>r1)continue;if(!man&&(s.h<(CT.kr?3.6:3.2)||hy(a,b)>1))continue;
  o.s=s;o.d=d;o.dir=s.one&&!man?1:Math.random()<.5?1:-1;o.z=Math.random()<.5?1:-1;o.lane=Math.random();if(man){if(s.one)o.z=1;const H=(s.h+1.7+o.lane*3.4)*o.z,q=at(s,d);if(CT.kr&&W.roadNear(q[0]+q[3]*H,q[1]-q[2]*H,-.2)&&s.h>3)continue}o.v=man?1+Math.random()*.7:7+Math.random()*5;o.w=o.v;return o}return null}
function lane(o){const h=o.s.h;if(o.s.br)return CT.kr?1.9+Math.floor(o.lane*Math.max(1,(o.s.br.w/2-2)/3.3|0))*3.3:h<9?5.5:6+Math.floor(o.lane*2)*3.1;if(o.s.one){const n=Math.max(1,Math.floor(h*2/3.3));return -h+(Math.floor(o.lane*n)+.5)*h*2/n}return h>7?1.6+Math.floor(o.lane*2)*3.2:h>5?1.6:.0}
function next(o){const n=W.nodes.get(o.dir>0?o.s.k1:o.s.k0);const c=n&&n.e.filter(i=>i!==o.s.id&&W.segs[i].h>3&&W.segs[i].L>3);if(!c||!c.length)return false;const[, ,dx,du]=at(o.s,o.dir>0?o.s.L:0);let b,bs=-9;for(const i of c){const s=W.segs[i],f=s.k0===(o.dir>0?o.s.k1:o.s.k0),e=at(s,f?0:s.L),k=f?1:-1,q=(e[2]*dx+e[3]*du)*k*o.dir+Math.random()*.7;if(q>bs){bs=q;b=[s,f]}}if(bs<-.6)return false;o.s=b[0];o.dir=b[1]?1:-1;o.d=b[1]?0:o.s.L;return true}
function crowd(dt,x,u,hx,hu){const cnt=[0,0,0,0];
 while(cars.length<NC){const k=cars.length,q=hash(k*7.7);cars.push({kk:k,k:q<.36?3:q<.62?1:q<.94?0:2,c:paint[k%9],bad:1})}
 while(folk.length<NM){const k=folk.length;const w=hash(k*3.1),m=w<.42?0:w<.8?1:2;folk.push({c:cloth[m===1?[0,1,3,4,5,6,7][Math.floor(hash(k*5.3)*7)]:Math.floor(hash(k*5.3)*9)],m,z1:.93+hash(k*9.7)*.13,bad:1})};
 for(const o of cars){if(o.bad||Math.hypot(o.x-x,o.u-u)>400){if(!spawn(o,x,u,o.bad===1?14:210,390)){o.bad=1;o.x=1e9;continue}o.bad=0;o.x=null}
  let v=o.v*(o.s.h>7?1.15:.8);if(o.x!==null){const fxx=x-o.x,fu_=u-o.u,f=fxx*o.hx+fu_*o.hu,g=Math.abs(fxx*o.hu-fu_*o.hx);if(f>0&&f<(RC.on?8:17)&&g<(RC.on?1.6:2.4))v=0;
   for(const p of cars)if(p!==o&&p.x!=null){const ax=p.x-o.x,au=p.u-o.u;if(ax*ax+au*au<150){const F=ax*o.hx+au*o.hu;if(F>.5&&F<(p.k===2||o.k===2?13:8.5)&&Math.abs(ax*o.hu-au*o.hx)<1.7&&(p.hx*o.hx+p.hu*o.hu>0||F<5))v=Math.min(v,p.w*.8)}}}
  o.w+=(v-o.w)*Math.min(1,dt*2.5);if(o.w<.3){o.st=(o.st||0)+dt;if(o.st>14){o.st=0;if(Math.hypot((o.x??x)-x,(o.u??u)-u)>50)o.bad=2}}else o.st=0;
  o.d+=o.w*dt*o.dir;if(o.d<0||o.d>o.s.L){if(!next(o)){o.bad=2;continue}}
  const[a,b,dx,du]=at(o.s,Math.max(0,Math.min(o.s.L,o.d))),H=lane(o),tx=a+du*o.dir*H,tu=b-dx*o.dir*H;let gx=dx*o.dir,gu=du*o.dir;
  if(o.x==null){o.x=tx;o.u=tu;o.hx=gx;o.hu=gu}const k=Math.min(1,dt*5);o.x+=(tx-o.x)*k;o.u+=(tu-o.u)*k;o.hx+=(gx-o.hx)*k;o.hu+=(gu-o.hu)*k;
  const m=mv[o.k];if(cnt[o.k]>=m.instanceMatrix.count)continue;place(m,cnt[o.k]++,o.x,o.s.br?o.s.br.y(o.d):G0,o.u,Math.atan2(o.hx,-o.hu),o.k===3?(CT.ko?krCab[o.kk%3]:cab):o.k===2?(CT.ko?krBus[o.kk%3]:paint[0]):o.c)}
 mv.forEach((m,k)=>{m.count=cnt[k];m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true});
 const mn=[0,0,0];for(const o of folk){if(o.bad||Math.hypot(o.x-x,o.u-u)>170){if(!spawn(o,x,u,o.bad===1?6:80,165,1)){o.bad=1;o.x=1e9;continue}o.bad=0}
  o.d+=o.v*dt*o.dir;if(o.d<3||o.d>o.s.L-3)o.dir*=-1,o.d=Math.max(3,Math.min(o.s.L-3,o.d));
  const[a,b,dx,du]=at(o.s,o.d),H=(o.s.h+1.7+o.lane*3.4)*o.z;o.x=a+du*H;o.u=b-dx*H;if(hitB(o.x,o.u)>=0||Math.hypot(o.x-cam.position.x,o.u+cam.position.z)<3.2)continue;{const m=men[o.m],i=mn[o.m]++;Q.setFromAxisAngle(up,Math.atan2(dx*o.dir,-du*o.dir));m.setMatrixAt(i,M.compose(V3(o.x,gndY(o.x,o.u),-o.u),Q,V3(o.z1,o.z1,o.z1)));m.setColorAt(i,o.c)}}
 men.forEach((m,k)=>{m.count=mn[k];m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true})}

// ---------- 플레이어 ----------
const P={x:0,u:0,y:G0,h:0,v:0,br:null,ph:0,lean:0};let mode='intro',auto=null,ready=false,on=false,fast=false,dist=0;
let PL=[],HD=[];
const RW=s=>s.br?s.br.w/2:Math.max(s.h,1.6);
// 건물을 관통하거나 좁은 골목이면 비싸게 매긴다
const cost=s=>{if(s.c)return s.c;let bad=0;if(!s.br)for(let d=3;d<s.L;d+=7){const q=at(s,d);if(hitB(q[0],q[1])>=0)bad++}return s.c=(s.br?1:s.h>7?.9:s.h>=3.2?1.05:s.h>=2.4?1.6:5)*(bad?7:1)};
const good=s=>!s.br&&s.h>=2.4&&W.main.has(s.k0)&&cost(s)<3;
// (x,u)에서 가장 가까운 길: m<0 이면 길 안
function road(x,u,all){let b=null,bm=1e9;for(const s of near(x,u,24)){if(!all&&!s.br&&!good(s))continue;for(let i=1;i<s.p.length;i++){const A=s.p[i-1],B=s.p[i],l=s.S[i]-s.S[i-1]||1,dx=(B[0]-A[0])/l,du=(B[1]-A[1])/l,t=Math.max(0,Math.min(l,(x-A[0])*dx+(u-A[1])*du)),X=A[0]+dx*t,Y=A[1]+du*t,e=Math.hypot(x-X,u-Y),m=e-RW(s)-.45;if(m<bm){bm=m;b={m,X,U:Y,e,w:RW(s),dx,du,s,d:s.S[i-1]+t}}}}return b}
const node=(x,u)=>{let b,d=1e9;for(const k of W.main){const n=W.nodes.get(k),e=(n.e.some(i=>good(W.segs[i])||W.segs[i].br)?0:9e4)+(n.p[0]-x)**2+(n.p[1]-u)**2;if(e<d){d=e;b=k}}return b};
function route(x,u,X,Y_){let a=node(x,u);const b=!CT.kr&&X===PL[0][1]?W.segs.find(s=>s.br===W.bridges[0]).k1:node(X,Y_);let st=null;if(P.br){const s=W.segs.find(s=>s.br===P.br);a=s.k0}else{const q=road(x,u)||road(x,u,1);if(q&&q.m<30&&W.main.has(q.s.k0))st=q}
 const src=new Set([a]),dist=new Map([[a,0]]),pv=new Map(),h=[[0,a]];if(st){const f=st.dx*Math.sin(P.h)+st.du*Math.cos(P.h);src.clear();dist.clear();h.length=0;src.add(st.s.k0);src.add(st.s.k1);const w0=st.d+(f>.3?60:0),w1=st.s.L-st.d+(f<-.3?60:0),l=st.s.k0===st.s.k1?[[Math.min(w0,w1),st.s.k0]]:[[w0,st.s.k0],[w1,st.s.k1]];l.sort((p,q)=>p[0]-q[0]);for(const[w,k]of l){dist.set(k,w);h.push([w,k])}}const push=e=>{h.push(e);let i=h.length-1;while(i){const p=(i-1)>>1;if(h[p][0]<=h[i][0])break;[h[p],h[i]]=[h[i],h[p]];i=p}},pop=()=>{const r=h[0],l=h.pop();if(h.length){h[0]=l;let i=0;for(;;){let c=i*2+1;if(c>=h.length)break;if(c+1<h.length&&h[c+1][0]<h[c][0])c++;if(h[i][0]<=h[c][0])break;[h[c],h[i]]=[h[i],h[c]];i=c}}return r};
 while(h.length){const[d,k]=pop();if(k===b)break;if(d>dist.get(k))continue;for(const i of W.nodes.get(k).e){const s=W.segs[i],o=s.k0===k?s.k1:s.k0,e=d+s.L*cost(s)+4;if(e<(dist.get(o)??1e12)){dist.set(o,e);pv.set(o,[k,s]);push([e,o])}}}
 if(!pv.has(b))return null;const seq=[];let k0=b;for(let k=b;pv.has(k);){k0=pv.get(k)[0];const[p,s]=pv.get(k);seq.push([s,s.k1===k?1:-1]);k=p}seq.reverse();
 const pts=[];if(P.br){const q=P.br.proj(P.x,P.u);for(let s=q.s;s>0;s-=6){const a=P.br.at(s);pts.push([a.x,a.u,P.br.y(s)])}}else{pts.push([P.x,P.u,P.y]);if(st){const s=st.s,to=k0===s.k1?s.L:0,D=to>st.d?1:-1,o=CT.kr?(s.h>5?s.h-1.6:s.h>3.3?Math.max(1.3,s.h-3):.3):s.h>7?s.h-4.6:s.h>5?1.6:0;for(let q=st.d+D*7;D>0?q<to-2:q>2;q+=D*6){const[X,Y,dx,du]=at(s,q);pts.push([X+du*D*o,Y-dx*D*o,gndY(X,Y)])}}}
 for(const[s,d]of seq){const n=Math.max(1,Math.ceil(s.L/6)),o=s.br?(CT.kr?s.br.w/2-2.2:0):CT.kr?(s.h>5?s.h-1.6:(s.h>3.3?Math.max(1.3,s.h-3):.3)):s.h>7?s.h-4.6:s.h>5?1.6:0;for(let i=0;i<=n;i++){const t=(d>0?i:n-i)/n*s.L,[X,Y,dx,du]=at(s,t);pts.push([X+du*d*o,Y-dx*d*o,s.br?s.br.y(t):gndY(X,Y)])}}
 const q=[];for(let i=0;i<pts.length;i++){let sx=0,su=0,sy=0,n=0;const w=Math.min(2,i,pts.length-1-i);for(let j=i-w;j<=i+w;j++){sx+=pts[j][0];su+=pts[j][1];sy+=pts[j][2];n++}q.push(hitB(sx/n,su/n)>=0?pts[i]:[sx/n,su/n,sy/n])}
 const S=[0];for(let i=1;i<q.length;i++)S.push(S[i-1]+Math.hypot(q[i][0]-q[i-1][0],q[i][1]-q[i-1][1]));return{p:q,S,L:S[S.length-1],d:0}}
let dest=1;
let tour=0;function setAuto(i){clearTimeout(tour);if(i===null){auto=null;$('auto').setAttribute('aria-pressed','false');$('auto').textContent='자동 주행';return}dest=i;auto=route(P.x,P.u,PL[i][1],PL[i][2]);if(!auto)return;auto.i=1;$('auto').setAttribute('aria-pressed','true');$('auto').textContent='주행 중지';if(mode==='sky')setMode('bike')}
// 명소가 가려지지 않고 정면에 보이는 길을 찾아 세움
const clearTo=(x,u,X,U_,D,R)=>{const E=Math.max(D*.3,D-R);for(let k=3;k<E;k+=3.5){const a=x+(X-x)*k/D,b=u+(U_-u)*k/D;if(hitB(a,b)>=0||(W.hill&&hy(a,b)>hy(x,u)+6))return false}return true};
function view(q,want,R=Math.min(35,want*.3),stay=0){const[X,U_]=q;let D=Math.hypot(X-P.x,U_-P.u),bs=null,bd=9;const cost=(x,u,h,D)=>{const a=Math.atan2(X-x,U_-u)-h;return Math.abs(Math.log(D/want))+(1-Math.cos(a))*.55};
 if((stay||D<want*2.6)&&clearTo(P.x,P.u,X,U_,D,R))bd=cost(P.x,P.u,P.h,D)-.35;
 if(!P.br&&!stay)for(const s of near(X,U_,want*1.9)){if(s.br||s.L<14||!good(s))continue;for(let d=4;d<s.L-3;d+=11){const[a,b,dx,du]=at(s,d);for(const k of s.one?[1]:[-1,1]){const o=s.h>5?s.h-1.6:s.h>3.3?Math.max(1.3,s.h-3):.3,x=a+du*k*o,u=b-dx*k*o,D=Math.hypot(X-x,U_-u);if(D<want*.35||D>want*1.9||D<R*.8)continue;const c=cost(x,u,Math.atan2(dx*k,du*k),D)+(s.h<2.5?.25:0);if(c>=bd||W.wet(x,u)||[4,8].some(q=>hitB(a-dx*k*q,b-du*k*q)>=0)||!clearTo(x,u,X,U_,D,R))continue;bd=c;bs=[x,u,Math.atan2(dx*k,du*k)]}}}
 if(bs)[P.x,P.u,P.h]=bs;D=Math.hypot(X-P.x,U_-P.u);if(bd<9){const a=Math.atan2(X-P.x,U_-P.u)-P.h,t=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(t)>.12)look.y=t-Math.sign(t)*Math.min(.13,Math.abs(t)*.3);look.p=D<want*1.3?-.2:-.12;look.t=-2.5}return bd<9}
function jump(i){setAuto(null);const[,x,u,pf]=PL[i];setAuto(null);if(pf===0){P.br=null;P.off=true;P.x=x;P.u=u;P.y=gndY(x,u);P.h=-.12;P.v=0;look.y=look.p=0;snap=true;fx=1e9;for(const o of[...cars,...folk])o.bad=1;return}
 const jb=!CT.kr&&i===0?W.bridges[0]:W.bridges.find(b=>b.name===PL[i][0]);if(jb){const b=jb,a=b.at(CT.kr?b.L*.42:b.L-430);P.br=b;const o=CT.kr?-(b.w/2-2.4):0;P.x=a.x+a.du*o;P.u=a.u-a.dx*o;P.h=Math.atan2(-a.dx,-a.du)}
 else{P.br=null;let bs,bd=1e9;const cand=[...near(x,u,CT.kr?260:160)];for(const s of cand)if(!s.br&&s.h>(CT.kr?(cand.some(q=>q.h>4.4&&q.L>30)?4.4:1.7):i===2?2:4)&&s.L>30)for(let d=5;d<s.L-5;d+=6){const[a,b,dx,du]=at(s,d);{const k=s.one?1:pf?(dx*pf[0]+du*pf[1]<0?-1:1):du<0?-1:1;if([3,5,7,9].some(q=>hitB(a-dx*k*q,b-du*k*q)>=0)||hitB(a+dx*k*9,b+du*k*9)>=0)continue}const e=Math.hypot(a-x,b-u)+(pf&&(dx*pf[0]+du*pf[1])*1<.6&&(s.one||dx*pf[0]+du*pf[1]>-.6)?400:0)-(!CT.kr&&i===1&&Math.abs(du)>.8?60:0);if(e<bd){bd=e;bs=[a,b,dx,du,s]}}const[a,b,dx,du,s]=bs,o=CT.kr?(s.h>5?s.h-1.6:(s.h>3.3?Math.max(1.3,s.h-3):.3)):s.h>7?s.h-4.6:0,k=s.one?1:pf?(dx*pf[0]+du*pf[1]<0?-1:1):du<0?-1:1;P.x=a+du*k*o;P.u=b-dx*k*o;P.h=Math.atan2(dx*k,du*k)}
 P.v=0;look.y=look.p=0;{const f=CT.face&&CT.face[i];if(f)view(loc(f[0],f[1]),f[2]||150,f[3],f[4])}P.off=!P.br&&!(road(P.x,P.u)?.m<=0);W.clr=[P.x,P.u];snap=envDirty=true;fx=1e9;for(const o of cars)o.bad=1;for(const o of folk)o.bad=1}
const landOK=(x,u)=>!W.wet(x,u);
const key={},joy={x:0,y:0},look={y:0,p:0,t:0},orb={y:-2.45,p:.42,d:1500};let snap=true,zm=1,zt=1;
const zoom=f=>{if(mode==='sky')orb.d=Math.max(120,Math.min(9000,orb.d*f));else zt=Math.max(mode==='eye'?.35:.45,Math.min(mode==='eye'?1.3:9,zt*f))};
const RC={on:false};
function step(dt){if(RC.on)return RC.step(dt);let gx=joy.x+(key.KeyD||key.ArrowRight?1:0)-(key.KeyA||key.ArrowLeft?1:0),gy=joy.y+(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0);const bo=fast||key.ShiftLeft||key.ShiftRight;
 if(mode==='sky'){const a=orb.y,k=orb.d*.9*dt,f=gy*k,s=gx*k;P.x+=-Math.sin(a)*f+Math.cos(a)*s;P.u+=Math.cos(a)*f+Math.sin(a)*s;P.x=Math.max(CT.lim[0],Math.min(CT.lim[1],P.x));P.u=Math.max(CT.lim[2],Math.min(CT.lim[3],P.u));P.v=0;return}
 if(auto&&(Math.abs(gx)>.45||gy<-.45))setAuto(null);
 if(auto){const V=bo?30:12;P.v+=(V-P.v)*Math.min(1,dt*.9);const o=auto;let r=o.L-o.d;if(r<40)P.v=Math.min(P.v,Math.max(1.5,r*.4));o.d+=P.v*dt;if(o.d>=o.L-1.5){P.v=0;{const k=dest;setAuto(null);say(PL[k][0]+' 도착');if(PL.length>1)tour=setTimeout(()=>{if(on&&!auto&&ready&&mode!=='sky'&&dest===k&&Math.abs(P.v)<.5){setAuto((k+1)%PL.length);if(auto)say('다음은 '+PL[dest][0])}},5000)}}
  else{const g=d=>{d=Math.max(0,Math.min(o.L,d));let i=o.i;while(i>1&&o.S[i-1]>d)i--;while(i<o.S.length-1&&o.S[i]<d)i++;const f=(d-o.S[i-1])/(o.S[i]-o.S[i-1]||1),a=o.p[i-1],b=o.p[i];return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f,i]};const c=g(o.d),e=g(o.d+4+P.v*.25),b=g(o.d-2);o.i=c[3];P.x=c[0];P.u=c[1];const th=Math.atan2(e[0]-b[0],e[1]-b[1]);let dh=Math.atan2(Math.sin(th-P.h),Math.cos(th-P.h));P.h+=dh*Math.min(1,dt*6);P.lean+=(Math.max(-.4,Math.min(.4,dh*1.2))-P.lean)*Math.min(1,dt*4);P.y=c[2];P.br=null;
   for(const b of W.bridges){const q=b.proj(P.x,P.u);if(q.d<b.w/2&&Math.abs(b.y(q.s)-P.y)<3&&P.y>gndY(P.x,P.u)+.5)P.br=b}}}
 else{const V=bo?26:11,t=gy>0?gy*V:gy*4;P.v+=(t-P.v)*Math.min(1,dt*(gy===0?.7:gy<0&&P.v>0?2.6:1));if(Math.abs(P.v)<.05&&!gy)P.v=0;const st=gx*Math.min(1,Math.abs(P.v)/2.5)*(1.9/(1+Math.abs(P.v)*.055))*(P.v<0?-1:1);P.h+=st*dt;P.lean+=(gx*Math.min(.42,Math.abs(P.v)*.035)-P.lean)*Math.min(1,dt*5);
  const mvd=P.v*dt,dx=Math.sin(P.h),du=Math.cos(P.h);let nx=P.x+dx*mvd,nu=P.u+du*mvd;
  if(P.br){const b=P.br,q=b.proj(nx,nu),H=b.w/2-1;if(q.s<=-1||q.s>=b.L+1||b.y(q.s)<G0+.35&&Math.abs(q.o)>H){P.br=null}else if(Math.abs(q.o)>H){const a=b.at(q.s),o=Math.sign(q.o)*H;nx=a.x+a.du*o;nu=a.u-a.dx*o;P.v*=.97}}
  if(!P.br){for(const b of W.bridges){const q=b.proj(nx,nu);if(q.d<b.w/2&&q.s>0&&q.s<b.L&&b.y(q.s)<G0+1.6){P.br=b}}
   const s=Math.sign(mvd)||1,free=(x,u)=>hitB(x,u)<0&&hitB(x+dx*s*.9,u+du*s*.9)<0&&landOK(x,u);
   if(mvd&&!P.br&&!free(nx,nu)&&hitB(P.x,P.u)<0){let ok=false;for(const a of[.35,-.35,.7,-.7,1.1,-1.1]){const X=P.x+Math.sin(P.h+a)*mvd*.7,Y=P.u+Math.cos(P.h+a)*mvd*.7;if(hitB(X+Math.sin(P.h+a)*s*.9,Y+Math.cos(P.h+a)*s*.9)<0&&landOK(X,Y)){nx=X;nu=Y;P.h+=a*Math.min(1,dt*5);ok=true;break}}P.v*=ok?.985:.2;if(!ok){nx=P.x;nu=P.u}}}
  if(!P.br){const q=road(nx,nu);if(q&&q.m<=0)P.off=false;else if(!P.off&&q&&q.m<14){const k=q.e||1,R=q.w+.45;const X=q.X+(nx-q.X)/k*R,Y=q.U+(nu-q.U)/k*R;if(hitB(X,Y)<0){nx=X;nu=Y}else{nx=P.x;nu=P.u;P.v*=.9}
    const f=q.dx*Math.sin(P.h)+q.du*Math.cos(P.h)<0?-1:1,a=Math.atan2(q.dx*f,q.du*f)-P.h;P.h+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*4);P.v*=1-Math.min(.5,dt*.35)}}
  P.x=nx;P.u=nu;const ty=P.br?P.br.y(Math.max(0,Math.min(P.br.L,P.br.proj(P.x,P.u).s))):gndY(P.x,P.u);P.y+=(ty-P.y)*Math.min(1,dt*18)}
 dist+=Math.abs(P.v)*dt;P.ph+=P.v*dt*1.05;look.t+=dt;if(look.t>1.6&&Math.abs(P.v)>1){look.y*=Math.exp(-dt*1.6);look.p*=Math.exp(-dt*1.6)}}
const cp=V3(),ct=V3();let pit=0;
function camera(dt,t){
 if(mode==='intro'){const q=CT.intro,f=.5-.5*Math.cos(Math.min(1,t/70)*Math.PI),m=(a,b)=>a+(b-a)*f;cam.fov=cam.aspect<1?q.fov+8:q.fov;cam.near=20;cam.position.set(m(q.a[0],q.b[0]),m(q.y[0],q.y[1]),-m(q.a[1],q.b[1]));ct.set(m(q.t[0],q.t2[0]),q.h?m(q.h[0],q.h[1]):0,-m(q.t[1],q.t2[1]));if(cam.aspect<1){ct.y-=q.h?330:170;ct.x+=q.px||0}cam.lookAt(ct)}
 else if(mode==='sky'){cam.fov=50;cam.near=Math.max(1,orb.d*.03);const c=Math.cos(orb.p);cp.set(P.x+Math.sin(orb.y)*c*orb.d,gndY(P.x,P.u)+Math.sin(orb.p)*orb.d,-(P.u-Math.cos(orb.y)*c*orb.d));ct.set(P.x,gndY(P.x,P.u)+18,-P.u);cam.position.copy(cp);cam.lookAt(ct)}
 else{const first=mode==='eye';zm+=(zt-zm)*(snap?1:Math.min(1,dt*9));cam.fov=(cam.aspect<1?70:58)+Math.min(14,Math.abs(P.v)*.5);if(first)cam.fov=Math.max(18,Math.min(95,cam.fov*Math.min(1.25,zm)));cam.near=first?.12:zm>3?1:.4;const h=P.h+look.y,r=first?0:5.1*zm,pk=Math.min(1.45,.165+look.p+Math.max(0,zm-1)*.085);
  if(first){const f=.42;cp.set(P.x+Math.sin(P.h)*f,P.y+1.74,-(P.u+Math.cos(P.h)*f));ct.set(cp.x+Math.sin(h),cp.y-.04-look.p,cp.z-Math.cos(h));cam.position.copy(cp);cam.lookAt(ct);cam.rotateZ(-P.lean*.35)}
  else{let k=1;if(!P.br&&zm<2.4)for(;k>.25;k-=.12){const q=r*k*Math.cos(pk)+.4;if(hitB(P.x-Math.sin(h)*q,P.u-Math.cos(h)*q)<0)break}
   const q=r*k;cp.set(P.x-Math.sin(h)*Math.cos(pk)*q,Math.max(P.y+.4,P.y+1.35+Math.sin(pk)*q),-(P.u-Math.cos(h)*Math.cos(pk)*q));ct.set(P.x+Math.sin(h)*2.5,P.y+1.75+Math.max(0,-look.p)*2.2,-(P.u+Math.cos(h)*2.5));
   const e=snap?1:1-Math.exp(-dt*14);cam.position.lerp(cp,e);if(cam.position.distanceTo(cp)>3+Math.abs(P.v)*.12)cam.position.copy(cp);cam.lookAt(ct);snap=false}}
 cam.updateProjectionMatrix();cam.updateMatrixWorld()}
function setMode(m){if((m==='bike'||m==='eye')&&mode!=='bike'&&mode!=='eye'&&!W0.t&&tod===0&&CT.tod===undefined)setTime(3);mode=m;zt=m==='eye'?1:RC.on?1.25:1;$('view').textContent={bike:'자전거',eye:'1인칭',sky:'하늘'}[m]||'';if(m==='sky'){setAuto(null);orb.d=1500;orb.p=.42;orb.y=-P.h;say('원하는 곳을 누르면 그 자리에 내려앉습니다')}if(m!=='sky'&&m!=='intro'&&P.sky){drop()}P.sky=m==='sky';snap=true}
function drop(){P.br=null;const c=near(P.x,P.u,700);let bd=1e9,bs;for(const pass of[0,1])if(!bs)for(const s of c)if(!s.br&&s.L>12&&(pass||good(s))){const e=at(s,s.L/2),d=Math.hypot(e[0]-P.x,e[1]-P.u);if(d<bd){bd=d;bs=e}}if(bs){P.x=bs[0];P.u=bs[1];P.h=Math.atan2(bs[2],bs[3]);P.y=gndY(P.x,P.u);P.off=!(road(P.x,P.u)?.m<=0)}else jump(0);fx=1e9;for(const o of[...cars,...folk])o.bad=1}

// ---------- 지도와 계기 ----------
let mp;const MS=.05;function mapBase(){mp=document.createElement('canvas');mp.width=CT.map[2]*MS;mp.height=CT.map[3]*MS;const g=mp.getContext('2d');g.fillStyle=CT.kr?'#e6e2d6':'#4f7f8f';g.fillRect(0,0,mp.width,mp.height);const X=x=>(x-CT.map[0])*MS,Y=u=>(CT.map[1]-u)*MS;const f=(r,c)=>{g.fillStyle=c;g.beginPath();for(let i=0;i<r.length;i+=2)g.lineTo(X(r[i]),Y(r[i+1]));g.fill()};
 for(const r of W.land)f(r,'#e9e4d6');for(const r of W.park)f(r,'#8fb36a');for(const r of W.green)f(r,'#b9cf9a');for(const r of W.lakes)f(r,'#4f7f8f');for(const q of W.water){g.fillStyle='#5f93a6';g.beginPath();for(const r of q){for(let i=0;i<r.length;i+=2)g[i?'lineTo':'moveTo'](X(r[i]),Y(r[i+1]));g.closePath()}g.fill('evenodd')}g.strokeStyle='#b8b2a2';for(const s of W.segs){if(s.h<(CT.kr?4.6:6.5)&&!s.br)continue;g.lineWidth=s.br?2.2:.9;if(s.br)g.strokeStyle='#444';else g.strokeStyle='#a9a291';g.beginPath();for(const p of s.p)g.lineTo(X(p[0]),Y(p[1]));g.stroke()}}
const window_auto=()=>auto;
const mc=$('map').getContext('2d');function drawMap(){const z=3.2;mc.save();mc.beginPath();mc.arc(116,116,116,0,7);mc.clip();mc.fillStyle=CT.kr?'#e6e2d6':'#4f7f8f';mc.fillRect(0,0,232,232);mc.translate(116,116);const h=mode==='sky'?-orb.y:P.h;mc.rotate(-h);mc.scale(z,z);const X=x=>(x-P.x)*MS,Y=u=>(P.u-u)*MS;mc.drawImage(mp,-(P.x-CT.map[0])*MS,-(CT.map[1]-P.u)*MS);
 const auto=RC.on?RC.nav:window_auto();if(auto){mc.strokeStyle='#e4002f';mc.lineWidth=1.8;mc.beginPath();for(let i=Math.max(0,auto.i-1);i<auto.p.length;i+=2)mc.lineTo(X(auto.p[i][0]),Y(auto.p[i][1]));mc.stroke()}mc.restore();
 mc.fillStyle='#111';mc.beginPath();mc.moveTo(116,98);mc.lineTo(130,132);mc.lineTo(116,124);mc.lineTo(102,132);mc.fill()}
let sayT=0;const say=s=>{$('sub').textContent=s;sayT=5};let hudT=0;
function hud(dt){hudT-=dt;sayT-=dt;if(hudT>0)return;hudT=.12;$('kmh').textContent=Math.round(Math.abs(P.v)*3.6);let b,d=1e9;for(const[n,x,u]of HD){const e=Math.hypot(x-P.x,(u-P.u)*.9);if(e<d){d=e;b=n}}if(!CT.kr&&P.x>-770&&P.x<80&&P.u>7980&&P.u<12050)b='센트럴파크';if(P.br)b=P.br.name;let rn='';if(CT.kr&&!P.br&&mode!=='sky'){let bd=14;for(const s of near(P.x,P.u,8))if(s.name)for(let i=1;i<s.p.length;i++){const A=s.p[i-1],B=s.p[i],l=s.S[i]-s.S[i-1]||1,t=Math.max(0,Math.min(1,((P.x-A[0])*(B[0]-A[0])+(P.u-A[1])*(B[1]-A[1]))/l/l)),e=Math.hypot(P.x-A[0]-(B[0]-A[0])*t,P.u-A[1]-(B[1]-A[1])*t)-s.h*.6;if(e<bd){bd=e;rn=s.name}}}if(RC.on){RC.hud();drawMap();return}$('hood').textContent=b;if(sayT<=0)$('sub').textContent=(rn?rn+', ':'')+(auto?`${PL[dest][0]}까지 ${((auto.L-auto.d)/1000).toFixed(1)} km`:`${(dist/1000).toFixed(1)} km 달림`);drawMap()}

// ---------- 입력 ----------
const nohit=e=>e.preventDefault();cv.addEventListener('contextmenu',nohit);
const tap={},ptr=new Map();let jid=null,j0,pin=0;const st=$('stick'),kn=st.firstElementChild;
cv.addEventListener('pointerdown',e=>{if(globe&&globe.on){ptr.set(e.pointerId,[e.clientX,e.clientY]);globe.aim=null;return}if(!on){const i=$('intro');i.style.opacity=i.style.opacity==='0'?1:0;i.style.visibility=i.style.opacity==='0'?'hidden':'';return}$('sheet').hidden=true;opts(false);if($('hud').classList.contains('clean')){$('hud').classList.remove('clean');return}cv.setPointerCapture(e.pointerId);const r=st.getBoundingClientRect();if(e.pointerType==='touch'&&jid===null&&e.clientX<r.right+46&&e.clientY>r.top-60){jid=e.pointerId;j0=[r.left+r.width/2,r.top+r.height/2];jm(e);return}ptr.set(e.pointerId,[e.clientX,e.clientY]);tap[e.pointerId]=[e.clientX,e.clientY,performance.now()];pin=0});
const jm=e=>{let x=(e.clientX-j0[0])/52,y=-(e.clientY-j0[1])/52;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}kn.style.transform=`translate(${x*36}px,${-y*36}px)`;joy.x=Math.abs(x)<.12?0:x*Math.abs(x)**.4;joy.y=Math.abs(y)<.12?0:y};
cv.addEventListener('pointermove',e=>{if(e.pointerId===jid)return jm(e);const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;if(globe&&globe.on){globe.y-=dx*.0052;globe.p=Math.max(-1.3,Math.min(1.3,globe.p+dy*.0045));return}
 if(ptr.size>1){const[a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pin)zoom(pin/d);pin=d;return}
 if(mode==='sky'){orb.y+=dx*.005;orb.p=Math.max(.06,Math.min(1.5,orb.p+dy*.004))}else{look.t=0;look.y+=dx*.0065*(mode==='eye'?-1:1);look.p=Math.max(-.62,Math.min(1.0,look.p+dy*.005))}});
const ray=new THREE.Raycaster(),v2=new THREE.Vector2();
function landAt(cx,cy){v2.set(cx/innerWidth*2-1,1-cy/innerHeight*2);ray.setFromCamera(v2,cam);const d=ray.ray.direction,o=ray.ray.origin;if(d.y>-.02)return;const t=(G0-o.y)/d.y,x=o.x+d.x*t,u=-(o.z+d.z*t);if(x<CT.lim[0]||x>CT.lim[1]||u<CT.lim[2]||u>CT.lim[3]){say('데이터가 있는 범위 안을 눌러주세요');return}P.x=x;P.u=u;setMode('bike');say('여기에 내려앉았습니다')}
const upf=e=>{const s0=tap[e.pointerId];delete tap[e.pointerId];if(s0&&mode==='sky'&&on&&e.type==='pointerup'&&Math.hypot(e.clientX-s0[0],e.clientY-s0[1])<8&&performance.now()-s0[2]<450&&ptr.size===1){ptr.clear();landAt(e.clientX,e.clientY);return}if(e.pointerId===jid){jid=null;joy.x=joy.y=0;kn.style.transform=''}ptr.delete(e.pointerId);pin=0};cv.addEventListener('pointerup',upf);cv.addEventListener('pointercancel',upf);
cv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.001))},{passive:false});
addEventListener('keydown',e=>{key[e.code]=1;if(on&&/^Arrow|Space/.test(e.code)&&document.activeElement.tagName!=='BUTTON')e.preventDefault()});addEventListener('keyup',e=>key[e.code]=0);addEventListener('blur',()=>{for(const k in key)key[k]=0});
for(const[id,l,f]of[['wxs',WX,setWx],['tods',T.map(t=>t[0]),setTime]])l.forEach((n,i)=>{const b=document.createElement('button');b.textContent=n;if(id==='tods')b.style.order=[0,2,3,1][i];b.onclick=()=>{if(id==='tods')W0.t=true;f(i)};$(id).append(b)});setWx(0);
const opts=v=>{$('opts').hidden=!v;$('opt').setAttribute('aria-expanded',v);$('map').style.visibility=v?'hidden':''};$('opt').onclick=()=>{$('sheet').hidden=true;opts($('opts').hidden)};$('clean').onclick=()=>{opts(false);say('화면을 누르면 버튼이 돌아옵니다');setTimeout(()=>$('hud').classList.add('clean'),1500)};
$('view').onclick=()=>setMode(mode==='bike'?'eye':mode==='eye'?'sky':'bike');
for(const[i,f]of[['zi',.94],['zo',1.064]]){let t=0;const b=$(i),s=()=>{clearInterval(t)};b.addEventListener('pointerdown',e=>{e.preventDefault();zoom(f**3);s();t=setInterval(()=>zoom(f),30)});for(const e of['pointerup','pointerleave','pointercancel'])b.addEventListener(e,s);b.addEventListener('click',e=>{if(!e.detail)zoom(f**4)})}
$('fast').onclick=()=>{if(RC.on)return;fast=!fast;$('fast').setAttribute('aria-pressed',fast)};
let sf;const open=k=>{const s=$('sheet');if(!s.hidden&&sf===k){s.hidden=true;return}sf=k;$('sheett').textContent=k==='auto'?'어디까지 자동으로 달릴까요?':'어디로 이동할까요?';s.hidden=false};
$('auto').onclick=()=>{if(auto)setAuto(null);else open('auto')};$('jump').onclick=()=>open('jump');
const listPlaces=()=>{$('places').textContent='';PL.forEach((p,i)=>{const b=document.createElement('button');b.textContent=p[0];b.onclick=()=>{$('sheet').hidden=true;if(mode==='sky')setMode('bike');sf==='auto'?setAuto(i):jump(i)};$('places').append(b)})};
$('go').onclick=()=>RC.start();$('free').onclick=()=>{RC.stop();on=true;$('intro').style.opacity=0;$('intro').style.pointerEvents='none';setTimeout(()=>{if(on)$('intro').hidden=true},500);$('hud').hidden=false;setMode('bike');if(saved&&saved.city===cityId){Object.assign(P,saved.P);P.br=W.bridges[saved.br]||null;setTime(saved.tod);snap=true;fx=1e9}else{jump(CT.start);setAuto(CT.go)}saved=null};
$('pick').onclick=()=>showGlobe();$('home').onclick=()=>{RC.stop();showGlobe();setAuto(null);on=false;mode='intro';P.sky=false;T0=0;$('sheet').hidden=true;$('hud').hidden=true;$('intro').hidden=false;$('intro').style.opacity=1;$('intro').style.visibility='';$('intro').style.pointerEvents=''};
let saved=null,cityId='';const hot=window.claude?.hot;hot?.snapshot?.(()=>on&&mode!=='sky'?{city:cityId,P:{x:P.x,u:P.u,y:P.y,h:P.h},br:W.bridges.indexOf(P.br),tod}:{});if(hot?.ready)hot.ready(d=>{if(d&&d.P){saved=d;if(CITIES[d.city])try{location.hash=d.city}catch(e){}}});

// ---------- 소리(합성음: 도시 소음, 바람, 바퀴, 비) ----------
let AU=null;function sound(v){const b=$('snd');if(!v){if(AU){AU.on=false;AU.c.suspend()}b.textContent='소리 켜기';b.setAttribute('aria-pressed','false');return}
 try{if(!AU){const c=new(window.AudioContext||window.webkitAudioContext)(),n=c.sampleRate*3,B=c.createBuffer(1,n,c.sampleRate),d=B.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;for(let i=0;i<2000;i++){const k=i/2000;d[n-2000+i]=d[n-2000+i]*(1-k)+d[i]*k}
   const m=c.createGain();m.gain.value=.8;m.connect(c.destination);const ch=(ty,f,q)=>{const s=c.createBufferSource();s.buffer=B;s.loop=true;const l=c.createBiquadFilter();l.type=ty;l.frequency.value=f;l.Q.value=q;const a=c.createGain();a.gain.value=0;s.connect(l);l.connect(a);a.connect(m);s.start(0,Math.random()*2);return{f:l.frequency,g:a.gain}};
   AU={c,m,hum:ch('lowpass',170,.6),wind:ch('bandpass',420,.7),tire:ch('bandpass',1500,1.2),rain:ch('highpass',2600,.4),tk:0}}
  AU.on=true;AU.c.resume();b.textContent='소리 끄기';b.setAttribute('aria-pressed','true');bell()}catch(e){AU=null;b.hidden=true}}
function tone(f,t,g,l,ty='sine'){const c=AU.c,o=c.createOscillator(),a=c.createGain(),n=c.currentTime+t;o.type=ty;o.frequency.value=f;a.gain.setValueAtTime(0,n);a.gain.linearRampToValueAtTime(g,n+.004);a.gain.exponentialRampToValueAtTime(.0001,n+l);o.connect(a);a.connect(AU.m);o.start(n);o.stop(n+l+.05)}
function bell(){for(const t of[0,.16]){tone(2350,t,.10,.7);tone(3710,t,.05,.45)}}
function hear(dt){if(!AU||!AU.on)return;const v=mode==='sky'||!on?0:Math.abs(P.v),n=AU.c.currentTime,s=(a,x)=>a.setTargetAtTime(x,n,.25),city=mode==='sky'?.10:.34-.12*U.uNight.value;s(AU.hum.g,city*(wx===2?.5:1));s(AU.wind.g,mode==='sky'?.07:Math.min(.22,v*v*.0011));s(AU.wind.f,330+v*24);s(AU.tire.g,Math.min(.045,v*.0042)*(wx===1?2:1));s(AU.rain.g,wx===1?(mode==='sky'?.04:.13):0);
 const dv=v-(AU.pv||0);AU.pv=v;if(v>2&&dv<0){AU.tk-=dt;if(AU.tk<=0){AU.tk=Math.max(.03,.5/v);tone(2900,0,.012,.02,'square')}}}
$('snd').onclick=()=>sound(!(AU&&AU.on));document.addEventListener('visibilitychange',()=>{if(AU&&AU.on)document.hidden?AU.c.suspend():AU.c.resume()});

// ---------- 배달 게임: 시간 안에 손님에게 배달하기 ----------
{
const FOOD={대한민국:['떡볶이','치킨','김밥','짜장면','붕어빵','족발'],일본:['라멘','초밥','오코노미야키','도시락','타코야키'],이탈리아:['피자','파스타','젤라토','티라미수'],프랑스:['크루아상','바게트','마카롱','꽃다발'],미국:['피자','베이글','핫도그','도넛','커피'],중국:['만두','마라탕','밀크티','딤섬'],대만:['버블티','우육면','지파이'],태국:['팟타이','똠얌꿍','망고밥'],인도:['커리','난','사모사'],독일:['소시지','프레첼','되너'],스페인:['추로스','파에야','타파스'],멕시코:['타코','부리토','추로스'],default:['피자','커피','꽃다발','케이크','도시락','샌드위치']};
const WHO=['단골손님','야근하는 회사원','생일 파티','시험 공부하는 학생','관광객','동네 할머니','택배 기사님','공연 준비팀','축구하는 아이들','결혼식 하객'];
const GOALS=[['coin','동전 60개 모으기',60],['near','차를 아슬아슬하게 피하기 8번',8],['n','배달 6번 성공',6],['clean','부딪히지 않고 연속 배달 4번',4]];
const KEY='ride-best';let S=null,store={};try{store=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}};
const pick1=a=>a[Math.floor(Math.random()*a.length)],angd=a=>Math.atan2(Math.sin(a),Math.cos(a));

// 물건들: 동전, 시계, 화살표, 도착 기둥
const gold=new Prop();gold.add(new THREE.CylinderGeometry(.46,.46,.10,22).rotateX(Math.PI/2),'#ffb400',9);gold.add(new THREE.TorusGeometry(.43,.06,6,22),'#ffd45a',9);gold.box(.12,.40,.14,0,0,0,'#fff0b0',9);
const clock=new Prop();clock.add(new THREE.CylinderGeometry(.62,.62,.16,24).rotateX(Math.PI/2),'#18a0ff',10);clock.add(new THREE.CylinderGeometry(.50,.50,.20,24).rotateX(Math.PI/2),'#ffffff',10);clock.box(.07,.36,.24,0,.14,0,'#123',0);clock.box(.28,.07,.24,.10,0,0,'#123',0);
const MC=120,coins=inst(gold.geo(),mProp,MC),clocks=inst(clock.geo(),mProp,4);
const flat=(c,o)=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,side:THREE.DoubleSide,fog:false});
const ag=new THREE.BufferGeometry();ag.setAttribute('position',new THREE.Float32BufferAttribute([-.95,0,.55,0,0,-.75,.95,0,.55,-.95,0,1.15,0,0,-.15,.95,0,1.15],3));ag.setIndex([0,1,4,0,4,3,1,2,5,1,5,4]);
const arrows=new THREE.InstancedMesh(ag,flat('#ffc72c',.92),26);arrows.frustumCulled=false;arrows.renderOrder=4;arrows.visible=false;scene.add(arrows);
const goal=new THREE.Group(),beam=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.2,150,24,1,true),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,vertexShader:'varying float h;void main(){h=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float h;void main(){gl_FragColor=vec4(1.,.72,.12,.62*pow(1.-h,1.6));}'}));
beam.position.y=75;const ring=new THREE.Mesh(new THREE.RingGeometry(2.7,3.4,40).rotateX(-Math.PI/2),flat('#ffc72c',.95));ring.position.y=.12;
const boxP=new Prop();boxP.rbox(1.0,.8,1.0,0,0,0,'#c98a4a',0);boxP.box(.2,.84,1.04,0,0,0,'#e8483a',0);boxP.box(1.04,.84,.2,0,0,0,'#e8483a',0);const gift=boxP.mesh();gift.position.y=3.2;goal.add(beam,ring,gift);goal.visible=false;scene.add(goal);

const pop=(t,s='')=>{const e=document.createElement('span');e.textContent=t;if(s){const m=document.createElement('small');m.textContent=s;e.append(m)}$('pop').replaceChildren(e)};
const snd=(...n)=>{if(AU&&AU.on)for(const[f,t,g,l,ty]of n)tone(f,t,g,l,ty)};
const pt=(o,d)=>{d=Math.max(0,Math.min(o.L,d));let a=0,b=o.S.length-1;while(b-a>1){const m=(a+b)>>1;o.S[m]>d?b=m:a=m}const f=(d-o.S[a])/(o.S[b]-o.S[a]||1),p=o.p[a],q=o.p[b],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1;return[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f,p[2]+(q[2]-p[2])*f,(q[0]-p[0])/l,(q[1]-p[1])/l]};

function order(){ // 다음 손님 고르기: 넓은 길만 지나고 다리를 건너지 않는 경로
 const lo=170+Math.min(S.n,8)*22,hi=lo+240,nd=[];for(const m of[1,2,4,9])if(nd.length<2)for(const k of W.main){const n=W.nodes.get(k),d=Math.hypot(n.p[0]-P.x,n.p[1]-P.u);if(d>lo&&d<hi*m&&!nd.includes(n)&&n.e.some(i=>good(W.segs[i])&&W.segs[i].h>=3))nd.push(n)}
 let best=null;for(let i=0;i<16&&nd.length;i++){const n=nd.splice(Math.floor(Math.random()*nd.length),1)[0],o=route(P.x,P.u,n.p[0],n.p[1]);if(!o||o.L<lo*.8||o.p.some(p=>p[2]>gndY(p[0],p[1])+1))continue;let bad=0;for(let d=10;d<o.L;d+=12){const q=pt(o,d),w=road(q[0],q[1]);if(!w||w.m>.5||hitB(q[0],q[1])>=0)bad+=12}const c=bad*6+Math.abs(o.L-(330+Math.min(S.n,10)*22))*.6;if(!best||c<best.c)best={o,c};if(c<40)break}
 if(!best)return false;const o=best.o;S.nav=RC.nav=o;o.i=1;S.d=0;
 const e=pt(o,o.L),w=road(e[0],e[1]);S.goal=e;S.food=pick1(FOOD[CT.cc]||FOOD.default);S.who=pick1(WHO);S.street=w&&w.s.name||'';
 goal.position.set(e[0],gndY(e[0],e[1]),-e[1]);goal.visible=true;
 // 동전 줄과 시계
 S.coins=[];S.clocks=[];let d=26;while(d<o.L-20){const lane=pick1([-2.6,-1.3,0,1.3,2.6]),sw=Math.random()<.35?(Math.random()<.5?-1:1)*1.6:0,n=4+Math.floor(Math.random()*4);for(let i=0;i<n&&d<o.L-14;i++,d+=4.2){const q=pt(o,d);let f=lane+sw*Math.sin(i/n*Math.PI);for(let t=0;t<4;t++){const X=q[0]+q[4]*f,U_=q[1]-q[3]*f,m=road(X,U_);if(m&&m.m<-1.25&&hitB(X,U_)<0){S.coins.push([X,U_,gndY(X,U_)+.95]);break}f*=.45}}d+=12+Math.random()*16}
 if(o.L>260){const q=pt(o,o.L*(.4+Math.random()*.35));for(const f of Math.random()<.5?[3.4,-3.4,2.4,-2.4]:[-3.4,3.4,-2.4,2.4]){const X=q[0]+q[4]*f,U_=q[1]-q[3]*f,m=road(X,U_);if(m&&m.m<-1&&hitB(X,U_)<0){S.clocks.push([X,U_,gndY(X,U_)+1.1]);break}}}
 S.coins.length=Math.min(S.coins.length,MC);const give=Math.round(o.L/(16.8+Math.min(S.n,14)*.55)+2);S.given=give;S.t0=S.T;return true}

const start=()=>{RC.stop();$('over').hidden=true;on=true;$('intro').style.opacity=0;$('intro').style.pointerEvents='none';setTimeout(()=>{if(on)$('intro').hidden=true},500);$('hud').hidden=false;$('hud').classList.add('race');$('race').hidden=false;opts(false);$('sheet').hidden=true;$('hud').classList.remove('clean');
 let i=CT.start;const no=k=>!PL[k]||PL[k][3]===0||W.bridges.some(b=>b.name===PL[k][0])||(!CT.kr&&k===0);for(let k=0;k<PL.length&&no(i);k++)i=(i+1)%PL.length;
 S={T:0,sc:0,coin:0,n:0,combo:1,best:1,near:0,clean:0,cleanMax:0,hits:0,boost:.35,cd:3.2,inv:0,shake:0,goalM:pick1(GOALS),done:false,coins:[],clocks:[]};
 setAuto(null);RC.on=true;saved=null;setMode('bike');jump(i);if(P.off||!(road(P.x,P.u)?.m<=0))drop();look.y=look.p=0;
 if(!order()){RC.stop();say('이 도시는 배달할 길을 찾지 못했습니다');return}
 const q=pt(S.nav,8);P.h=Math.atan2(q[0]-P.x,q[1]-P.u);snap=true;S.t=S.given+16;fast=false;$('fast').textContent='부스트';$('fast').setAttribute('aria-pressed','false');
 if(!(AU&&AU.on)&&store.snd!==0)sound(true);if(AU)AU.pv=0;pop('준비',S.goalM[1]+' (보너스 1,000점)');hudT=0};
const stop=()=>{if(!RC.on&&!S)return;RC.on=false;S=null;RC.nav=null;fast=false;$('hud').classList.remove('race');$('race').hidden=true;$('pop').replaceChildren();$('fast').textContent='가속';$('fast').setAttribute('aria-pressed','false');$('fast').classList.remove('full');goal.visible=arrows.visible=false;coins.count=clocks.count=0;$('over').hidden=true};
const add=n=>{S.sc+=Math.round(n*S.combo)};
const mission=()=>{if(S.done)return;const v={coin:S.coin,near:S.near,n:S.n,clean:S.cleanMax}[S.goalM[0]];if(v>=S.goalM[2]){S.done=true;S.sc+=1000;pop('목표 달성!','보너스 1,000점');snd([784,0,.12,.3],[988,.1,.12,.3],[1318,.2,.14,.6])}};
function hit(){if(S.inv>0)return;S.inv=1.6;S.shake=.5;P.v*=.18;S.t-=3;S.combo=1;S.clean=0;S.hits++;pop('쾅!','3초를 잃었습니다');snd([90,0,.35,.28,'square'],[60,.03,.3,.35,'sawtooth']);navigator.vibrate?.(120)}
function end(){const o=S,old=store[cityId]||0,rec=o.sc>old;on=false;if(rec){store[cityId]=o.sc;save()}
 const st=o.sc>=30000?3:o.sc>=14000?2:o.sc>=5000?1:0;$('ot').textContent=rec&&old?'새 최고 기록!':['조금만 더!','초보 배달원','동네 배달왕','전설의 라이더'][st];$('os').innerHTML='<i>'+'★'.repeat(st)+'</i>'+'★'.repeat(3-st);$('op').textContent=o.sc.toLocaleString();
 $('ol').replaceChildren(...[['배달 성공',o.n+'번'],['모은 동전',o.coin+'개'],['최고 콤보','x'+o.best],['이번 목표',o.done?'달성':'실패: '+o.goalM[1]],[CT.name+' 최고 기록',Math.max(o.sc,old).toLocaleString()+'점']].map(([a,b])=>{const l=document.createElement('li'),v=document.createElement('b');l.textContent=a;v.textContent=b;l.append(v);return l}));
 snd([523,0,.12,.3],[392,.18,.12,.3],[330,.36,.14,.6]);stop();$('hud').hidden=true;$('over').hidden=false;$('again').focus({preventScroll:true})}
$('again').onclick=()=>start();$('ofree').onclick=()=>{$('over').hidden=true;$('free').click()};$('ohome').onclick=()=>$('home').click();

function stepR(dt){const paused=!$('opts').hidden;if(paused||mode==='sky')return;if(S.cd>0){const a=Math.ceil(S.cd-.4);S.cd-=dt;const b=Math.ceil(S.cd-.4);if(b!==a){if(b>0&&b<3){pop(b+'');snd([660,0,.10,.15])}else if(b<=0){pop('출발!',S.food+' 배달');snd([990,0,.14,.4]);S.cd=0}}P.v=0;look.t+=dt;return}
 S.T+=dt;const was=S.t;S.t-=dt;S.inv-=dt;S.shake=Math.max(0,S.shake-dt);if(S.t<10&&Math.ceil(S.t)!==Math.ceil(was))snd([880,0,.09,.08]);if(S.t<=0){end();return}
 let gx=joy.x+(key.KeyD||key.ArrowRight?1:0)-(key.KeyA||key.ArrowLeft?1:0),gy=joy.y+(key.KeyW||key.ArrowUp?1:0)-(key.KeyS||key.ArrowDown?1:0);gx=Math.max(-1,Math.min(1,gx));
 const want=fast||key.ShiftLeft||key.ShiftRight||key.Space,bo=want&&S.boost>.01;if(bo)S.boost=Math.max(0,S.boost-dt*.30);S.bo=bo;
 const V=gy<-.4?2:bo?25:14.5;P.v+=(V-P.v)*Math.min(1,dt*(V<P.v?1.8:bo?1.9:1.1));
 // 경로 따라가기 보조: 손을 떼면 길을 따라가고, 좌우 입력은 차선 이동
 const o=S.nav;let bi=S.d,bd=1e9;for(let d=Math.max(0,S.d-12);d<=Math.min(o.L,S.d+45);d+=3){const q=pt(o,d),e=(q[0]-P.x)**2+(q[1]-P.u)**2;if(e<bd){bd=e;bi=d}}S.d=bi;o.d=bi;while(o.i<o.S.length-1&&o.S[o.i]<bi)o.i++;bd=Math.sqrt(bd);
 if(bd>38){S.lost=(S.lost||0)+dt;if(S.lost>.8){S.lost=0;const n=route(P.x,P.u,S.goal[0],S.goal[1]);if(n){n.i=1;S.nav=RC.nav=n;S.d=0}}}else S.lost=0;
 const c=pt(o,bi),f=pt(o,bi+7+P.v*.55),side=(P.x-c[0])*c[4]-(P.u-c[1])*c[3];S.off=(S.off??0)+((Math.abs(gx)>.08?Math.max(-7,Math.min(7,side)):Math.max(-5,Math.min(5,S.off??0)))-(S.off??0))*Math.min(1,dt*8);
 const tx=f[0]+f[4]*S.off,tu=f[1]-f[3]*S.off,da=angd(Math.atan2(tx-P.x,tu-P.u)-P.h),turn=Math.min(1,Math.abs(da)/.9);
 P.h+=da*Math.min(1,dt*(Math.abs(gx)>.08?1.5+2.2*turn:4.2))+gx*dt*1.25;P.lean+=(Math.max(-.42,Math.min(.42,gx*.32+da*.7))-P.lean)*Math.min(1,dt*6);if(Math.abs(da)>.7&&P.v>11)P.v+=(11-P.v)*Math.min(1,dt*3);
 let nx=P.x+Math.sin(P.h)*P.v*dt,nu=P.u+Math.cos(P.h)*P.v*dt;const q=road(nx,nu);
 if(q&&q.m>0&&bd>2.6){const R=q.w+.45,k=q.e||1;nx=q.X+(nx-q.X)/k*R;nu=q.U+(nu-q.U)/k*R}
 if(hitB(nx,nu)>=0){if(hitB(c[0],c[1])<0){nx+=(c[0]-nx)*.35;nu+=(c[1]-nu)*.35}P.v*=.96}
 // 주차된 차는 옆으로 밀려난다
 for(const k of W.pk||[]){const X=nx-k[1],Y=nu-k[2];if(X*X+Y*Y>9)continue;const s=Math.sin(-k[3]),z=Math.cos(-k[3]),al=X*s+Y*z,sd=X*z-Y*s;if(Math.abs(al)<2.5&&Math.abs(sd)<1.25){const m=(sd<0?-1:1)*(1.25-Math.abs(sd));const ax=nx+z*m,au=nu-s*m;nx=ax;nu=au;P.v*=1-Math.min(.6,dt*1.5)}}
 // 길이 끊긴 곳에서 멈추면 경로 위로 되돌린다
 if(S.d>(S.pd||0)+1||S.d<(S.pd||0)-4){S.pd=S.d;S.stk=0}else if((S.stk=(S.stk||0)+dt)>2.2){const e=pt(o,Math.min(o.L,S.d+9));nx=e[0];nu=e[1];S.d+=9;S.off=0;S.stk=0}
 P.x=nx;P.u=nu;P.br=null;P.y+=(gndY(nx,nu)-P.y)*Math.min(1,dt*18);
 // 달리는 차: 충돌과 아슬아슬
 for(const k of cars){if(k.x==null||k.bad)continue;const X=nx-k.x,Y=nu-k.u;if(X*X+Y*Y>90)continue;const al=X*k.hx+Y*k.hu,sd=Math.abs(X*k.hu-Y*k.hx),L=k.k===2?6.3:2.75,w=k.k===2?1.55:1.25;if(Math.abs(al)<L&&sd<w){hit();const g=X*k.hu-Y*k.hx<0?-1:1;P.x+=k.hu*g*(w-sd+.1);P.u-=k.hx*g*(w-sd+.1);k.nt=S.T;break}if(Math.abs(al)<L&&sd<w+1.15&&P.v>9&&S.T-(k.nt??-9)>4&&S.inv<=0){k.nt=S.T;S.near++;S.boost=Math.min(1,S.boost+.16);add(50);pop('아슬아슬!','+'+50*S.combo);snd([1200,0,.07,.12,'triangle'],[1600,.06,.07,.16,'triangle']);mission()}}
 for(let i=S.coins.length;i--;){const k=S.coins[i];if((k[0]-nx)**2+(k[1]-nu)**2<2.4){S.coins.splice(i,1);S.coin++;add(10);S.boost=Math.min(1,S.boost+.035);S.pit=S.T-(S.ct||-9)<.7?Math.min(12,(S.pit||0)+1):0;S.ct=S.T;snd([988*2**(S.pit/12),0,.07,.09,'triangle'],[1318*2**(S.pit/12),.05,.07,.16,'triangle']);mission()}}
 for(let i=S.clocks.length;i--;){const k=S.clocks[i];if((k[0]-nx)**2+(k[1]-nu)**2<2.6){S.clocks.splice(i,1);S.t+=4;pop('+4초');snd([660,0,.12,.15],[880,.09,.12,.15],[1320,.18,.12,.3])}}
 if(Math.hypot(nx-S.goal[0],nu-S.goal[1])<5.5||S.d>o.L-3){const used=S.T-S.t0,left=Math.max(0,S.given-used),b=Math.round(left*20);S.n++;S.clean++;S.cleanMax=Math.max(S.cleanMax,S.clean);add(300+b);const m=S.combo;S.combo=Math.min(5,S.combo+1);S.best=Math.max(S.best,S.combo);const nm=S.food;if(!order()){S.t=0;return}S.t+=S.given;pop(nm+' 배달 완료!',`+${((300+b)*m).toLocaleString()}점, +${S.given}초`);snd([523,0,.12,.2],[659,.08,.12,.2],[784,.16,.12,.2],[1046,.24,.14,.5]);mission()}
 dist+=P.v*dt;P.ph+=P.v*dt*1.05;look.t+=dt;if(look.t>1.2){look.y*=Math.exp(-dt*2);look.p*=Math.exp(-dt*2)}}

function hudR(){if(!S)return;const r=$('race'),t=Math.max(0,Math.ceil(S.t));$('rt').firstChild.textContent=t;r.classList.toggle('low',S.t<10);$('rs').children[0].textContent=S.sc.toLocaleString();$('rs').children[1].textContent='x'+S.combo;$('rb').firstChild.style.width=S.boost*100+'%';$('fast').classList.toggle('full',S.boost>.3);
 $('hood').textContent=S.food+' 배달';$('sub').textContent=`${S.street?S.street+' ':''}${S.who}까지 ${Math.max(0,Math.round((S.nav.L-S.d)/10)*10)} m`}
const MA=new THREE.Matrix4(),QA=new THREE.Quaternion(),VA=new THREE.Vector3(),S1=new THREE.Vector3(1,1,1),UP=new THREE.Vector3(0,1,0);
function drawR(dt,t){if(!S||!RC.on){arrows.visible=false;return}
 let n=0;QA.setFromAxisAngle(UP,t*3.2);for(const k of S.coins)if((k[0]-P.x)**2+(k[1]-P.u)**2<40000&&n<MC)coins.setMatrixAt(n++,MA.compose(VA.set(k[0],k[2]+Math.sin(t*3+n)*.06,-k[1]),QA,S1));coins.count=n;coins.instanceMatrix.needsUpdate=true;
 n=0;for(const k of S.clocks)clocks.setMatrixAt(n++,MA.compose(VA.set(k[0],k[2]+Math.sin(t*2.5)*.12,-k[1]),QA,S1));clocks.count=n;clocks.instanceMatrix.needsUpdate=true;
 n=0;const o=S.nav,ph=(t*7)%9;for(let d=S.d+7+ph;d<Math.min(o.L-4,S.d+215)&&n<26;d+=9){const q=pt(o,d),e=pt(o,d+3);QA.setFromAxisAngle(UP,-Math.atan2(e[0]-q[0]||q[3],e[1]-q[1]||q[4]));arrows.setMatrixAt(n++,MA.compose(VA.set(q[0],gndY(q[0],q[1])+.09,-q[1]),QA,S1))}arrows.count=n;arrows.instanceMatrix.needsUpdate=true;arrows.visible=mode!=='sky';
 gift.rotation.y=t*1.6;gift.position.y=3.2+Math.sin(t*2.4)*.35;const k=1+.12*Math.sin(t*4);ring.scale.set(k,1,k);
 if(S.shake>0){cam.position.x+=(Math.random()-.5)*S.shake*.5;cam.position.y+=(Math.random()-.5)*S.shake*.4;cam.updateMatrixWorld()}
 if(S.bo){cam.fov+=5;cam.updateProjectionMatrix()}}
// 부스트는 누르고 있는 동안만
{const b=$('fast'),f=v=>{if(RC.on){fast=v;b.setAttribute('aria-pressed',v)}};b.addEventListener('pointerdown',e=>{if(RC.on){e.preventDefault();f(true)}});for(const e of['pointerup','pointerleave','pointercancel'])b.addEventListener(e,()=>f(false))}
$('snd').addEventListener('click',()=>{store.snd=AU&&AU.on?1:0;save()});
Object.assign(RC,{start,stop,step:stepR,hud:hudR,draw:drawR,best:id=>store[id]||0});Object.defineProperty(RC,'S',{get:()=>S});
}

// ---------- 루프 ----------
const warm=V3(1.10,1.03,.90);const sv=V3(),cv3=V3();let last=0,ft=16,ftN=0,T0=0;const shC=V3();
function frame(now,fdt){const t=now/1000;let dt=fdt??Math.min(.05,t-last);last=t;U.uT.value=t%3600;if(globe&&globe.on){globeFrame(dt);return}if(!ready)return;moveBoats(t);T0+=dt;
 if(on)step(dt);hear(dt);camera(dt,T0);RC.draw?.(dt,t);sky.position.set(0,0,0);
 const ride=mode==='bike'||mode==='eye';rainL.visible=ride&&wx===1;snowP.visible=ride&&wx===2;{const n=U.uNight.value,t=T[tod],k=ride?1+.32*(1-n):1-.56*(1-n),q=ride?1:1+.36*(1-n);U.uEx.value=ride?1.06+.10*(1-n):1-.13*(1-n);U.uAmb.value.copy(W.amb).multiplyScalar(k);if(ride)U.uAmb.value.multiply(warm);U.uSunC.value.copy(W.sun).multiplyScalar(q)}for(const o of dyn)o.visible=ride;
 if(ride){dress(P.x,P.u);crowd(dt,P.x,P.u);bike.position.set(P.x,P.y+.02,-P.u);bike.rotation.set(0,Math.PI-P.h,0,'YXZ');if(P.br){const s=P.br.proj(P.x,P.u);const a=P.br.y(s.s+1)-P.br.y(s.s-1),d=s.dx*Math.sin(P.h)+s.du*Math.cos(P.h);bike.rotation.x=-Math.atan2(a*d,2)}bike.rotation.z=P.lean;for(const w of wh)w.rotation.x+=P.v*dt/.34;pedal(P.ph*2.2)}
 const f=mode==='sky'||mode==='intro';shC.set(P.x+(f?0:Math.sin(P.h)*110),0,-(P.u+(f?0:Math.cos(P.h)*110)));if(ride){for(const o of[bike,...men])o.visible=false;aim(shC,190,900,z0);castTo(s0,U.uM0);for(const o of[bike,...men])o.visible=true;nearShadow()}else{U.uM0.value.makeScale(0,0,0).setPosition(9,9,9);U.uM2.value.makeScale(0,0,0).setPosition(9,9,9)}
 for(const[c,a,b]of W.pk){const n=ride&&Math.hypot(c.x-P.x,c.z+P.u)<330;a.visible=!n;b.visible=n}
 const pp=post&&Qv>0;U.uPost.value=pp?1:0;
 if(ride)U.uHl.value.set(P.x,-P.u,Math.sin(P.h),-Math.cos(P.h));
 if(ride&&pp){if(envDirty||!cb){envStep(true);envDirty=false}else envStep()}else U.uEk.value=0;
 if(pp){U.uPost.value=1;if(ride&&U.uEnv.value)U.uEk.value=1;post.ao=Qv>1;post.begin();R.render(scene,cam);const n=U.uNight.value,q=sv.copy(U.uSun.value).multiplyScalar(1e4).add(cam.position).project(cam),fr=cv3.setFromMatrixColumn(cam.matrixWorld,2).dot(U.uSun.value)<-.05,wet=wx?0:1;
  post.end(cam,{ride:ride?1:0,t,th:ride?1.15-.75*n:2.2,kb:ride?.085+.10*n:.03,ks:ride&&fr?.55*(1-n)*wet:0,sx:q.x*.5+.5,sy:q.y*.5+.5,mb:ride?Math.max(0,Math.min(.075,(Math.abs(P.v)-9)*.0052)):0})}
 else R.render(scene,cam);if(on)hud(dt)}
{const q=[['자동',2],['높음',2],['보통',1],['가볍게',0]],set=i=>{Qm=q[i][0];Qv=post?q[i][1]:0;try{localStorage.setItem('ride-q',i)}catch(e){}[...$('qls').children].forEach((b,k)=>b.setAttribute('aria-pressed',k===i))};q.forEach(([n],i)=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>set(i);$('qls').append(b)});let k=0;try{k=+localStorage.getItem('ride-q')||0}catch(e){}set(q[k]?k:0)}
function loop(now){requestAnimationFrame(loop);if(document.hidden){last=now/1000;return}const d=now-(loop.p||now);loop.p=now;if(d<200){ft+=(d-ft)*.05;if(++ftN>90){ftN=0;const mx=Math.min(devicePixelRatio||1,low?1.6:2);if(ft>27&&pr>1){pr=Math.max(1,pr*.86);size()}else if(ft>29&&Qv>0&&pr<=1&&Qm==='자동'){Qv--;ft=20}else if(ft>27&&pr>.75){pr=Math.max(.75,pr*.86);size()}else if(ft<17.5&&pr<mx){pr=Math.min(mx,pr*1.08);size()}}}frame(now)}

const bar=f=>{$('bar').style.width=f*100+'%';$('gol').textContent=`${CT.name} 짓는 중 ${Math.round(f*100)}%`};
let busy=false;async function loadCity(id){if(busy||id===cityId)return;busy=true;ready=false;cityId=id;CT=CITIES[id];$('pick').textContent='다른 도시 고르기';
 $('ttl').textContent=CT.title;$('txt').textContent=CT.text;$('src').textContent=CT.src;$('go').disabled=$('free').disabled=true;$('bar').hidden=false;$('gol').textContent=CT.name+' 데이터 불러오는 중';
 try{world.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.isInstancedMesh)o.dispose()});scene.remove(world);world=new THREE.Group();scene.add(world);resetW();chunks.clear();U.uEu.value=/^(paris|rome|barcelona|madrid|milan|florence|prague|budapest|berlin|munich)$/.test(id)?1:0;U.uKR.value=CT.ko?1:CT.kr?.4:0;U.uWall.value.set(...(CT.wall||[1,1,1,0]));U.uRoof.value.set(...(CT.roof||[1,1,1,0]));
  const D=await gz(CT.file);bar(.05);await document.fonts?.load("900 40px 'Gothic A1'",'가A').catch(()=>{});await buildWorld(D,world,bar,low);farMap();
  PL=CT.PL();HD=CT.HD();listPlaces();P.br=null;P.x=PL[0][1];P.u=PL[0][2];if(CT.tod!==undefined){tod=CT.tod;W.ft=1}else if(W.ft){tod=0;W.ft=0}cars.length=folk.length=0;fx=1e9;dist=0;T0=0;ready=true;heightMap();setTime(tod);mapBase();mode='intro';$('bar').hidden=true;$('go').disabled=false;$('gol').textContent='배달 게임 시작';$('free').disabled=false}
 catch(e){cityId='';$('gol').textContent='도시를 불러오지 못했습니다. 다시 골라주세요.';console.error(e)}
 busy=false}
// ---------- 지구본 ----------
let globe=null;
async function buildGlobe(){const S=new THREE.Scene(),C=new THREE.PerspectiveCamera(38,1,.05,60),cv2=document.createElement('canvas');cv2.width=2048;cv2.height=1024;const x=cv2.getContext('2d');const R_=await gz('land.json');x.fillStyle='#000';x.fillRect(0,0,2048,1024);x.fillStyle='#fff';for(const r of R_){x.beginPath();for(let i=0;i<r.length;i+=2)x.lineTo((r[i]/3600+.5)*2048,(.5-r[i+1]/1800)*1024);x.fill()}
 const tx=new THREE.CanvasTexture(cv2);tx.anisotropy=8;
 const m=new THREE.ShaderMaterial({uniforms:{uM:{value:tx},uNz:U.uNz,uT:U.uT},vertexShader:'varying vec3 vN,vP,vO;void main(){vO=normalize(position);vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:`precision highp float;varying vec3 vN,vP,vO;uniform sampler2D uM,uNz;uniform float uT;
  void main(){vec3 o=normalize(vO);vec2 uv=vec2(atan(-o.z,o.x)/6.28318+.5,asin(clamp(o.y,-1.,1.))/3.14159+.5);float la=abs(o.y);vec3 w=abs(o);w/=w.x+w.y+w.z;
   #define T3(k,c) (texture2D(uNz,o.yz*k).c*w.x+texture2D(uNz,o.xz*k).c*w.y+texture2D(uNz,o.xy*k).c*w.z)
   float n=T3(1.3,r),n2=T3(4.7,g),n3=T3(15.,b);float l=smoothstep(.42,.58,textureLod(uM,uv,0.).r+(n3-.5)*.18);
   float dry=smoothstep(.10,.30,la)*(1.-smoothstep(.46,.62,la));vec3 g=mix(vec3(.055,.125,.04),vec3(.10,.14,.05),n2);g=mix(g,vec3(.42,.32,.18),dry*smoothstep(.40,.60,n+n3*.12));g=mix(g,vec3(.12,.14,.08),smoothstep(.62,.8,la));g=mix(g,vec3(.78,.82,.86),smoothstep(.86,.95,la+n2*.08));g*=.6+.8*n3;
   vec3 sea=mix(vec3(.010,.045,.10),vec3(.015,.10,.16),n);sea=mix(sea,vec3(.7,.76,.8),smoothstep(.985,1.02,la+n2*.03));
   vec3 N=normalize(vN),V=normalize(cameraPosition-vP),S=normalize(vec3(-.55,.55,.75));float df=max(dot(N,S),0.);vec3 c=mix(sea,g,l);
   float cl=smoothstep(.54,.70,T3(1.9,b)*.6+T3(6.,r)*.4+uT*0.);c=mix(c,vec3(.85),cl*.72);
   c=c*(.16+1.65*df)+(1.-l)*(1.-cl)*vec3(1.,.95,.8)*pow(max(dot(reflect(-S,N),V),0.),40.)*.45;float f=pow(1.-max(dot(N,V),0.),3.);c+=vec3(.20,.45,.9)*f*(.25+df);
   c=c/(c+.55)*1.35;gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}`});
 const E=new THREE.Mesh(new THREE.SphereGeometry(1,96,64),m);S.add(E);
 const at_=new THREE.Mesh(new THREE.SphereGeometry(1.13,64,48),new THREE.ShaderMaterial({side:THREE.BackSide,transparent:true,depthWrite:false,vertexShader:'varying vec3 vN,vP;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'varying vec3 vN,vP;void main(){float a=pow(max(dot(-normalize(vN),normalize(cameraPosition-vP)),0.),3.5);gl_FragColor=vec4(.35,.62,1.,a*1.5);}'}));S.add(at_);
 const st=[];for(let i=0;i<1400;i++){const v=V3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(30);st.push(v.x,v.y,v.z)}const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.Float32BufferAttribute(st,3));S.add(new THREE.Points(sg,new THREE.PointsMaterial({color:0xbfd0e6,size:1.4,sizeAttenuation:false})));
 const pins=[],box=$('pins');for(const[id,c]of Object.entries(CITIES)){const la=c.la*Math.PI/180,lo=c.lo*Math.PI/180,p=V3(Math.cos(la)*Math.cos(lo),Math.sin(la),-Math.cos(la)*Math.sin(lo)),b=document.createElement('button');b.className='pin';b.innerHTML='<i></i><span></span>';b.lastChild.textContent=c.name;b.onclick=()=>go2(id);box.append(b);pins.push({id,p,b,c})}
 const lst=$('glist'),tabs=$('gtabs');const draw=(k,q='')=>{lst.textContent='';for(const t of tabs.children)t.setAttribute('aria-pressed',t.textContent===k);for(const{id,c}of pins)if(q?(c.name+c.cc).includes(q):c.reg===k){const b=document.createElement('button');b.innerHTML='<b></b><span></span>';b.firstChild.textContent=c.name;const best=RC.best?.(id);b.lastChild.textContent=best?'최고 '+best.toLocaleString()+'점':c.cc;b.onclick=()=>go2(id);lst.append(b)}if(!lst.children.length)lst.textContent='아직 없는 도시입니다'};
 for(const k of REG){const b=document.createElement('button');b.textContent=k;b.onclick=()=>{$('gq').value='';draw(k);const c=pins.filter(p=>p.c.reg===k),m=c.reduce((a,p)=>a.add(p.p),V3()).normalize();globe.aim=[Math.atan2(-m.z,m.x),Math.asin(m.y)]};tabs.append(b)}$('gq').oninput=e=>{const q=e.target.value.trim();q?draw('',q):draw('한국')};
 globe={S,C,pins,y:2.2,p:.55,d:3.6,aim:[2.216,.63],vy:0,on:false,redraw:()=>draw([...tabs.children].find(t=>t.getAttribute('aria-pressed')==='true')?.textContent||'한국')};draw('한국')}
async function go2(id){const c=CITIES[id];globe.aim=[c.lo*Math.PI/180,c.la*Math.PI/180];globe.zoom=1.35;await new Promise(r=>setTimeout(r,TEST?0:900));try{location.hash=id}catch(e){}globe.on=false;globe.zoom=0;$('globe').hidden=true;$('intro').hidden=false;$('intro').style.opacity=1;$('intro').style.visibility='';if(id===cityId){mode='intro';T0=0}else await loadCity(id)}
async function showGlobe(){if(!globe)await buildGlobe();else globe.redraw?.();globe.on=true;on=false;setAuto(null);$('globe').hidden=false;$('intro').hidden=true;$('hud').hidden=true;$('sheet').hidden=true}
function globeFrame(dt){const g=globe,p=innerWidth<innerHeight;if(g.aim){let dy=g.aim[0]-g.y;dy=Math.atan2(Math.sin(dy),Math.cos(dy));g.y+=dy*Math.min(1,dt*3.2);g.p+=(g.aim[1]-g.p)*Math.min(1,dt*3.2);if(Math.abs(dy)<.004&&!g.zoom)g.aim=null}else if(!ptr.size){g.y+=dt*.03}
 const D=g.zoom||(p?6.1:3.6);g.d+=(D-g.d)*Math.min(1,dt*(g.zoom?3.4:4));const c=Math.cos(g.p);g.C.aspect=innerWidth/innerHeight;g.C.position.set(Math.cos(g.y)*c*g.d,Math.sin(g.p)*g.d,-Math.sin(g.y)*c*g.d);g.C.lookAt(0,0,0);if(p)g.C.setViewOffset(innerWidth,innerHeight,0,innerHeight*.17,innerWidth,innerHeight);else g.C.setViewOffset(innerWidth,innerHeight,innerWidth*.14,0,innerWidth,innerHeight);g.C.updateMatrixWorld();
 const used=[];for(const q of g.pins){const f=q.p.dot(g.C.position)/g.d;let vis=f>1/g.d+.06;if(vis){const v=q.p.clone().project(g.C),x=(v.x+1)/2*innerWidth,y=(1-v.y)/2*innerHeight;q.b.style.transform=`translate(${x}px,${y}px)`;const t=!used.some(u=>Math.abs(u[0]-x)<62&&Math.abs(u[1]-y)<20);if(t)used.push([x,y]);q.b.classList.toggle('dot',!t)}q.b.hidden=!vis}
 R.setClearColor(0x04080f,1);R.render(g.S,g.C);R.setClearColor(0,1)}
{const h=location.hash.slice(1);(CITIES[h]?loadCity(h):showGlobe()).then(()=>{if(TEST)self.G={hit:hitB,RC,road,good,zoom,zm:()=>zm,setWx,landAt,showGlobe,globe:()=>globe,route,node,P,U,W,frame,setTime,setMode,jump,setAuto,orb,look,R,cam,step,scene,loadCity,PL:()=>PL,go:()=>$('free').click(),race:()=>$('go').click(),get auto(){return auto}};else requestAnimationFrame(loop)})}
}
