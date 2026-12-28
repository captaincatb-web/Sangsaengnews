// 도시 데이터 → 3D 지형. 결과는 전역 W 에 담긴다
let CT=null; // 현재 도시 설정(cities.js)
const loc=(la,lo)=>CT.loc(la,lo);
let _s=12345;const rnd=()=>(_s=(_s*16807)%2147483647)/2147483647;const hash=i=>{const v=Math.sin(i*127.1+11.7)*43758.5453;return v-Math.floor(v)};
const G0=2; // 지면 높이
const W={};const resetW=()=>Object.assign(W,{b:[],grid:new Map(),segs:[],sgrid:new Map(),nodes:new Map(),bridges:[],land:[],park:[],green:[],water:[],lawn:[],lakes:[],bh:new Map(),chunks:[],pk:[],boats:[],skip:new Set(),clr:null,hill:null,main:null});
// 산 높이(없으면 0)
const hy=(x,u)=>{const h=W.hill;if(!h)return 0;const a=(x-h.x0)/h.g,b=(u-h.u0)/h.g,i=Math.floor(a),j=Math.floor(b);if(i<0||j<0||i>=h.nx-1||j>=h.ny-1)return 0;const f=a-i,g=b-j,z=h.z,k=j*h.nx+i;return (z[k]*(1-f)+z[k+1]*f)*(1-g)+(z[k+h.nx]*(1-f)+z[k+h.nx+1]*f)*g};
const gndY=(x,u)=>G0+hy(x,u);
const GK=(x,u)=>Math.floor(x/64)*4096+Math.floor(u/64);
const inRing=(r,x,u)=>{let c=false;for(let i=0,j=r.length-2;i<r.length;j=i,i+=2){const a=r[i+1],b=r[j+1];if((a>u)!==(b>u)&&x<(r[j]-r[i])*(u-a)/(b-a)+r[i])c=!c}return c};
function addCol(r){const id=W.b.length;W.b.push(r);let a=1e9,b=-1e9,c=1e9,d=-1e9;for(let i=0;i<r.length;i+=2){a=Math.min(a,r[i]);b=Math.max(b,r[i]);c=Math.min(c,r[i+1]);d=Math.max(d,r[i+1])}
 for(let x=Math.floor(a/64);x<=Math.floor(b/64);x++)for(let u=Math.floor(c/64);u<=Math.floor(d/64);u++){const k=x*4096+u;let g=W.grid.get(k);g||W.grid.set(k,g=[]);g.push(id)}}
const hitB=(x,u)=>{const g=W.grid.get(GK(x,u));if(g)for(const i of g)if(inRing(W.b[i],x,u))return i;return -1};

// ---------- 건물 묶음(500m 단위) ----------
const CS=500,chunks=new Map();
function chunk(x,u){const i=Math.floor(x/CS),j=Math.floor(u/CS),k=i*1000+j;let c=chunks.get(k);if(!c)chunks.set(k,c={cx:(i+.5)*CS,cz:-(j+.5)*CS,p:new Buf(Int16Array),s:new Buf(Uint8Array),v:new Buf(Int8Array),i:[],n:0,h:0});return c}
class Buf{constructor(T){this.T=T;this.a=new T(4096);this.n=0}put(a,b,c,d){if(this.n+4>this.a.length){const q=new this.T(this.a.length*2);q.set(this.a);this.a=q}const t=this.a,n=this.n;t[n]=a;t[n+1]=b;t[n+2]=c;t[n+3]=d;this.n=n+4}}
function loft(c,A,B,y0,y1,sd,ty,ht,cap=true){ // A,B: 아래·위 윤곽(반시계). position.w = 벽을 따라간 거리(dm), nv = 법선
 if(y0>G0+6&&ty!==11&&ty!==12)y0-=1.7;const n=A.length/2,hh=Math.round(ht*10),lo=hh&255,hi=hh>>8,X=x=>Math.round((x-c.cx)*10),Z=u=>Math.round((-u-c.cz)*10);let run=0;
 for(let i=0;i<n;i++){const j=(i+1)%n,ax=A[i*2],au=A[i*2+1],bx=A[j*2],bu=A[j*2+1],dx=bx-ax,du=bu-au,L=Math.hypot(dx,du);if(L<.05)continue;const nx=du/L,nu=-dx/L;
  const sl=((ax+bx-B[i*2]-B[j*2])*nx+(au+bu-B[i*2+1]-B[j*2+1])*nu)/2/(y1-y0),k=127/Math.hypot(1,sl),wt=ty===8&&L<15.5&&n<9?9:ty,b=c.n,r0=Math.round(run*10),r1=Math.round((run+L)*10);run=(run+L)%2000;
  c.p.put(X(ax),y0*10,Z(au),r0);c.p.put(X(bx),y0*10,Z(bu),r1);c.p.put(X(B[j*2]),y1*10,Z(B[j*2+1]),r1);c.p.put(X(B[i*2]),y1*10,Z(B[i*2+1]),r0);
  for(let q=0;q<4;q++){c.s.put(sd,wt,lo,hi);c.v.put(nx*k,sl*k,-nu*k,0)}c.i.push(b,b+1,b+2,b,b+2,b+3);c.n+=4}
 if(cap){const b=c.n,v=[],yc=(ty<5||ty===8)&&y1-y0>4?y1-(y1>40?1.5:.9):y1;for(let i=0;i<n;i++){c.p.put(X(B[i*2]),yc*10,Z(B[i*2+1]),0);c.s.put(sd,ty,lo,hi);c.v.put(0,127,0,0);v.push(new THREE.Vector2(B[i*2],B[i*2+1]))}c.n+=n;
  if(n===4)c.i.push(b,b+1,b+2,b,b+2,b+3);else for(const t of THREE.ShapeUtils.triangulateShape(v,[]))c.i.push(b+t[0],b+t[1],b+t[2])}
 c.h=Math.max(c.h,y1)}
const rect=(x,u,w,d,a=0)=>{const c=Math.cos(a),s=Math.sin(a),o=[];for(const[p,q]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const X=p*w/2,Y=q*d/2;o.push(x+X*c-Y*s,u+X*s+Y*c)}return o};
const ngon=(x,u,r,n,a=0)=>{const o=[];for(let i=0;i<n;i++){const t=a+i/n*Math.PI*2;o.push(x+Math.cos(t)*r,u+Math.sin(t)*r)}return o};
const scl=(r,x,u,k)=>r.map((v,i)=>i&1?u+(v-u)*k:x+(v-x)*k);
function cityB(c,r,h,cx,cu,A,q,q2,q3,sd,id){const n=r.length/2,b=G0,ins=inRing(r,cx,cu);
 if(CT.old.some(z=>(cx-z[0])**2+(cu-z[1])**2<z[2]*z[2])&&h<24&&A>30){h=Math.min(h,9);if(!ins){loft(c,r,r,b,b+4,sd,CT.hw||12,b+4,false);loft(c,scl(r,cx,cu,1.01),scl(r,cx,cu,.995),b+3.9,b+5.2,sd,CT.tile||11,b+5);return}const e=Math.min(4,h*.55);loft(c,r,r,b,b+e,sd,CT.hw||12,b+e,false);loft(c,scl(r,cx,cu,1.12),scl(r,cx,cu,.30),b+e-.3,b+e+Math.min(4,Math.sqrt(A)*.2),sd,CT.tile||11,b+h);return}
 const eu=CT.reg==='유럽';let ty=h>110?(q<.45?3:q<.65?4:q<.85?1:2):h>45?(q<(eu?.12:.30)?3:q<(eu?.18:.42)?4:q<.7?1:2):h>20&&!eu?(q<.16?3:q<.5?2:q<.8?1:0):(q<.38?0:q<.72?1:q<.97?2:3);
 if(CT.pitch&&h<34&&n<=6&&ins&&A<1500&&ty<3){const e=Math.min(h*.28,Math.sqrt(A)*.26,6);loft(c,r,r,b,b+h-e,sd,ty,b+h-e,false);loft(c,scl(r,cx,cu,1.03),scl(r,cx,cu,.34),b+h-e,b+h,sd,15,b+h);return}
 if(h>58&&A>500&&ty<3&&ins&&q3<.6){const a=.5+.2*q2,k=.80+.08*q3;loft(c,r,r,b,b+h*a,sd,ty,b+h*a);const z=scl(r,cx,cu,k);loft(c,z,z,b+h*a,b+h,sd,ty,b+h)}
 else if(h>70&&ins&&n<40){const cr=Math.min(13,h*.07),z=scl(r,cx,cu,.72+.18*q2);loft(c,r,r,b,b+h-cr,sd,ty,b+h-cr);loft(c,z,z,b+h-cr-1.4,b+h,sd,q3<.5?6:ty,b+h)}
 else loft(c,r,r,b,b+h,sd,ty,b+h);
 if(ins&&h>11&&A>240){const s=Math.min(2.6+Math.sqrt(A)*.13,10),t=2.2+q3*2,a=Math.atan2(r[3]-r[1],r[2]-r[0]),z=rect(cx,cu,s,s*.7,a);loft(c,z,z,b+h,b+h+t,sd,ty>2?6:ty,b+h+t)}}
