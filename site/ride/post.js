// 화면 후처리: HDR 버퍼에 그린 뒤 접촉 그림자(SSAO), 빛 번짐, 빛줄기, 속도 흐림, 색 보정을 입힌다
function makePost(R,low){
 const gl=R.getContext();if(!R.capabilities.isWebGL2||!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float')))return null;
 const HF=THREE.HalfFloatType,mk=(w,h,o={})=>new THREE.WebGLRenderTarget(w,h,Object.assign({type:HF,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false},o));
 const q=new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)));q.frustumCulled=false;
 const S=new THREE.Scene(),C=new THREE.Camera();S.add(q);
 const VS_='varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',P_='precision highp float;precision highp sampler2D;varying vec2 v;';
 const M=(f,u)=>new THREE.ShaderMaterial({uniforms:u,vertexShader:VS_,fragmentShader:P_+f,depthTest:false,depthWrite:false});
 const T=()=>({value:null}),v2=()=>({value:new THREE.Vector2()});
 const ao=M(`uniform sampler2D tD;uniform vec2 px,nf,pj;uniform float fr;
float z(vec2 u){float d=texture2D(tD,u).r;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
vec3 ps(vec2 u,float d){return vec3((u*2.-1.)*pj*d,-d);}
vec2 sp(vec2 u){return (floor(u/px-.25)+.5)*px;}
void main(){vec2 v0=sp(v);float d0=z(v0);if(d0>140.){gl_FragColor=vec4(1.,d0,0.,1.);return;}vec3 p=ps(v0,d0);
 vec2 e=px;float l=z(v0-vec2(e.x,0.)),r=z(v0+vec2(e.x,0.)),b=z(v0-vec2(0.,e.y)),t=z(v0+vec2(0.,e.y));
 vec3 dx=abs(l-d0)<abs(r-d0)?p-ps(v0-vec2(e.x,0.),l):ps(v0+vec2(e.x,0.),r)-p,dy=abs(b-d0)<abs(t-d0)?p-ps(v0-vec2(0.,e.y),b):ps(v0+vec2(0.,e.y),t)-p;vec3 n=normalize(cross(dx,dy));
 float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,R0=min(.75+d0*.035,3.2),s=0.;
 for(int i=0;i<${low?9:14};i++){float k=(float(i)+.5)/${low?9:14}.,a=an+float(i)*2.39996;vec2 o=vec2(cos(a),sin(a))*R0*k/(d0*pj)*.5;vec2 u=sp(v0+o);vec3 w=ps(u,z(u))-p;float D=dot(w,w);s+=max(dot(n,w)-.02*d0*.12-.012,0.)/(D+.02)*smoothstep(R0*R0,R0*R0*.2,D)*(.35+.65*k);}
 float A=clamp(1.-s*${low?'.50':'.33'},0.,1.);gl_FragColor=vec4(mix(A,1.,smoothstep(70.,140.,d0)),d0,0.,1.);}`,{tD:T(),px:v2(),nf:v2(),pj:v2(),fr:{value:0}});
 const pre=M(`uniform sampler2D t;uniform vec2 px;uniform float th;vec3 g(vec2 o){vec3 c=clamp(texture2D(t,v+o*px).rgb,0.,24.);if(!(c.r+c.g+c.b<1e3))c=vec3(0.);return c/(1.+max(c.r,max(c.g,c.b))*.35);}
void main(){vec3 c=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.25;c/=max(1.-max(c.r,max(c.g,c.b))*.35,.05);float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(th,th*2.6,l),1.);}`,{t:T(),px:v2(),th:{value:1}});
 const dn=M(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*px*1.0;c+=texture2D(t,v+o).rgb*3.;}gl_FragColor=vec4(c/16.,1.);}`,{t:T(),px:v2()});
 const up=M(`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=(texture2D(t,v+px*vec2(1,0)).rgb+texture2D(t,v-px*vec2(1,0)).rgb+texture2D(t,v+px*vec2(0,1)).rgb+texture2D(t,v-px*vec2(0,1)).rgb)*2.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb;gl_FragColor=vec4(texture2D(b,v).rgb+c/16.*k,1.);}`,{t:T(),b:T(),px:v2(),k:{value:.9}});
 const out=M(`uniform sampler2D t,b,a,b1;uniform vec2 px,apx,sn;uniform float ka,kb,ks,mb,ride,tm,nt,asp;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){vec2 c0=v-vec2(.5,.52);float r2=dot(c0*vec2(min(asp,1.),1.),c0*vec2(min(asp,1.),1.));vec3 c;float j=h1(gl_FragCoord.xy+tm*37.);
 float m=mb*smoothstep(.035,.26,r2);if(m>.0005){c=vec3(0.);for(int i=0;i<8;i++)c+=min(texture2D(t,v-c0*m*(float(i)+j-3.5)/8.).rgb,vec3(20.));c/=8.;}else c=texture2D(t,v).rgb;
 if(ka>0.){vec4 s0=texture2D(a,v);float w=0.,s=0.;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 q=texture2D(a,v+(vec2(x,y)-.5)*apx).rg;float k=exp(-abs(q.y-s0.g)/(s0.g*.03+.05));s+=q.x*k;w+=k;}float A=s/max(w,1e-3);A=mix(1.,A,ka);float L=max(c.r,max(c.g,c.b));A=mix(A,1.,smoothstep(1.2,3.,L));c*=mix(vec3(A),vec3(1.),0.)*mix(vec3(1.),vec3(1.03,1.,.97),1.-A);}
 vec3 bl=texture2D(b,v).rgb;c+=bl*kb;
 if(ks>0.){vec2 D=(sn-v)/14.;vec2 u=v+D*j;vec3 s=vec3(0.);float w=1.;for(int i=0;i<13;i++){s+=texture2D(b1,clamp(u,.002,.998)).rgb*w;w*=.90;u+=D;}c+=s/13.*ks*smoothstep(1.3,.0,length((sn-v)*vec2(asp,1.)));}
 if(!(c.r+c.g+c.b<1e4))c=vec3(.5);c=max(c,0.);c*=mix(vec3(1.),vec3(1.10),ride);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),mix(.42,.34,ride));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,mix(.84,.92,ride));
 c*=mix(mix(vec3(.96,1.,1.07),vec3(.93,1.005,1.075),ride),mix(vec3(1.012,1.,.975),vec3(1.035,1.,.93),ride),smoothstep(.08,.75,l));c+=.004*(1.-ride);
 c*=1.-ride*.30*smoothstep(.12,.62,r2);c+=(j-.5)*mix(.022,.030,ride);gl_FragColor=vec4(c,1.);}`,{t:T(),b:T(),a:T(),b1:T(),px:v2(),apx:v2(),sn:v2(),ka:{value:1},kb:{value:.1},ks:{value:0},mb:{value:0},ride:{value:0},tm:{value:0},nt:{value:0},asp:{value:1}});
 let hdr,aoT,D=[],Up=[],W=0,H=0;const N=low?5:6;
 const pass=(m,t)=>{q.material=m;R.setRenderTarget(t);R.render(S,C)};
 const P={on:true,ao:true,size(w,h){w=Math.max(2,w|0);h=Math.max(2,h|0);if(w===W&&h===H)return;W=w;H=h;for(const t of[hdr,aoT,...D,...Up])if(t){t.depthTexture?.dispose();t.dispose()}
   const dt=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);hdr=mk(w,h,{depthBuffer:true,depthTexture:dt,samples:low?2:4});aoT=mk(w>>1,h>>1,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});D=[];Up=[];let a=w,b=h;for(let i=0;i<N;i++){a=Math.max(2,a>>1);b=Math.max(2,b>>1);D.push(mk(a,b));Up.push(mk(a,b))}},
  begin(){R.setRenderTarget(hdr);R.clear()},
  end(cam,o){const px=(u,t)=>u.value.set(1/t.width,1/t.height);
   const A=P.ao&&o.ride;if(A){const u=ao.uniforms;u.tD.value=hdr.depthTexture;px(u.px,hdr);u.nf.value.set(cam.near,cam.far);const t=Math.tan(cam.fov*Math.PI/360);u.pj.value.set(t*cam.aspect,t);pass(ao,aoT)}
   pre.uniforms.t.value=hdr.texture;px(pre.uniforms.px,hdr);pre.uniforms.th.value=o.th;pass(pre,D[0]);
   for(let i=1;i<N;i++){dn.uniforms.t.value=D[i-1].texture;px(dn.uniforms.px,D[i-1]);pass(dn,D[i])}
   let s=D[N-1];for(let i=N-2;i>=0;i--){up.uniforms.t.value=s.texture;px(up.uniforms.px,s);up.uniforms.b.value=D[i].texture;pass(up,Up[i]);s=Up[i]}
   const u=out.uniforms;u.t.value=hdr.texture;u.b.value=s.texture;u.b1.value=D[2].texture;u.a.value=aoT.texture;px(u.apx,aoT);px(u.px,hdr);u.ka.value=A?1:0;u.kb.value=o.kb;u.ks.value=o.ks;u.sn.value.set(o.sx,o.sy);u.mb.value=o.mb;u.ride.value=o.ride;u.tm.value=o.t%10;u.asp.value=cam.aspect;pass(out,null)}};
 return P}