function building(r,h,id){
 let A=0,cx=0,cu=0;const n=r.length/2;for(let i=0,j=n-1;i<n;j=i++){const f=r[j*2]*r[i*2+1]-r[i*2]*r[j*2+1];A+=f;cx+=(r[j*2]+r[i*2])*f;cu+=(r[j*2+1]+r[i*2+1])*f}
 A/=2;cx/=6*A;cu/=6*A;const c=chunk(cx,cu),q=hash(id),q2=hash(id+.37),q3=hash(id+.71),sd=Math.floor(q2*255);let ty;
 if(CT.kr){if(!CT.ko)return cityB(c,r,h,cx,cu,A,q,q2,q3,sd,id);const biz=CT.biz.some(z=>(cx-z[0])**2+(cu-z[1])**2<z[2]*z[2]);
  if(CT.old.some(z=>(cx-z[0])**2+(cu-z[1])**2<z[2]*z[2])&&h<14&&A>30){if(!inRing(r,cx,cu)){loft(c,r,r,G0,G0+4,sd,CT.hw||12,G0+4,false);loft(c,scl(r,cx,cu,1.01),scl(r,cx,cu,.995),G0+3.9,G0+5.2,sd,CT.tile||11,G0+5);return}h=Math.min(h,8);const e=Math.min(3.2,h*.55),R=scl(r,cx,cu,1.12);loft(c,r,r,G0,G0+e,sd,CT.hw||12,G0+e,false);loft(c,R,scl(r,cx,cu,.30),G0+e-.3,G0+e+Math.min(3.4,Math.sqrt(A)*.2),sd,CT.tile||11,G0+h);return}
  ty=h>27&&h<150&&!biz&&A<2600?8:h>32?(q<.42?3:q<.60?4:q<.80?1:2):h>16?(q<.24?3:q<.30?4:q<.55?2:q<.85?1:0):(q<.40?0:q<.66?1:q<.96?2:3);
  loft(c,r,r,G0,G0+h,sd,ty,G0+h);if(h>12&&A>150){const s=Math.min(2.6+Math.sqrt(A)*.12,9),t=2.4+q3*1.4,e=ty===8?Math.sqrt(A)*.25:0,a=Math.atan2(r[3]-r[1],r[2]-r[0]);if(inRing(r,cx,cu)){const z=rect(cx+Math.cos(a)*e,cu+Math.sin(a)*e,s,s*.75,a);loft(c,z,z,G0+h,G0+h+t,sd,ty===8?2:ty>2?6:ty,G0+h+t)}}return}
 const down=cu<2600||(cu>5600&&cu<8000);
 if(h>110)ty=q<(down?.30:.24)?3:q<(down?.50:.36)?4:q<.68?1:q<.86?0:2;else if(h>45)ty=q<.16?3:q<.22?4:q<.5?1:q<.76?2:0;else ty=q<.62?0:q<.84?1:q<.96?2:3;
 const fo=CT.force&&h>100&&CT.force.find(f=>Math.hypot(f[0]-cx,f[1]-cu)<30);if(fo)ty=fo[2];const b=G0,inside=inRing(r,cx,cu);
 if(h>58&&A>650&&ty<3&&inside&&q3<.8&&!fo){const a=.42+.2*q2,e=a+(1-a)*.55,k1=.80+.08*q3,k2=k1*.74;
  loft(c,r,r,b,b+h*a,sd,ty,b+h*a);const r1=scl(r,cx,cu,k1),r2=scl(r,cx,cu,k2);loft(c,r1,r1,b+h*a,b+h*e,sd,ty,b+h*e);loft(c,r2,r2,b+h*e,b+h,sd,ty,b+h);
 }else if(h>75&&inside&&n<40){const cr=Math.min(13,h*.07),k=.70+.18*q2;loft(c,r,r,b,b+h-cr,sd,ty,b+h-cr);const z=scl(r,cx,cu,k);loft(c,z,z,b+h-cr-1.4,b+h,sd,q3<.5?6:ty,b+h)}else loft(c,r,r,b,b+h,sd,ty,b+h);
 if(inside&&h>11&&A>220){const s=Math.min(3+Math.sqrt(A)*.16,14)*(h>58?.8:1),t=2.5+q3*2.5;const a=Math.atan2(r[3]-r[1],r[2]-r[0]);
  const z=rect(cx,cu,s,s*.7,a);loft(c,z,z,b+h,b+h+t,sd,ty>2?6:ty,b+h+t);
  if(q3<.36&&h<95&&h>17){const e=Math.sqrt(A)*.24,wx=cx+Math.cos(a+1)*e,wu=cu+Math.sin(a+1)*e;if(inRing(r,wx,wu)){const o=ngon(wx,wu,1.7,8),l=ngon(wx,wu,.9,4),y=b+h;
   loft(c,l,l,y,y+3.2,sd,6,y+4,false);loft(c,o,o,y+3.2,y+6.8,sd,5,y+7);loft(c,scl(o,wx,wu,1.08),scl(o,wx,wu,.08),y+6.8,y+8.3,sd,5,y+9,false)}}}
 return[cx,cu]}

// ---------- 소품 메시 ----------
class Prop{constructor(){this.p=[];this.n=[];this.c=[];this.i=[]}
 add(g,col,code=0,m){const a=g.attributes.position,b=g.attributes.normal,o=this.p.length/3,v=V3(),q=m?new THREE.Matrix3().getNormalMatrix(m):null,C=new THREE.Color(col).convertSRGBToLinear();
  for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i);m&&v.applyMatrix4(m);this.p.push(v.x,v.y,v.z);v.fromBufferAttribute(b,i);q&&v.applyMatrix3(q).normalize();this.n.push(v.x,v.y,v.z);this.c.push(C.r,C.g,C.b,code)}
  if(g.index)for(const i of g.index.array)this.i.push(i+o);else for(let i=0;i<a.count;i++)this.i.push(i+o);return this}
 box(w,h,d,x,y,z,col,code=0,ry=0,top=1){const g=new THREE.BoxGeometry(w,h,d);if(top!==1){const a=g.attributes.position;for(let i=0;i<a.count;i++)if(a.getY(i)>0){a.setZ(i,a.getZ(i)*top);a.setX(i,a.getX(i)*(.5+top*.5))}g.computeVertexNormals()}
  return this.add(g,col,code,new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z))}
 rod(a,b,r,col,code=0,n=5,r2=r){const A=V3(...a),B=V3(...b),d=B.clone().sub(A),L=d.length();const m=new THREE.Matrix4().compose(A.add(B).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(V3(0,1,0),d.divideScalar(L)),V3(1,1,1));
  return this.add(new THREE.CylinderGeometry(r2,r,L,n,1,n<5),col,code,m)}
 ball(r,x,y,z,col,code=0,sx=1,sy=1,sz=1,d=10){return this.add(new THREE.SphereGeometry(r,d,Math.max(5,d*.7|0)),col,code,new THREE.Matrix4().makeScale(sx,sy,sz).setPosition(x,y,z))}
 // 단면을 이어 만든 매끈한 면. sec=[[점,...],...] 각 단면의 점 수는 같다
 skin(sec,col,code=0,closed=false,cap=false){const n=sec[0].length,p=[],ix=[];for(const q of sec)for(const v of q)p.push(...v);const m=closed?n:n-1;for(let i=0;i<sec.length-1;i++)for(let j=0;j<m;j++){const a=i*n+j,b=i*n+(j+1)%n,c=a+n,d=b+n;ix.push(a,c,b,b,c,d)}
  if(cap)for(const i of[0,sec.length-1]){const k=p.length/3,q=sec[i];let x=0,y=0,z=0;for(const v of q){x+=v[0]/n;y+=v[1]/n;z+=v[2]/n}p.push(x,y,z);for(let j=0;j<n;j++)i?ix.push(i*n+j,k,i*n+(j+1)%n):ix.push(i*n+j,i*n+(j+1)%n,k)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return this.add(g,col,code)}
 // 높이별 타원 단면: [y, x, z, 반폭x, 반폭z]
 body(rs,col,code=0,n=14){return this.skin(rs.map(q=>Array.from({length:n},(_,i)=>{const a=i/n*6.28318;return[q[1]+Math.cos(a)*q[3],q[0],q[2]-Math.sin(a)*q[4]]})),col,code,true,true)}
 // 모서리가 둥근 상자
 rbox(w,h,d,x,y,z,col,code=0,rx=0,e=.38,ry=0){const q=Prop.q;if(q>1)return this.box(w*.94,h*.92,d*.94,x,y,z,col,code,ry);const g=new THREE.SphereGeometry(1,q?8:16,q?6:12),a=g.attributes.position,f=v=>Math.sign(v)*Math.pow(Math.abs(v),e);for(let i=0;i<a.count;i++)a.setXYZ(i,f(a.getX(i))*w/2,f(a.getY(i))*h/2,f(a.getZ(i))*d/2);g.computeVertexNormals();return this.add(g,col,code,new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,0)).setPosition(x,y,z))}
 geo(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));g.setAttribute('c',new THREE.Float32BufferAttribute(this.c,4));g.setIndex(this.i);return g}
 mesh(m=mProp){const o=new THREE.Mesh(this.geo(),m);o.layers.enable(1);return o}}

// ---------- 다리 ----------
const sm=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
class Bridge{constructor(o){Object.assign(this,o);const p=this.pts;this.S=[0];for(let i=1;i<p.length;i++)this.S.push(this.S[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));this.L=this.S[p.length-1];
  this.t=this.tow.map(q=>this.proj(...q).s)}
 at(s){const S=this.S,p=this.pts;let i=1;while(i<S.length-1&&s>S[i])i++;const f=(s-S[i-1])/(S[i]-S[i-1]),a=p[i-1],b=p[i],l=S[i]-S[i-1];return{x:a[0]+(b[0]-a[0])*f,u:a[1]+(b[1]-a[1])*f,dx:(b[0]-a[0])/l,du:(b[1]-a[1])/l}}
 y(s){const[a,b]=this.t,D=this.deck-G0-.1;return G0+.1+D*(sm(-a*.1,a*1.02,s)*.9+.1*sm(0,a,s))*(1-sm(b-(this.L-b)*.02,this.L+(this.L-b)*.05,s))+ (s>a&&s<b?4*(1-Math.pow((s-(a+b)/2)/((b-a)/2),2)):0)}
 proj(x,u){let r={d:1e9};const p=this.pts;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],l=this.S[i]-this.S[i-1],dx=(b[0]-a[0])/l,du=(b[1]-a[1])/l;let t=(x-a[0])*dx+(u-a[1])*du;t=Math.max(i===1?-9:0,Math.min(i===p.length-1?l+9:l,t));const o=(x-a[0]-dx*t)*du-(u-a[1]-du*t)*dx,d=Math.hypot(x-a[0]-dx*t,u-a[1]-du*t);if(d<r.d)r={d,s:this.S[i-1]+t,o,dx,du}}return r}
 build(){const P=new Prop(),H=this.w/2,n=Math.ceil(this.L/12),st=this.stone,mc=this.col;const pt=(s,o,y)=>{const a=this.at(s);return[a.x+a.du*o,y,-(a.u-a.dx*o)]};
  // 상판
  const strip=(o0,o1,dy0,dy1,col,code)=>{const g=new THREE.BufferGeometry(),p=[],ix=[];for(let i=0;i<=n;i++){const s=i/n*this.L,y=this.y(s);p.push(...pt(s,o0,y+dy0),...pt(s,o1,y+dy1));if(i<n){const k=i*2;ix.push(k,k+2,k+1,k+1,k+2,k+3)}}g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();const N=g.attributes.normal;if(dy0===dy1&&dy0>=0&&N.getY(0)<0)for(let i=0;i<N.count*3;i++)N.array[i]*=-1;P.add(g,col,code)};
  strip(-H,H,0,0,'#6a6b6d',12);strip(-H,H,-2.4,-2.4,mc,13);strip(-H,-H,-2.4,1.0,mc,13);strip(H,H,-2.4,1.0,mc,13);for(const z of[-1,1]){strip(z*(H-.28),z*(H-.28),0,1.0,mc,13);strip(z*(H-.28),z*H,1.0,1.0,mc,13)}
  if(this.style){for(const o of[-.14,.14])strip(o-.06,o+.06,.04,.04,'#d9a520',0);for(let o=3.4;o<H-2;o+=3.3)for(const z of[-1,1])strip(z*o-.06,z*o+.06,.04,.04,'#c9c9c2',0)}
  if(st){strip(-3,3,.03,.03,'#8d7458',5);for(const o of[-3.1,3.1])strip(o,o,0,1.15,'#8d7a63',0)}
  for(const o of[-H*.62,H*.62])strip(o-.08,o+.08,.04,.04,'#cfcfc6',0);
  // 접속교 교각
  for(let s=70;s<this.L-60;s+=38){if(!this.style&&s>this.t[0]-20&&s<this.t[1]+20)continue;const y=this.y(s)-2.4;if(y<7)continue;const a=this.at(s),r=Math.atan2(a.du,a.dx);P.box(4,y,this.w-2,a.x,y/2,-a.u,st?'#8b7d6b':mc,st?6:0,r)}
  const T=this.top;if(this.style){this.extra(P,pt,H);return P.mesh()}
  for(const s of this.t){const a=this.at(s),r=Math.atan2(a.du,a.dx),y=this.y(s);
   if(st){const sh=new THREE.Shape([[-H-3,0],[H+3,0],[H+3,T],[-H-3,T]].map(q=>new THREE.Vector2(...q)));
     for(const z of[-1,1]){const w=(H-3.4)/1,x0=z>0?2:-2-w+0,h=new THREE.Path(),l=z>0?2.2:-H+.6,rr=z>0?H-.6:-2.2,m=(l+rr)/2,b=y-.5,e=y+17;h.moveTo(l,b);h.lineTo(l,e);h.quadraticCurveTo(l,e+7,m,e+12);h.quadraticCurveTo(rr,e+7,rr,e);h.lineTo(rr,b);h.lineTo(l,b);sh.holes.push(h)}
     const g=new THREE.ExtrudeGeometry(sh,{depth:12,bevelEnabled:false,curveSegments:8});g.translate(0,0,-6);const m=new THREE.Matrix4().makeRotationY(r+Math.PI/2).setPosition(a.x,0,-a.u);P.add(g,'#94836f',6,m);
     P.box(14,3,this.w+10,a.x,T,-a.u,'#a3927c',6,r);P.box(18,14,this.w+12,a.x,5,-a.u,'#7d7060',6,r)}
   else{for(const o of[-H-1.4,H+1.4]){const q=pt(s,o,0);P.box(4.5,T,3.2,q[0],T/2,q[2],mc,0,r);}
     for(let h=y+14;h<T;h+=(T-y)/4.2){P.box(3,2.6,this.w,a.x,h,-a.u,mc,0,r)}
     for(let h=y+14;h<T-14;h+=(T-y)/4.2){const e=h+(T-y)/4.2;for(const z of[-1,1])P.rod(pt(s,-H*z,h),pt(s,H*z,Math.min(e,T)),.6,mc)}
     P.box(5,3,this.w+7,a.x,T,-a.u,mc,0,r);P.box(12,10,this.w+14,a.x,3,-a.u,'#8d8a84',6,r)}}
  // 주케이블과 행어
  const[a,b]=this.t,cy=s=>{if(s<a){const f=s/a;return this.y(0)+ (T-this.y(0))*Math.pow(f,1.55)}if(s>b){const f=(this.L-s)/(this.L-b);return this.y(this.L)+(T-this.y(this.L))*Math.pow(f,1.55)}const m=(a+b)/2,q=(s-m)/((b-a)/2),lo=this.y(m)+3;return lo+(T-lo)*q*q};
  if(T){for(const o of st?[-H-.6,-3.6,3.6,H+.6]:[-H-1,H+1]){let pv=null;for(let i=0;i<=90;i++){const s=i/90*this.L,q=pt(s,o,cy(s));pv&&cy(s)>this.y(s)-3&&P.rod(pv,q,st?.24:.42,st?'#b5aa98':mc,0,5);pv=q}
    for(let s=a*.35;s<this.L-(this.L-b)*.35;s+=9){const y=this.y(s),c=cy(s);if(c>y+1.5)P.rod(pt(s,o,y),pt(s,o,c),.055,st?'#b9b0a2':'#9aa3a8',0,3)}
    if(st)for(const t of[a,b])for(const z of[-1,1])for(let k=1;k<15;k++){const s=t+z*k*9;P.rod(pt(t,o,T-3),pt(s,o,this.y(s)),.05,'#b9b0a2',0,3)}}}
  if(st){for(let s=40;s<this.L-20;s+=46)for(const o of[-3.2,3.2]){const y=this.y(s),q=pt(s,o,y),k=pt(s,o,y+5.2);P.rod(q,k,.07,'#3b4a44',0,5);P.ball(.24,k[0],k[1]+.2,k[2],'#fff3d6',3,1,1,1,6)}
   const y=T+1.5;for(const s of this.t){const q=pt(s,0,y);P.rod(q,[q[0],y+9,q[2]],.1,'#ddd',0,5);P.box(3.4,1.9,.06,q[0]+1.8,y+7.9,q[2],'#b3263a',0)}}
  return P.mesh()}}

Bridge.prototype.extra=function(P,pt,H){const L=this.L,c=this.col,Y=s=>this.y(s),a0=this.t[0],a1=this.t[1];
 const arch=(s0,s1,h,o,r)=>{let v=null;for(let i=0;i<=22;i++){const f=i/22,s=s0+(s1-s0)*f,q=pt(s,o,Y(s)+h*4*f*(1-f));v&&P.rod(v,q,r,c,0,6);if(i%2===0&&i>1&&i<21)P.rod(pt(s,o,Y(s)),q,.12,c,0,4);v=q}};
 const m=(a0+a1)/2,k=this.style;
 if(k==='arch')for(const o of[-H+.4,H-.4])arch(m-85,m+85,34,o,1.1),arch(m-150,m-90,12,o,.6),arch(m+90,m+150,12,o,.6);
 if(k==='harbour'){for(const o of[-H+1,H-1]){let v=null,z=null;for(let i=0;i<=28;i++){const f=i/28,s=a0+(a1-a0)*f,e=4*f*(1-f),q=pt(s,o,-6+96*e+G0+8),t=pt(s,o,10+108*Math.pow(e,.8)+G0+8+18*(1-e)),y=Y(s);if(v){P.rod(v,q,1.5,c,0,4);P.rod(z,t,1.5,c,0,4);P.rod(v,t,.7,c,0,3)}P.rod(q,t,.8,c,0,3);if(q[1]>y+2)P.rod(pt(s,o,y),q,.4,c,0,3);else P.rod(q,pt(s,o,y),.8,c,0,3);if(i%2===0&&o<0)P.rod(t,pt(s,-o,t[1]),.7,c,0,3);v=q;z=t}for(const s of[a0-9,a1+9]){const t=pt(s,o*1.12,0);P.box(16,86,12,t[0],43,t[2],'#b9ab90',6,Math.atan2(this.at(s).du,this.at(s).dx))}}}
 if(k==='arches'){const n=6,w=(a1-a0-60)/n;for(let i=0;i<n;i++)for(const o of[-H+.3,H-.3])arch(a0+30+i*w+3,a0+30+(i+1)*w-3,w*.17,o,.7)}
 if(k==='truss'){const n=Math.round((a1-a0)/14);for(const o of[-H+.2,H-.2])for(let i=0;i<n;i++){const s=a0+i*14,e=s+14,h=9;P.rod(pt(s,o,Y(s)+h),pt(e,o,Y(e)+h),.35,c,0,4);P.rod(pt(s,o,Y(s)+(i&1?h:0)),pt(e,o,Y(e)+(i&1?0:h)),.28,c,0,4);P.rod(pt(s,o,Y(s)),pt(s,o,Y(s)+h),.24,c,0,4)}for(let i=0;i<=n;i+=2){const s=a0+i*14;P.rod(pt(s,-H,Y(s)+9),pt(s,H,Y(s)+9),.3,c,0,4)}}
 if(k==='cable'){const T=92;for(const[z,o]of[[-14,-H],[-14,H],[14,-H],[14,H]]){P.rod(pt(m+z,o,Y(m)-14),pt(m+z*.25,o*.18,T-14),1.7,'#d8d5cc',0,8,1.1)}P.rod(pt(m,0,T-16),pt(m,0,T),2.4,'#d8d5cc',0,8,1.4);P.ball(2.2,...pt(m,0,T+1.5),'#ffcf6a',3);
  for(const z of[-1,1])for(const o of[-H+.5,H-.5])for(let i=1;i<13;i++)P.rod(pt(m,0,T-6-i*1.2),pt(m+z*(10+i*11),o,Y(m+z*(10+i*11))),.14,'#e6d9a8',0,4)}
 if(k==='fountain'){const cs=['#ff3b5c','#ff9d2e','#ffe14a','#3bd16f','#35a7ff','#8a5bff'];for(const z of[-1,1])for(let i=0;i<110;i++){const s=a0+60+(a1-a0-120)*i/110;let v=pt(s,z*H,Y(s)-1);for(let q=1;q<=5;q++){const e=pt(s,z*(H+q*5),Y(s)-1+q*1.3-q*q*.85);P.rod(v,e,.05+q*.022,cs[(i/6|0)%6],14,4);v=e}}}
 for(let s=30;s<L-20;s+=34)for(const z of[-1,1]){const y=Y(s),q=pt(s,z*(H-.2),y),e=pt(s,z*(H-.2),y+8.5),t=pt(s,z*(H-2.4),y+8.7);P.rod(q,e,.08,'#aeb4b6',0,5);P.rod(e,t,.06,'#aeb4b6',0,4);P.box(.7,.12,.3,t[0],t[1],t[2],'#ffe9c0',3)}};

async function buildWorld(D,scene,prog,low){
 const tick=()=>new Promise(r=>setTimeout(r));let t0=performance.now();const breathe=async f=>{if(performance.now()-t0>30){prog(f);await tick();t0=performance.now()}};
 const roadNear=(x,u,m)=>{const g=W.sgrid.get(Math.floor(x/128)*4096+Math.floor(u/128));if(g)for(const s of g)for(let i=1;i<s.p.length;i++){const a=s.p[i-1],b=s.p[i],l=s.S[i]-s.S[i-1]||1,t=Math.max(0,Math.min(1,((x-a[0])*(b[0]-a[0])+(u-a[1])*(b[1]-a[1]))/l/l));if(Math.hypot(x-a[0]-(b[0]-a[0])*t,u-a[1]-(b[1]-a[1])*t)<s.h+m)return true}return false};
 const edge=CT.file.startsWith('c/')?(low?1300:2300):0,rim=[];const other=[];let id=0,i=0,hr=0;const LM=CT.replace();
 const segN=(r,o)=>{const p=[];for(let j=o;j<r.length;j+=2)p.push([r[j]/10,r[j+1]/10]);return{p,k0:r[o]+','+r[o+1],k1:r[r.length-2]+','+r[r.length-1]}};
 for(const r of D){D[i++]=0;const k=r[0];
  if(k==='b'){const a=new Float32Array(r.length-2);let x=r[2],u=r[3];a[0]=x/10;a[1]=u/10;for(let j=4,o=2;j<r.length;j+=2){x+=r[j];u+=r[j+1];a[o++]=x/10;a[o++]=u/10}
   id++;const h=r[1]/10;if(low&&CT.R&&CT.file==='seoul.json'&&h<9.5&&a.length===8){const A=Math.abs((a[2]-a[0])*(a[5]-a[1])-(a[3]-a[1])*(a[4]-a[0]));if(A<118&&id%2){addCol(a);continue}}
   let skip=false;for(const l of LM)if((l[3]&&Math.hypot(a[0]-l[0],a[1]-l[1])<l[3])||Math.abs(a[0]-l[0])<220&&Math.abs(a[1]-l[1])<220&&h>=l[2]&&(l[3]?Math.hypot(a[0]-l[0],a[1]-l[1])<l[3]||inRing(a,l[0],l[1]):inRing(a,l[0],l[1])))skip=true;
   if(edge){const L=CT.lim,z=a[0],q=a[1];if(!skip&&h<95&&(z-L[0]<edge||L[1]-z<edge||q-L[2]<edge||L[3]-q<edge))rim.push([a,h])}
   if(CT.ads(a[0],a[1]))W.bh.set(W.b.length,h);if(skip||CT.hw&&h<14&&CT.old.some(z=>(a[0]-z[0])**2+(a[1]-z[1])**2<z[2]*z[2]))W.skip.add(W.b.length);addCol(a);if(!skip)building(a,h,id);await breathe(.05+.7*i/D.length)}
  else if(k==='st'){const s=segN(r,2);const ip=s.p.every(q=>q[0]>-725&&q[0]<30&&q[1]>7995&&q[1]<12035);s.h=ip?Math.min(4.8,r[1]/10):r[1]/10;W.segs.push(s)}
  else if(k==='sk'){const s=segN(r,4);s.h=r[1]/10;s.one=r[2];s.name=r[3].replace(/\s*\([^)]*\)/g,'');W.segs.push(s)}
  else if(k==='br')W.bridges.push(new Bridge(Object.assign({name:r[1],w:r[6]/10,deck:17,top:0,style:'girder',col:'#8e9496'},CT.br[r[1]]||{},(()=>{const a=[r[2]/10,r[3]/10],b=[r[4]/10,r[5]/10],f=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],L=Math.hypot(b[0]-a[0],b[1]-a[1]);return{pts:[a,b],tow:[f(170/L),f(1-170/L)]}})())));
  else if(k==='hill')W.hill={x0:r[1],u0:r[2],g:r[3],nx:r[4],ny:r[5],z:new Float32Array(r[4]*r[5])};
  else if(k==='h'){const h=W.hill,o=hr++*h.nx;for(let q=1;q<r.length;q++)h.z[o+q-1]=r[q]}
  else if(k==='water')W.water.push(r.slice(1).map(q=>q.map(v=>v/10)));
  else if(k==='land'||k==='park'||k==='other'||k==='green'){const a=r.slice(1).map(v=>v/10);(k==='other'?other:W[k]).push(a)}}
 CT.landmarks(scene);
 for(const a of CT.bridges||[])W.bridges.push(new Bridge(a));
 for(const b of W.bridges)scene.add(b.mesh=b.build());prog(.78);await tick();

 // ---------- 주변 지역 건물(가상) ----------
 if(CT.kr){const X0=CT.R[0],U0=CT.R[2],S=16,mw=Math.ceil((CT.R[1]-X0)/S),mh=Math.ceil((CT.R[3]-U0)/S),c=document.createElement('canvas');c.width=mw;c.height=mh;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';for(const q of W.water){g.beginPath();for(const r of q){for(let j=0;j<r.length;j+=2)g[j?'lineTo':'moveTo']((r[j]-X0)/S,(r[j+1]-U0)/S);g.closePath()}g.fill('evenodd')}
  const m=g.getImageData(0,0,mw,mh).data;W.wet=(x,u)=>{const a=Math.floor((x-X0)/S),b=Math.floor((u-U0)/S);return a>=0&&b>=0&&a<mw&&b<mh&&m[(b*mw+a)*4+3]>128};W.mask=(x,u)=>!W.wet(x,u)&&x>X0&&x<CT.R[1]&&u>U0&&u<CT.R[3]}
 else{const c=document.createElement('canvas'),X0=-7000,U0=-6000,S=20;c.width=750;c.height=1400;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';
  for(const r of other){g.beginPath();for(let j=0;j<r.length;j+=2)g.lineTo((r[j]-X0)/S,(r[j+1]-U0)/S);g.fill()}
  g.fillStyle='#000';for(const r of W.land){g.beginPath();for(let j=0;j<r.length;j+=2)g.lineTo((r[j]-X0)/S,(r[j+1]-U0)/S);g.fill()}
  const m=g.getImageData(0,0,750,1400).data;W.mask=(x,u)=>{const a=Math.floor((x-X0)/S),b=Math.floor((u-U0)/S);return a>=0&&b>=0&&a<750&&b<1400&&m[(b*750+a)*4]>128};W.wet=(x,u)=>!W.mask(x,u)&&!W.land.some(r=>inRing(r,x,u));
  const t=.32,ct=Math.cos(t),st=Math.sin(t);const hub=[[2900,650,500,130],[2650,7350,500,150],[-2300,1500,420,190],[3300,2900,300,90],[-2300,3300,400,60]];
  const lim=low?4700:5600;let n=0;
  for(let gx=-140;gx<140;gx++)for(let gz=-160;gz<60;gz++){for(let a=0;a<6;a++)for(let b=0;b<2;b++){
    const qx=gx*90+14+19+b*38,qz=gz*220+16+17+a*34,x=ct*qx+st*qz,z=-st*qx+ct*qz,u=-z; // 셰이더 격자 회전의 역변환
    if(x<-lim||x>lim||u<-3500||u>19500||!W.mask(x,u)||!W.mask(x+25,u)||!W.mask(x-25,u))continue;
    const far=Math.abs(x)-2300,q=hash(gx*13.7+gz*3.1+a*.7+b*.31);if(q<.10+Math.max(0,far)/6500)continue;
    if(W.bridges.some(b=>b.proj(x,u).d<34))continue;
    let h=7+q*11;for(const[k,l,r,e]of hub){const f=Math.exp(-((x-k)**2+(u-l)**2)/r/r);if(hash(q*991+k)<.75*f+.02)h+=e*f*hash(q*77)+4}
    if(hash(q*313)>.975)h+=30;
    const w=30+q*5,r=rect(x,u,w,31,t),ch=chunk(x,u);const ty=h>55?(q>.6?3:2):h>25?2:q<.6?0:q<.85?1:2;loft(ch,r,r,G0,G0+h,Math.floor(hash(q*55)*255),ty,G0+h);
    if(x>1500&&x<3600&&u<4000&&u>0)addCol(r);n++}
   if(gz%20===0)await breathe(.78+.1*(gx+140)/280)}}

 // ---------- 데이터 바깥 건물(가상): 경계 근처 실제 건물을 거울처럼 뒤집어 채움 ----------
 if(edge&&rim.length){const L=CT.lim,X0=CT.R[0],U0=CT.R[2],S=16,mw=Math.ceil((CT.R[1]-X0)/S),mh=Math.ceil((CT.R[3]-U0)/S),c=document.createElement('canvas');c.width=mw;c.height=mh;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';for(const q of W.park){g.beginPath();for(let j=0;j<q.length;j+=2)g[j?'lineTo':'moveTo']((q[j]-X0)/S,(q[j+1]-U0)/S);g.fill()}
  const m=g.getImageData(0,0,mw,mh).data,no=(x,u)=>W.wet(x,u)||m[(Math.floor((u-U0)/S)*mw+Math.floor((x-X0)/S))*4+3]>128||hy(x,u)>1.5,cap=low?7000:17000,job=[];
  for(const[a,h]of rim){const ex=a[0]-L[0]<edge?L[0]:L[1]-a[0]<edge?L[1]:null,eu=a[1]-L[2]<edge?L[2]:L[3]-a[1]<edge?L[3]:null;if(ex!==null)job.push([a,h,ex,null]);if(eu!==null)job.push([a,h,null,eu]);if(ex!==null&&eu!==null)job.push([a,h,ex,eu])}
  const keep=Math.min(1,cap/job.length);let k=0;for(const[a,h,ex,eu]of job){k++;const n=a.length,b=new Float32Array(n),fl=(ex===null)!==(eu===null);let bad=false;
   for(let j=0;j<n;j+=2){const q=fl?n-2-j:j,x=ex===null?a[q]:2*ex-a[q],u=eu===null?a[q+1]:2*eu-a[q+1];b[j]=x;b[j+1]=u;if(x<=X0+40||u<=U0+40||x>=CT.R[1]-40||u>=CT.R[3]-40||no(x,u))bad=true}
   if(bad)continue;const far=Math.max(L[0]-b[0],b[0]-L[1],L[2]-b[1],b[1]-L[3]);if(far<9||hash(k*1.37)>keep*(1.15-.55*far/edge))continue;building(b,Math.min(h,34+hash(k)*20),1e5+k);if(k%200===0)await breathe(.8)}
  rim.length=0}

 // ---------- 건물 메시 ----------
 W.chunks=[];
 for(const c of chunks.values()){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(c.p.a.slice(0,c.p.n),4));g.setAttribute('position4',g.attributes.position);g.setAttribute('s',new THREE.BufferAttribute(c.s.a.slice(0,c.s.n),4));g.setAttribute('nv',new THREE.BufferAttribute(c.v.a.slice(0,c.v.n),4));
  g.setIndex(new THREE.BufferAttribute(c.n<65536?new Uint16Array(c.i):new Uint32Array(c.i),1));g.boundingSphere=new THREE.Sphere(V3(0,c.h*5,0),Math.hypot(CS*.95,c.h/2)*10);
  for(const a of[g.attributes.position,g.attributes.s,g.attributes.nv,g.index])a&&a.onUpload(function(){this.array=null});const m=new THREE.Mesh(g,mBld);m.position.set(c.cx,0,c.cz);m.scale.setScalar(.1);m.layers.enable(1);m.updateMatrixWorld();m.matrixAutoUpdate=false;scene.add(m);W.chunks.push(m);c.p=c.s=c.v=c.i=null;await breathe(.9)}
 chunks.clear();

 // ---------- 물·땅·공원 ----------
 const flat=(rings,k,y)=>{const p=[],kk=[],ix=[];for(const r of rings){const v=[],b=p.length/3;for(let j=0;j<r.length;j+=2){v.push(new THREE.Vector2(r[j],r[j+1]));p.push(r[j],y,-r[j+1]);kk.push(k)}for(const t of THREE.ShapeUtils.triangulateShape(v,[]))ix.push(b+t[0],b+t[1],b+t[2])}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('k',new THREE.Float32BufferAttribute(kk,1));g.setIndex(ix);return g};
 const put=(g,m,o)=>{const e=new THREE.Mesh(g,m);e.renderOrder=o;e.frustumCulled=false;scene.add(e);return e};
 mLand.side=mWater.side=mRoad.side=THREE.DoubleSide;
 const holes=(polys,y)=>{const p=[],ix=[];for(const q of polys){const v=[],b=p.length/3,V=r=>{const o=[];for(let j=0;j<r.length;j+=2){o.push(new THREE.Vector2(r[j],r[j+1]));p.push(r[j],y,-r[j+1])}return o};v.push(...q.map(V));for(const t of THREE.ShapeUtils.triangulateShape(v[0],v.slice(1)))ix.push(b+t[0],b+t[1],b+t[2])}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);return g};
 {const g=new THREE.PlaneGeometry(90000,90000,1,1);g.rotateX(-Math.PI/2);g.translate(0,CT.kr?G0:0,-CT.mid);if(CT.kr)g.setAttribute('k',new THREE.Float32BufferAttribute([3,3,3,3],1));put(g,CT.kr?mLand:mWater,-9)}
 if(CT.kr){put(flat(W.park,1,G0),mLand,-7);put(holes(W.water,G0),mWater,-6);if(CT.paved)put(flat(CT.paved(),0,G0),mLand,-5);hillMesh(scene)}
 else{put(flat(other,2,G0),mLand,-8);put(flat(W.land,0,G0),mLand,-7);put(flat(W.park.concat(W.green,W.lawn),1,G0),mLand,-6);
 // 센트럴파크 호수(손으로 그린 근사)
 const lake=(la,lo,w,d,a,s)=>{const[x,u]=loc(la,lo),o=[];for(let i=0;i<40;i++){const t=i/40*6.2832,r=1+.16*Math.sin(t*3+s)+.10*Math.sin(t*5+s*2);const X=Math.cos(t)*w*r,Y=Math.sin(t)*d*r;o.push(x+X*Math.cos(a)-Y*Math.sin(a),u+X*Math.sin(a)+Y*Math.cos(a))}W.lakes.push(o)};
 lake(40.7857,-73.9625,270,235,0,9);lake(40.7760,-73.9726,190,75,.5,1);lake(40.7966,-73.9516,170,62,0,3);lake(40.7661,-73.9738,95,42,.7,5);lake(40.7797,-73.9682,70,28,0,2);lake(40.7743,-73.9674,42,30,0,4);
 put(flat(W.lakes,0,G0),mWater,-5)}

 // ---------- 도로 ----------
 for(const b of W.bridges){const p=[];for(let i=0;i<=30;i++){const q=b.at(i/30*b.L);p.push([q.x,q.u])}const f=v=>v.map(e=>Math.round(e*10)).join();W.segs.push({p,h:b.w*.38,k0:f(p[0]),k1:f(p[30]),br:b})}
 const N=W.nodes;W.segs.forEach((s,k)=>{s.S=[0];for(let i=1;i<s.p.length;i++)s.S.push(s.S[i-1]+Math.hypot(s.p[i][0]-s.p[i-1][0],s.p[i][1]-s.p[i-1][1]));s.L=s.S[s.p.length-1];s.id=k;
  for(const[q,pt]of[[s.k0,s.p[0]],[s.k1,s.p[s.p.length-1]]]){let n=N.get(q);n||N.set(q,n={p:pt,e:[]});n.e.push(k)}});
 // 가장 큰 연결 도로망 표시
 {let best=0;const seen=new Map();let c=0;for(const k of N.keys()){if(seen.has(k))continue;c++;const l=[k];seen.set(k,c);for(let i=0;i<l.length;i++)for(const e of N.get(l[i]).e){const s=W.segs[e];if(s.br)continue;for(const o of[s.k0,s.k1])if(!seen.has(o)){seen.set(o,c);l.push(o)}}if(l.length>best){best=l.length;W.main=new Set(l)}}}
 // 다리 끝점을 가장 가까운 도로 노드에 연결
 for(const b of W.bridges)for(const e of[0,1]){const s=W.segs.find(s=>s.br===b),q=e?s.k1:s.k0,me=N.get(q);let bd=350,bk;for(const[k,n]of N)if(k!==q&&W.main.has(k)){const d=Math.hypot(n.p[0]-me.p[0],n.p[1]-me.p[1]);if(d<bd){bd=d;bk=k}}if(bk){const o=N.get(bk),id=W.segs.length,g={p:[me.p,o.p],h:5,k0:q,k1:bk,S:[0,Math.max(bd,.1)],L:Math.max(bd,.1),id};W.segs.push(g);me.e.push(id);o.e.push(id)}}
 {const p=[],r=[],e=[],ix=[];const y=G0;
  for(const s of W.segs){if(s.br)continue;const P=s.p,n=P.length,H=s.h,X=H+.35;const E=[s.k0,s.k1].map(k=>{const o=N.get(k).e;if(o.length<3)return -1;let m=0;for(const i of o)if(i!==s.id)m=Math.max(m,W.segs[i].h);return m+1.2});
   s.E=E;const b=p.length/3;
   for(let i=0;i<n;i++){const a=P[Math.max(0,i-1)],c=P[Math.min(n-1,i+1)];let dx=c[0]-a[0],du=c[1]-a[1],l=Math.hypot(dx,du)||1;dx/=l;du/=l;
    for(const z of[-1,1]){p.push(P[i][0]+du*X*z,y,-(P[i][1]-dx*X*z));r.push(X*z,s.S[i],s.L,H);e.push(...E,CT.kr?1+(s.one||0):0)}
    if(i<n-1){const k=b+i*2;ix.push(k,k+1,k+2,k+1,k+3,k+2)}}
   const k=s.br?0:1;if(k)for(let x=Math.floor(Math.min(P[0][0],P[n-1][0])/128);x<=Math.floor(Math.max(P[0][0],P[n-1][0])/128);x++)for(let u=Math.floor(Math.min(P[0][1],P[n-1][1])/128);u<=Math.floor(Math.max(P[0][1],P[n-1][1])/128);u++){const K=x*4096+u;let g=W.sgrid.get(K);g||W.sgrid.set(K,g=[]);g.push(s)}}
  for(const n of N.values()){let m=0,br=0;for(const i of n.e){m=Math.max(m,W.segs[i].h);if(W.segs[i].br)br=1}if(br)m=5;const b=p.length/3;p.push(n.p[0],y,-n.p[1]);r.push(0,0,-1,99);e.push(-1,-1,0);for(let i=0;i<10;i++){const t=i/10*6.2832;p.push(n.p[0]+Math.cos(t)*m,y,-n.p[1]+Math.sin(t)*m);r.push(0,0,-1,99);e.push(-1,-1,0);ix.push(b,b+1+i,b+1+(i+1)%10)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('r',new THREE.Float32BufferAttribute(r,4));g.setAttribute('e',new THREE.Float32BufferAttribute(e,3));g.setIndex(ix);put(g,mRoad,-4)}
 for(const s of W.segs)if(s.br){const b=s.br;for(let i=0;i<=30;i++){const K=Math.floor(s.p[i][0]/128)*4096+Math.floor(s.p[i][1]/128);let g=W.sgrid.get(K);g||W.sgrid.set(K,g=[]);g.includes(s)||g.push(s)}}
 prog(.94);await tick();
 W.roadNear=(x,u,m)=>roadNear(x,u,m);CT.kr?signs(scene):0;billboards(scene);boats(scene,low);

 // ---------- 공원 나무(400m 칸 단위) ----------
 {const T=[treeGeo(0),treeGeo(1)],cell=new Map(),lawn=CT.kr?[]:[[40.7719,-73.9747,150,130],[40.7814,-73.9665,150,130],[40.7901,-73.9560,190,120],[40.7690,-73.9770,70,90]].map(a=>[...loc(a[0],a[1]),a[2],a[3]]);
  const src=[];let tot=0;for(const[l,dn]of[[W.park,CT.kr?1/170:1/330],[W.green,1/230]])for(const q of l){let A=0,a=1e9,b=-1e9,c=1e9,d=-1e9;for(let i=0,j=q.length-2;i<q.length;j=i,i+=2){A+=q[j]*q[i+1]-q[i]*q[j+1];a=Math.min(a,q[i]);b=Math.max(b,q[i]);c=Math.min(c,q[i+1]);d=Math.max(d,q[i+1])}A=Math.abs(A/2);if(CT.core&&(a>CT.core[1]||b<CT.core[0]||c>CT.core[3]||d<CT.core[2]))continue;src.push([q,A*dn,a,b,c,d,A]);tot+=A*dn}
  const cap=low?9000:19000,k=Math.min(1,cap/tot);
  for(const[q,n0,a,b,c,d,A]of src){const n=n0*k,tr=Math.min(60000,n*(b-a)*(d-c)/A);for(let t=0;t<tr||(t<1&&rnd()<tr);t++){const x=a+rnd()*(b-a),u=c+rnd()*(d-c);if(!inRing(q,x,u)||hy(x,u)>.5||hitB(x,u)>=0||W.lakes.some(l=>inRing(l,x,u))||(CT.kr&&W.wet(x,u)))continue;if(lawn.some(l=>((x-l[0])/l[2])**2+((u-l[1])/l[3])**2<1)&&rnd()<.96)continue;if(roadNear(x,u,2.2))continue;const K=Math.floor(x/400)*1000+Math.floor(u/400);let g=cell.get(K);g||cell.set(K,g=[]);g.push([x,u,.75+rnd()*.75])}await breathe(.95)}
  for(const[K,l]of cell){const x=Math.floor(K/1000),u=K-x*1000;const c=V3(l.reduce((s,t)=>s+t[0],0)/l.length,8,-l.reduce((s,t)=>s+t[1],0)/l.length);const mk=G=>{const g=G.clone();g.boundingSphere=new THREE.Sphere(c,420);const m=new THREE.InstancedMesh(g,mTree,l.length);l.forEach((t,i)=>setTree(m,i,...t));m.layers.enable(1);scene.add(m);return m};const A=mk(T[0]),B=mk(T[1]);B.visible=false;W.pk.push([c,A,B])}}
 prog(1)}

function hillMesh(scene){const h=W.hill;if(!h)return;const B=60;for(let bj=0;bj<h.ny-1;bj+=B)for(let bi=0;bi<h.nx-1;bi+=B){const id=new Map(),p=[],n=[],ix=[],z=(i,j)=>h.z[Math.min(h.ny-1,Math.max(0,j))*h.nx+Math.min(h.nx-1,Math.max(0,i))];
  const v=(i,j)=>{const k=j*h.nx+i;let q=id.get(k);if(q===undefined){q=p.length/3;id.set(k,q);const H=z(i,j);p.push(h.x0+i*h.g,H>0?G0+H:G0-6,-(h.u0+j*h.g));const N=V3(-(z(i+1,j)-z(i-1,j))/2/h.g,1,(z(i,j+1)-z(i,j-1))/2/h.g).normalize();n.push(N.x,N.y,N.z)}return q};
  for(let j=bj;j<Math.min(h.ny-1,bj+B);j++)for(let i=bi;i<Math.min(h.nx-1,bi+B);i++){if(!(z(i,j)+z(i+1,j)+z(i,j+1)+z(i+1,j+1)))continue;const a=v(i,j),b=v(i+1,j),c=v(i+1,j+1),d=v(i,j+1);ix.push(a,b,c,a,c,d)}
  if(!ix.length)continue;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setIndex(ix);const m=new THREE.Mesh(g,mHill);m.layers.enable(1);scene.add(m)}}

// 배와 물살
function boats(scene,low){const P=new Prop();P.box(5.2,2.2,20,0,1.2,0,'#e9ecec',0,0,.82);P.box(4.4,2.6,12,0,3.4,-1,'#f6f7f7',0,0,.9);P.box(4.5,1,11.6,0,3.7,-1,'#1d2a33',2,0,.96);P.box(2.6,1.6,4,0,5.4,1.5,'#f0b429',0,0,.85);const g=P.geo(),w=new THREE.PlaneGeometry(1,1);w.rotateX(-Math.PI/2);
 for(const[a,b,sc,sp]of CT.boats||[]){const m=new THREE.Mesh(g,mProp),k=new THREE.Mesh(w,mWake);m.scale.setScalar(sc);k.scale.set(17*sc,1,150*sc);k.renderOrder=-3;scene.add(m,k);W.boats.push({m,k,a,b,sc,sp,L:Math.hypot(b[0]-a[0],b[1]-a[1])})}}
const moveBoats=t=>{for(const b of W.boats){let f=(t*b.sp/b.L+hash(b.L))%2;const r=f>1;f=r?2-f:f;const s=r?-1:1,dx=(b.b[0]-b.a[0])/b.L*s,du=(b.b[1]-b.a[1])/b.L*s,x=b.a[0]+(b.b[0]-b.a[0])*f,u=b.a[1]+(b.b[1]-b.a[1])*f,h=Math.atan2(dx,-du);b.m.position.set(x,.2+(CT.kr?G0:0),-u);b.m.rotation.y=h;b.k.position.set(x-dx*74*b.sc,CT.kr?G0:.1,-(u-du*74*b.sc));b.k.rotation.y=h+Math.PI}};

// 한글 간판(한국 도시 상업지)
const signTx={};function signs(scene){if(!CT.sign.length)return;let signTex=signTx[CT.lang];const TL=T_[CT.lang];
 if(!signTex){const C=document.createElement('canvas');C.width=C.height=2048;const g=C.getContext('2d');const T=['치킨','약국','노래방','카페','PC방','수학학원','부동산','내과의원','김밥','헬스 PT','미용실','안경','국밥','편의점','영어학원','치과','삼겹살','은행','피자','꽃집','세탁소','태권도','분식','족발','호프','네일','스터디카페','떡볶이','한의원','문구','베이커리','당구장'].map((v,i)=>TL?TL[i%TL.length]:v),B=[['#d8232a','#fff'],['#fff','#d8232a'],['#0b57a4','#fff'],['#ffd21f','#1b1b1b'],['#138a4c','#fff'],['#fff','#0b57a4'],['#1b1b1b','#ffd21f'],['#f26a1b','#fff'],['#5b2a86','#fff'],['#fff','#138a4c'],['#1b1b1b','#fff']];
  g.textAlign='center';g.textBaseline='middle';for(let i=0;i<32;i++){const[b,f]=B[(i*7+3)%11],x=i%4*512,y=(i>>2)*128;g.fillStyle=b;g.fillRect(x,y,512,128);g.fillStyle=f;g.font="900 92px 'Gothic A1',system-ui,sans-serif";const w=g.measureText(T[i]).width;g.save();g.translate(x+256,y+68);g.scale(Math.min(1.25,440/w),1);g.fillText(T[i],0,0);g.restore();
   const X=i%16*128,Y=1024+(i>>4)*512,s=[...T[i].replace(' ','')],z=Math.min(150,480/s.length);g.fillStyle=b;g.fillRect(X,Y,128,512);g.fillStyle=f;s.forEach((c,k)=>{g.save();g.translate(X+64,Y+256+(k-(s.length-1)/2)*z);g.scale(1.05,Math.min(1.25,z/98));g.fillText(c,0,4);g.restore()})}
  signTex=signTx[CT.lang]=new THREE.CanvasTexture(C);signTex.anisotropy=8}mSign.uniforms.uAt.value=signTex;
 const p=[],uv=[],ix=[];const quad=(x0,u0,x1,u1,y0,y1,k,t)=>{const b=p.length/3;p.push(x0,y0,-u0,x1,y0,-u1,x1,y1,-u1,x0,y1,-u0);let a,c,e,f;if(t){a=(k%16)/16;c=a+1/16;f=1-(1024+(k>>4)*512)/2048;e=f-.25}else{a=(k%4)/4;c=a+.25;f=1-(k>>2)*128/2048;e=f-1/16}uv.push(a,e,c,e,c,f,a,f);ix.push(b,b+1,b+2,b,b+2,b+3)};
 const done=new Set();let n=0;for(const[zx,zu,zr,dn]of CT.sign)for(let x=zx-zr;x<=zx+zr;x+=64)for(let u=zu-zr;u<=zu+zr;u+=64)for(const id of W.grid.get(GK(x,u))||[]){if(done.has(id)||n>9000||W.skip.has(id))continue;done.add(id);const r=W.b[id],m=r.length/2,H=W.bh.get(id)||12;if(Math.hypot(r[0]-zx,r[1]-zu)>zr||H<5)continue;
  for(let i=0;i<m;i++){const j=(i+1)%m,ax=r[i*2],au=r[i*2+1],L=Math.hypot(r[j*2]-ax,r[j*2+1]-au);if(L<6)continue;const dx=(r[j*2]-ax)/L,du=(r[j*2+1]-au)/L,nx=du,nu=-dx,mx=ax+dx*L/2,mu=au+du*L/2;let ok=false;for(const q of[4,8,13]){const X=mx+nx*q,Y=mu+nu*q;if(hitB(X,Y)>=0)break;if(W.roadNear(X,Y,.6)){ok=true;break}}if(!ok)continue;
   const c=Math.max(1,Math.round(L/6.5)),w=L/c,fl=Math.min(H>45?3:7,Math.floor((H-1)/3.35));
   for(let a=0;a<c;a++){const q=hash(id*3.1+i*1.7+a);if(q>dn)continue;const s0=a*w+.35,s1=(a+1)*w-.35;
    quad(ax+dx*s0+nx*.35,au+du*s0+nu*.35,ax+dx*s1+nx*.35,au+du*s1+nu*.35,G0+3.05,G0+4.25,Math.floor(hash(q*91)*32),0);n++;
    for(let f=1;f<fl;f++){const e=hash(q*77+f*3.3);if(e<.58*dn){const y=G0+5.0+(f-1)*3.35,ww=Math.min(w-.7,3.6+e*3),o=s0+(w-.7-ww)*hash(e*9);quad(ax+dx*o+nx*.3,au+du*o+nu*.3,ax+dx*(o+ww)+nx*.3,au+du*(o+ww)+nu*.3,y,y+.95,Math.floor(hash(e*191)*32),0);n++}}}
   if(fl>2&&hash(id+i*5)<dn){const e=hash(id*9+i),y=G0+4.6,h=Math.min(H-5,4.4+e*3),s=.5;quad(ax+dx*s+nx*.2,au+du*s+nu*.2,ax+dx*s+nx*1.5,au+du*s+nu*1.5,y,y+h,Math.floor(e*32),1);quad(ax+dx*(s-.2)+nx*1.5,au+du*(s-.2)+nu*1.5,ax+dx*(s-.2)+nx*.2,au+du*(s-.2)+nu*.2,y,y+h,Math.floor(e*32),1);n++}}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);scene.add(new THREE.Mesh(g,mSign));W.nsign=n}

const _m=new THREE.Matrix4(),_q=new THREE.Quaternion(),_y=V3(0,1,0),_c=new THREE.Color();
function setTree(m,i,x,u,s,y=G0){_q.setFromAxisAngle(_y,hash(x+u)*6.28);const w=s*(.85+.35*hash(x*3.1));m.setMatrixAt(i,_m.compose(V3(x,y,-u),_q,V3(w,s,w)));const h=hash(x*1.7+u);m.setColorAt(i,_c.setRGB(.062+.055*h,.086+.034*hash(u),.030+.014*h))}
function treeGeo(q=1){const P=new Prop();P.rod([0,0,0],[.05,3.0,.03],.20,'#3a322b',0,q?9:5,.14);const lob=[[0,6.9,0,1.55],[1.35,6.0,.5,1.35],[-1.2,6.2,.8,1.30],[.2,5.7,-1.4,1.35],[-.9,5.3,-.9,1.15],[.7,5.0,1.4,1.10],[-1.5,4.9,.0,1.0],[1.5,4.8,-.7,1.0]];
 if(q)for(const l of lob)P.rod([.05,2.7+l[1]*.05,.03],[l[0]*.75,l[1]-.25,l[2]*.75],.085,'#3a322b',0,5,.022);
 const uv=new Array(P.p.length/3*2).fill(0),lf=new Array(P.p.length/3).fill(0),M=new THREE.Matrix4(),E=new THREE.Euler(),m=q?10:1;let i=0;
 for(const l of lob)for(let j=0;j<m;j++,i++){const f=(j+.5)/m,t=j*2.39996+l[0]*3,yy=1-2*f,rr=Math.sqrt(1-yy*yy),k=q?(j%4===0?.35:.78):0,x=l[0]+Math.cos(t)*rr*l[3]*k,y=l[1]+yy*l[3]*.82*k,z=l[2]+Math.sin(t)*rr*l[3]*k,s=q?.72+hash(i)*.38:l[3]*1.35;
  M.makeRotationFromEuler(E.set((hash(i*3.1)-.5)*1.7,hash(i*1.7)*6.28,(hash(i*5.3)-.5)*1.4));const b=P.p.length/3;
  for(const[a,c]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const v=V3(a*s,c*s,0).applyMatrix4(M);v.x+=x;v.y+=y;v.z+=z;P.p.push(v.x,v.y,v.z);const N=V3(v.x-l[0]*.6,(v.y-l[1])*.9+(l[1]-5.6)*.45,v.z-l[2]*.6).normalize();P.n.push(N.x,N.y,N.z);const L=.50+.52*Math.min(1,Math.max(0,(v.y-3.6)/4.4))*(.8+.4*hash(l[0]*7));P.c.push(L,L,L,1);uv.push((a+1)/2,(c+1)/2);lf.push(1)}P.i.push(b,b+1,b+2,b,b+2,b+3)}
 const g=P.geo();g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('lf',new THREE.Float32BufferAttribute(lf,1));return g}

const L=(r,r2,y0,y1,sd,ty,cap=true)=>{const c=chunk(r[0],r[1]);loft(c,r,r2,G0+y0,G0+y1,sd,ty,G0+y1,cap)};
function landmarksNYC(scene){
 {const o=[-1108,2988,-1022,2778,-792,2871,-891,3084],x=-953,u=2930,i=scl(o,x,u,.55);for(let k=0;k<4;k++){const j=(k+1)%4,q=[o[k*2],o[k*2+1],o[j*2],o[j*2+1],i[j*2],i[j*2+1],i[k*2],i[k*2+1]];L(q,q,0,13,60+k,2)}W.lawn.push(scl(o,x,u,.50))} // 피어 40 운동장
 {const q=k=>rect(-247,1302,46*k,46*k,0);L(q(1),q(.05),225,252,9,14)} // 피라미드 지붕

 {const x=10,u=5881,s=60,t=1;L(rect(x,u,129,57),rect(x,u,129,57),0,24,s,t);for(const[w,d,a,b]of[[104,50,24,84],[84,46,84,112],[72,42,112,250],[64,38,250,296],[52,34,296,320]])L(rect(x,u,w,d),rect(x,u,w,d),a,b,s,t);
  L(ngon(x,u,9,8),ngon(x,u,8,8),320,350,s,7);L(ngon(x,u,8,8),ngon(x,u,5,8),350,366,s,7);L(ngon(x,u,5,8),ngon(x,u,1.6,8),366,381,s,7);L(ngon(x,u,1.4,6),ngon(x,u,.5,6),381,443,s,6)}
 {const x=609,u=6616,s=200;for(const[w,d,a,b]of[[59,59,0,56],[52,44,56,92],[44,36,92,126],[33,33,126,236]])L(rect(x,u,w,d),rect(x,u,w,d),a,b,s,2);
  let w=31,y=236;for(const[k,h]of[[.86,12],[.84,11],[.80,10],[.74,9],[.64,8],[.45,8]]){L(rect(x,u,w,w),rect(x,u,w*k,w*k),y,y+h,s,7);y+=h;w*=k*.97}L(ngon(x,u,w*.6,6),ngon(x,u,.3,6),y,319,s,7)}
 {const x=-102,u=1312,r=31,s=90;const a=[],b=[];for(const[p,q]of[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]]){a.push(x+p*r,u+q*r);const c=p&&q?.5:1;b.push(x+p*r*c,u+q*r*c)}
  L(rect(x,u,62,62),rect(x,u,62,62),0,56,s,3);L(a,b,56,417,s,3);L(ngon(x,u,12,12),ngon(x,u,12,12),417,424,s,7);L(ngon(x,u,1.8,6),ngon(x,u,.4,6),424,541,s,7)}
 {const x=300,u=6612,s=40;L(rect(x,u,64,60),rect(x,u,62,57),0,110,s,3);L(rect(x,u,60,54),rect(x,u,50,44),110,250,s,3);L(rect(x,u,46,42),rect(x,u,34,30),250,350,s,3);L(rect(x,u,28,26),rect(x,u,18,16),350,397,s,3);L(ngon(x,u,1.2,6),ngon(x,u,.3,6),397,427,s,7)}
 // 자유의 여신상
 {const[x,u]=loc(40.68925,-74.0445),P=new Prop(),g='#6fa08c',st='#a69a86';const S=[];for(let i=0;i<22;i++){const t=i/22*6.2832,r=i&1?34:50;S.push(x+Math.cos(t)*r,u+Math.sin(t)*r)}L(S,S,0,10,9,1);L(rect(x,u,28,28),rect(x,u,20,20),10,30,9,1);L(rect(x,u,20,20),rect(x,u,17,17),30,46,9,1);
  const y=48,z=-u;P.rod([x,y,z],[x,y+20,z],6.6,g,0,14,4.6);P.rod([x,y+20,z],[x,y+31,z],4.6,g,0,14,3.4);P.ball(2.3,x,y+35.5,z,g,0,1,1.25,1,12);P.rod([x,y+37,z],[x,y+38.4,z],2.6,g,0,12,2.9);
  for(let i=0;i<7;i++){const a=(i/6-.5)*2.6-1.0;P.rod([x+Math.cos(a+1.6)*2.4,y+38,z+Math.sin(a+1.6)*2.4],[x+Math.cos(a+1.6)*5.6,y+40.5,z+Math.sin(a+1.6)*5.6],.25,g,0,4,.05)}
  P.rod([x+3,y+29,z],[x+5.6,y+43,z],1.3,g,0,8,.8);P.rod([x+5.6,y+43,z],[x+5.6,y+45,z],.6,g,0,8,1.4);P.ball(1.2,x+5.6,y+46.4,z,'#ffcf5a',3,1,1.5,1,8);P.box(1,6,4,x-4.2,y+25,z,g,0,.4);scene.add(P.mesh())}
}

function adAtlas(){
 const C=document.createElement('canvas');C.width=C.height=2048;const g=C.getContext('2d');const pal=[['#0b2a6b','#36d1ff'],['#e4002f','#ffd23a'],['#101010','#ff4fa0'],['#00805e','#eaff62'],['#ff7a00','#2b0a3d'],['#5b1fd6','#9dfff0'],['#f6f3ea','#e0301e'],['#04121f','#ffb000']];
 const wide=['HELLO\nNEW YORK','NOVA\nCOLA','심야\n뮤지컬','GREEN\nLEAF','선셋\n피자','ORBIT\nPHONE','BIG CITY\nNEWS','서울에서\n뉴욕까지'],tall=['RIDE','별밤','LUX','쇼타임','GLOW','JAZZ','커피','2027'];
 const F="900 100px 'Gothic A1',system-ui,sans-serif";
 for(let i=0;i<16;i++){const T=i>7,x=T?(i-8)*256:(i%4)*512,y=T?1024:512-Math.floor(i/4)*512,w=T?256:512,h=T?1024:512,[a,b]=pal[(i*3+(T?1:0))%8];g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.translate(x,y);
  const q=g.createLinearGradient(0,0,w,h);q.addColorStop(0,a);q.addColorStop(1,i&1?a:b);g.fillStyle=q;g.fillRect(0,0,w,h);g.globalAlpha=.35;g.fillStyle=b;
  if(i%3===0)for(let k=0;k<9;k++){g.beginPath();g.arc(w*.8,h*.3,30+k*46,0,7);g.lineWidth=10;g.strokeStyle=b;g.stroke()}else if(i%3===1)for(let k=-8;k<12;k++){g.save();g.translate(k*90,0);g.rotate(.5);g.fillRect(0,-300,34,2000);g.restore()}else for(let k=0;k<26;k++){g.beginPath();g.arc(hash(k+i)*w,hash(k*2.3+i)*h,14+hash(k)*50,0,7);g.fill()}
  g.globalAlpha=1;g.fillStyle=(i&1||a==='#f6f3ea')&&a!=='#f6f3ea'?'#fff':a==='#f6f3ea'?'#17130f':'#fff';g.textAlign='center';g.textBaseline='middle';g.font=F;
  if(T){const s=[...tall[i-8]],z=Math.min(230,h*.86/s.length);s.forEach((c,k)=>{g.save();g.translate(w/2,h/2+(k-(s.length-1)/2)*z);g.scale(z/112,z/104);g.fillText(c,0,0);g.restore()})}
  else{const l=wide[i].split('\n');l.forEach((s,k)=>{const m=g.measureText(s).width;g.save();g.translate(w/2,h/2+(k-(l.length-1)/2)*200);g.scale(Math.min(440/m,2),1.9);g.fillText(s,0,0);g.restore()})}g.restore()}
 const tx=new THREE.CanvasTexture(C);tx.anisotropy=4;mAd.uniforms.uAt.value=tx;W.adTex=tx;
}
function billboards(scene){if(!W.adTex)adAtlas();
 const p=[],uv=[],a=[],ix=[];let n=0;const quad=(x0,u0,x1,u1,y0,y1,tl)=>{const L=Math.hypot(x1-x0,u1-u0),b=p.length/3;p.push(x0,y0,-u0,x1,y0,-u1,x1,y1,-u1,x0,y1,-u0);uv.push(0,0,1,0,1,1,0,1);const s=hash(n++*3.3);for(let k=0;k<4;k++)a.push(s,tl?1:0,1,Math.max(L,y1-y0));ix.push(b,b+1,b+2,b,b+2,b+3)};
 const done=new Set();
 for(const[zx,zu,rx,ru]of CT.led)for(let x=zx-rx;x<zx+rx;x+=32)for(let u=zu-ru;u<zu+ru;u+=32)for(const id of W.grid.get(GK(x,u))||[]){if(done.has(id)||W.skip.has(id))continue;done.add(id);const r=W.b[id],m=r.length/2;
  let hh=0;for(let i=0;i<m;i++){const j=(i+1)%m,ax=r[i*2],au=r[i*2+1],bx=r[j*2],bu=r[j*2+1],L=Math.hypot(bx-ax,bu-au);if(L<7)continue;const dx=(bx-ax)/L,du=(bu-au)/L,nx=du,nu=-dx,mx=(ax+bx)/2,mu=(au+bu)/2;
   if(CT.kr&&hash(id*1.3+i)>.36)continue;if(Math.abs(mx-zx)>rx||Math.abs(mu-zu)>ru)continue;let ok=false;for(const q of[9,16,24]){const X=mx+nx*q,Y=mu+nu*q;if(hitB(X,Y)>=0)break;const g=W.sgrid.get(Math.floor(X/128)*4096+Math.floor(Y/128));if(g)for(const s of g)if(s.h>6.5&&!s.br)for(let k=1;k<s.p.length;k++){const A=s.p[k-1],B=s.p[k];if(!CT.kr&&Math.abs(B[1]-A[1])<Math.abs(B[0]-A[0])*1.5)continue;const l=s.S[k]-s.S[k-1],t=((X-A[0])*(B[0]-A[0])+(Y-A[1])*(B[1]-A[1]))/l/l;if(t>-.1&&t<1.1&&Math.hypot(X-A[0]-(B[0]-A[0])*t,Y-A[1]-(B[1]-A[1])*t)<9)ok=true}}
   if(!ok)continue;const H=(W.bh.get(id)||30);let k=0,e=1;const cols=Math.max(1,Math.round(L/17)),w=L/cols;
   for(let c=0;c<cols;c++){let y=CT.kr?G0+Math.max(9,H*.45):G0+5.2;const top=CT.kr?Math.min(H-1,y+13):Math.min(H-1,24+hash(id+c)*44);if(CT.kr&&c)break;while(y<top-4){const q=hash(id*7+c*3+y),t=q>.68&&top-y>16,ph=t?Math.min(26,top-y):Math.min(w*(.5+.35*q),top-y);const s0=c*w+.5,s1=(c+1)*w-.5,o=.6+q*1.1;
     quad(ax+dx*s0+nx*o,au+du*s0+nu*o,ax+dx*s1+nx*o,au+du*s1+nu*o,y,y+ph-.6,t);y+=ph+.3}}}}
 const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.Float32BufferAttribute(p,3));G.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));G.setAttribute('a',new THREE.Float32BufferAttribute(a,4));G.setIndex(ix);mAd.side=THREE.DoubleSide;const m=new THREE.Mesh(G,mAd);scene.add(m);W.ads=n;
 // 붉은 계단(TKTS)
 if(!CT.kr){const[sx,su]=loc(40.75905,-73.98475),P=new Prop();for(let i=0;i<14;i++){const h=.34*(i+1);P.box(13,h,.86,sx,G0+h/2,-su-i*.85,i&1?'#c01026':'#d3122a',0)};scene.add(P.mesh())}}
