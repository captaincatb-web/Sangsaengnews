// 공통 유니폼과 GLSL. 좌표: X = 섬을 가로지르는 방향(동쪽), Z = -u (u는 북쪽 방향), 단위 m
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);
const U={uT:{value:0},uSun:{value:V3(0,1,0)},uSunC:{value:V3(1,1,1)},uTop:{value:V3(.2,.4,.8)},uHor:{value:V3(.7,.8,.9)},uAmb:{value:V3(.4,.5,.6)},
 uNight:{value:0},uFog:{value:1/9000},uNz:{value:null},uS0:{value:null},uS1:{value:null},uM0:{value:new THREE.Matrix4()},uM1:{value:new THREE.Matrix4()},uR:{value:new THREE.Vector4(2048,2048,2048,4096)},uKR:{value:0},uEx:{value:1},uWall:{value:new THREE.Vector4(1,1,1,0)},uRoof:{value:new THREE.Vector4(1,1,1,0)},uWet:{value:0},uSnow:{value:0},uH:{value:null},uHb:{value:new THREE.Vector4(0,0,1,1)},uLf:{value:null},uPost:{value:0},uS2:{value:null},uM2:{value:new THREE.Matrix4().makeScale(0,0,0).setPosition(9,9,9)},uR2:{value:1024},uEu:{value:0},uHl:{value:new THREE.Vector4(0,0,0,1)},uEnv:{value:null},uEk:{value:0}};
{ // 타일링 노이즈 텍스처(4옥타브)
 const n=256,d=new Uint8Array(n*n*4),r=[];let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=0;i<65536*4;i++)r.push(rnd());
 const f=(x,y,p,c)=>{const X=Math.floor(x),Y=Math.floor(y),a=x-X,b=y-Y,u=a*a*(3-2*a),v=b*b*(3-2*b),g=(i,j)=>r[((j%p+p)%p*p+(i%p+p)%p+c*7919)%r.length];
  return (g(X,Y)*(1-u)+g(X+1,Y)*u)*(1-v)+(g(X,Y+1)*(1-u)+g(X+1,Y+1)*u)*v};
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let c=0;c<4;c++){let v=0,a=.5,p=8;for(let o=0;o<4;o++){v+=a*f(x/n*p,y/n*p,p,c*5+o);a*=.5;p*=2}d[(y*n+x)*4+c]=v/.9375*255}
 const t=new THREE.DataTexture(d,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;U.uNz.value=t}
const COM=`
precision highp float;precision highp sampler2D;
uniform float uT,uNight,uFog,uKR,uEx,uWet,uSnow;uniform vec4 uWall,uRoof;uniform vec3 uSun,uSunC,uTop,uHor,uAmb;uniform sampler2D uNz,uS0,uS1;uniform mat4 uM0,uM1;uniform vec4 uR,uHb;uniform sampler2D uH,uLf,uS2;uniform mat4 uM2;uniform float uR2,uPost,uEk;uniform samplerCube uEnv;uniform vec4 uHl;uniform float uEu;
varying vec3 vW,vV;
float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 sky(vec3 d){float h=max(d.y,0.);vec3 c=mix(uHor,uTop,1.-exp(-h*4.6));float s=max(dot(d,uSun),0.);
 return c+uSunC*(.10*pow(s,6.)+.12*pow(s,40.))*(1.-uNight);}
float cmp(sampler2D t,vec2 sz,vec3 p){vec2 q=p.xy*sz-.5;ivec2 i=ivec2(floor(q));vec2 f=fract(q);
 vec4 d=vec4(texelFetch(t,i,0).r,texelFetch(t,i+ivec2(1,0),0).r,texelFetch(t,i+ivec2(0,1),0).r,texelFetch(t,i+ivec2(1,1),0).r);
 d=step(vec4(p.z),d);return mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y);}
vec3 env(vec3 R,float l,vec3 f){return uEk>.5?textureLod(uEnv,R,l).rgb:f;}
// 자전거 전조등이 바닥에 비추는 빛
vec3 lamp(){vec2 q=vW.xz-uHl.xy;if(uNight<.01)return vec3(0.);float f=max(dot(q,uHl.zw),0.),s=abs(q.x*uHl.w-q.y*uHl.z);return vec3(1.,.93,.80)*uNight*2.6*smoothstep(.5,3.5,f)*exp(-f*.10)*(1.-smoothstep(.1+f*.10,.55+f*.34,s));}
float shadow(vec3 N){
 vec3 p=(uM0*vec4(vW+N*.22,1.)).xyz*.5+.5;vec2 e=abs(p.xy-.5);float r=1.;
 vec3 q=(uM1*vec4(vW+N*7.,1.)).xyz*.5+.5;
 if(max(e.x,e.y)<.49&&p.z<1.){r=cmp(uS0,uR.xy,p-vec3(0,0,.0004));
  float k=smoothstep(.40,.49,max(e.x,e.y));if(k>0.)r=mix(r,cmp(uS1,uR.zw,q-vec3(0,0,.0006)),k);}
 else if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)r=cmp(uS1,uR.zw,q-vec3(0,0,.0006));
 {vec3 w=(uM2*vec4(vW+N*.035,1.)).xyz*.5+.5;vec2 k=abs(w.xy-.5);if(max(k.x,k.y)<.495&&w.z<1.){vec2 z=vec2(uR2);float o=1.1/uR2;w.z-=.0007;float t=(cmp(uS2,z,w+vec3(o,o*.4,0.))+cmp(uS2,z,w+vec3(-o*.4,o,0.))+cmp(uS2,z,w+vec3(-o,-o*.4,0.))+cmp(uS2,z,w+vec3(o*.4,-o,0.)))*.25;r=min(r,mix(t,1.,smoothstep(.42,.49,max(k.x,k.y))));}}
 float c=texture2D(uNz,vW.xz*.00011+vec2(.47,.13)+step(.2,uKR)*vec2(.23,.31)+uT*.00045).r;          // 구름 그림자
 return r*mix(1.,mix(.46,.16,smoothstep(40.,260.,cameraPosition.y)),smoothstep(.565,.615,c));}
// 도시 높이맵으로 구한 하늘 가림(골목·건물 밑동이 어두워진다)
float occ(vec3 p){vec2 q=(p.xz-uHb.xy)*uHb.zw;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;q.y=1.-q.y;
 float a=max(textureLod(uH,q,1.2).r*320.-p.y,0.),b=max(textureLod(uH,q,2.8).r*320.-p.y,0.),e=max(textureLod(uH,q,4.3).r*320.-p.y,0.);
 return .16+.84*(1.-.34*a/(a+9.))*(1.-.46*b/(b+20.))*(1.-.42*e/(e+42.));}
float cloudSh(){return mix(1.,.16,smoothstep(.565,.615,texture2D(uNz,vW.xz*.00011+vec2(.47,.13)+step(.2,uKR)*vec2(.23,.31)+uT*.00045).r));}
vec3 grade(vec3 c){if(uPost>.5)return min(max(c,0.),vec3(60.));c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.42);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,.84);return c*mix(vec3(.96,1.,1.07),vec3(1.012,1.,.975),smoothstep(.1,.8,l))+.004+(h1(gl_FragCoord.xy+fract(uT)*61.)-.5)*.022;}
vec3 fin(vec3 c){float d=length(vV);vec3 v=vV/d;
 float f=1.-exp(-pow(d*uFog,1.55)*exp(-max(cameraPosition.y+vV.y*.6,0.)*.00045));
 f=max(f,smoothstep(12000.,34000.,d));vec3 fc=sky(vec3(v.x,max(v.y,0.)*.4,v.z));fc=mix(fc*vec3(.56,.64,.79),fc,smoothstep(.45,1.,f));c=mix(c,fc,f)*uEx;
 return grade(c);}
vec3 lit(vec3 a,vec3 N,float sh,float ao){return a*(uSunC*max(dot(N,uSun),0.)*sh+uAmb*(.72+.28*N.y)*ao+uSunC*.10*ao*max(0.,.6-N.y));}
`;
const VS=`varying vec3 vW,vV;
#ifdef USE_INSTANCING
#define MM (modelMatrix*instanceMatrix)
#else
#define MM modelMatrix
#endif
`;
const mat=(vs,fs,o={})=>new THREE.ShaderMaterial(Object.assign({uniforms:U,vertexShader:VS+vs,fragmentShader:COM+fs},o));
const END='vW=(MM*vec4(position,1.)).xyz;vV=vW-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);';

const mDepth=mat(`attribute float lf;varying vec3 vL;void main(){vL=vec3(uv,lf);${END}}`,`varying vec3 vL;void main(){if(vL.z>.5&&texture2D(uLf,vL.xy).a<.45)discard;gl_FragColor=vec4(1.);}`,{side:THREE.DoubleSide});
const mHeight=mat(`void main(){${END}}`,`void main(){gl_FragColor=vec4(clamp(vW.y/320.,0.,1.));}`,{side:THREE.DoubleSide});

const mSky=mat(`void main(){vW=position;vV=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999;}`,`
void main(){vec3 d=normalize(vV);vec3 c=sky(d);
 float s=dot(d,uSun);c+=uSunC*(1.-uNight)*smoothstep(.9994,.9998,s)*9.;
 if(d.y>.01){float az=atan(d.x,d.z)/6.28318+uT*.00012,el=d.y*.175;vec2 w=vec2(0.);
  #define CN(k,o,ch) textureLod(uNz,vec2(az*k,el*k*1.25)+o,0.).ch
  float a=CN(3.,vec2(.18,.31),r),b=CN(8.,.2,g),e=CN(21.,.5,b),e2=CN(55.,.1,r);
  float n=a*.50+b*.27+e*.15+e2*.08;
  float m=smoothstep(.555,.640,n)*smoothstep(.10,.27,d.y)*smoothstep(.98,.75,d.y);
  float l=CN(8.,vec2(.2)+vec2(.02,.055),g)*.55+CN(21.,vec2(.5)+vec2(.02,.055),b)*.45;
  vec3 cc=mix(uAmb*1.9+uHor*.25,uSunC*.36+uAmb*.8,clamp(.50+(b*.55+e*.45-l)*3.2,0.,1.));
  c=mix(c,cc,m*.94);
  if(uNight>.5){vec2 g=floor(d.xz/(d.y+.3)*260.);c+=step(.9975,h1(g))*(1.-m)*.5*h1(g+3.);}}
 {float ov=max(uWet,uSnow);vec2 q=d.xz/(max(d.y,.02)+.25);float n=texture2D(uNz,q*.10+uT*.0012).r*.6+texture2D(uNz,q*.33+uT*.002).g*.4;vec3 gc=mix(uHor,uAmb*1.5,.5)*(.55+.75*n);c=mix(c,mix(uHor,gc,smoothstep(.0,.25,d.y)),ov*.97);}
 gl_FragColor=vec4(grade(c*uEx),1.);}`,
 {side:THREE.BackSide,depthWrite:false,depthTest:true});

// 건물: 법선과 창문을 전부 픽셀에서 계산한다
const mBld=mat(`attribute vec4 s,nv,position4;varying vec4 vS;varying float vH,vA;varying vec3 vN;void main(){vS=s;vA=position4.w*.1;vN=nv.xyz;vH=(s.z+s.w*256.)*.1;${END.replace('vec4(position,1.)','vec4(position4.xyz,1.)')}}`,`
varying vec4 vS;varying float vH,vA;varying vec3 vN;
float bx(float f,float a,float b,float w){return clamp((f-a)/w+.5,0.,1.)*clamp((b-f)/w+.5,0.,1.);}
void main(){
 float d=length(vV);vec3 V=-vV/d,N=normalize(vN);bool bk=N.y<.5&&dot(N,V)<0.;if(bk)N=-N;
 float sd=floor(vS.x+.5)/255.,t0=floor(vS.y+.5),ty=t0,ap=0.,s2=fract(sd*17.3),s3=fract(sd*41.7);float y=vW.y-2.;
 vec3 c;if(t0>7.5){if(t0<8.5){ty=2.;ap=1.;}else if(t0<9.5){ty=2.;ap=2.;}else if(t0<10.5)ty=3.;else ty=5.;}
 if(ty<.5)c=s2<.42?vec3(.20,.135,.115):s2<.7?vec3(.245,.205,.18):s2<.88?vec3(.16,.13,.12):vec3(.40,.345,.275);
 else if(ty<1.5)c=mix(vec3(.27,.235,.20),vec3(.62,.60,.56),s2*s2);
 else if(ty<2.5)c=mix(vec3(.21,.205,.20),vec3(.66,.645,.62),s2*s2);
 else if(ty<3.5)c=mix(vec3(.075,.10,.12),vec3(.17,.20,.215),s2);
 else if(ty<4.5)c=vec3(.055,.06,.065)*(1.+s2);
 else if(ty<5.5)c=vec3(.27,.17,.10); else if(ty<6.5)c=vec3(.42,.42,.41); else c=vec3(.62,.64,.66);
 if(uKR>.5&&ty<.5)c=s2<.5?vec3(.33,.16,.105):s2<.8?vec3(.42,.30,.20):vec3(.30,.20,.15);
 if(t0<2.5)c=mix(c,uWall.rgb*(.58+.75*s2)*mix(vec3(1.),vec3(1.08,.98,.90),s3),uWall.a*(vH<60.?1.:.45));
 if(ap>.5){c=mix(vec3(.50,.475,.43),vec3(.64,.63,.61),s2);vec3 pt=s3<.3?vec3(.30,.40,.52):s3<.55?vec3(.55,.42,.30):s3<.8?vec3(.38,.45,.36):vec3(.46,.46,.48);
  if(y<8.7)c*=vec3(.62,.55,.48);if(vH-vW.y<4.5||(ap>1.5&&vH-vW.y<vH*.16))c=mix(c,pt,.75);}
 if(t0>9.5&&t0<10.5)c=vec3(.46,.27,.09);if(t0>16.5)c=t0<17.5?vec3(.56,.44,.29):vec3(.13,.27,.24);else if(t0>15.5)c=vec3(.46,.29,.05);else if(t0>14.5)c=uRoof.a>0.?uRoof.rgb*(.65+.6*s2):vec3(.2,.19,.18);else if(t0>13.5)c=vec3(.23,.36,.33);else if(t0>12.5)c=vec3(.50,.485,.45);else if(t0>10.5)c=t0<11.5?vec3(.085,.092,.098):vec3(.40,.13,.085);
 c*=.68+.24*s3;
 float nz=texture2D(uNz,vec2(dot(vW.xz,vec2(.7)),vW.y)*.031+sd).r;float sh=shadow(N);vec3 col;
 if(N.y>.5){
  vec3 r=s2<.4?vec3(.13,.13,.135):s2<.78?vec3(.29,.29,.29):vec3(.20,.18,.165);
  if(t0<2.5&&vH<60.)r=mix(r,uRoof.rgb*(.6+.7*s3),uRoof.a);if(uKR>.5&&vH<30.&&s3<.46)r=mix(vec3(.10,.27,.17),vec3(.16,.33,.24),s2);else if(uKR>.5&&ap>.5)r=vec3(.33,.34,.33);if(ty>4.5)r=c*1.6;r*=.40+.50*texture2D(uNz,vW.xz*.045+sd).g;r*=mix(.62,1.25,fract(sd*91.7));
  float an=sd*6.28,ds=d*fwidth(vW.x)*0.;vec2 rp=ty<4.5?vW.xz:vec2(0.);if(uKR>.2)rp=mat2(cos(an),sin(an),-sin(an),cos(an))*rp;
  float rf=1.-smoothstep(1500.,5200.,d);
  if(ty<4.5||ap>.5){ // 방수 이음새, 물자국, 설비 상자와 그 그림자
   float st=texture2D(uNz,vec2(rp.x*.02,rp.y*.21)+sd).b;r*=.90+.20*st;
   for(int k=0;k<2;k++){float cz=k==0?6.5:3.1;vec2 q=rp/cz+sd*float(k+3),id=floor(q),f=q-id;float e=h1(id+sd*57.+float(k)*9.);
    if(e<(k==0?.20:.07)){vec2 sz=vec2(.18+.28*h1(id+3.),.16+.26*h1(id+5.)),ce=vec2(.5)+(vec2(h1(id+7.),h1(id+8.))-.5)*.3;
     vec2 b0=abs(f-ce)-sz*.5,b1=abs(f-ce+uSun.xz*(uKR>.2?0.:1.)*.22)-sz*.5;float fw=max(fwidth(q.x),1e-3)*1.2;
     float sb=1.-smoothstep(-fw,fw,max(b1.x,b1.y)),bb=1.-smoothstep(-fw,fw,max(b0.x,b0.y));
     r=mix(r,r*.28,sb*rf);r=mix(r,mix(vec3(.12,.125,.13),vec3(.34,.34,.33),h1(id+11.)),bb*rf);}}
  }
  r=mix(r,vec3(.80,.82,.86),uSnow*.92)*(1.-.35*uWet);col=lit(r,N,sh,occ(vW+vec3(0.,.5,0.)));
 }else{
  float ao=occ(vW+N*7.)*mix(.72,1.,smoothstep(0.,1.6,y));vec3 TT=vec3(N.z,0.,-N.x);vec3 rd=vec3(-dot(V,TT),-V.y,max(dot(V,N),.02));
  float a=vA;
  bool gl=ty>2.5&&ty<4.5;float win=0.,lt=0.,fs=floor(fract(sd*29.3)*3.),tall=step(34.,vH)*step(ap,.5);vec3 em=vec3(0.),gc=vec3(.02,.028,.034);
  if(ty<4.5){
   float fh=gl?3.9:ap>.5?2.85:3.35,bw=gl?1.55:ap>.5?4.1:mix(2.3,3.6,s3);
   vec2 q=vec2(a/bw+sd*9.,(y-5.2)/fh),id=floor(q),f=q-id,fw=max(fwidth(q),1e-4);
   vec2 w=gl?vec2(.90,s2<.5?.70:.90):ap>.5?vec2(.86,.56):vec2(mix(.40,.62,s2),mix(.48,.62,s3));
   float yl=.18;if(tall>.5&&!gl){if(fs<.5){w=vec2(.46,1.);yl=.0;}else if(fs<1.5)w=vec2(1.,.50);}
   bool eu=uEu>.5&&ty<2.5&&ap<.5&&vH>8.&&vH<42.;if(eu){bw=2.55;q=vec2(a/bw+sd*9.,(y-5.2)/fh);id=floor(q);f=q-id;fw=max(fwidth(q),1e-4);w=vec2(.44,.70);yl=.07;}
   float m=max(fw.x,fw.y),av=smoothstep(.35,1.1,m);
   win=mix(bx(f.x,.5-w.x*.5,.5+w.x*.5,fw.x)*bx(f.y,yl,yl+w.y,fw.y),w.x*w.y,av);
   if(yl<.1)win*=1.-.45*bx(f.y,.0,.24,fw.y)*(1.-av);
   if(tall>.5){float per=gl?5.:4.,pa=(q.x+.5)/per,pb=(q.y+.02)/(gl?4.:6.),ga=max(fwidth(pa),1e-4),gb=max(fwidth(pb),1e-4);
    float va=bx(fract(pa),.0,gl?.10:.20,ga),hb=bx(fract(pb),.0,gl?.13:.17,gb);float ln=fs<.5?va:fs<1.5?hb:max(va*.0,hb*.7);win*=1.-ln*(gl?.75:.9);if(gl)c=mix(c,vec3(.30,.31,.32)*(.6+.8*s3),ln);}

   if(eu){float z=1.-av,ex=abs(f.x-.5),su=step(ex,w.x*.5+.075)*step(yl-.03,f.y)*step(f.y,yl+w.y+.075);c*=1.+.20*su*z;c*=1.-.30*z*step(ex,w.x*.5+.10)*smoothstep(yl+w.y+.13,yl+w.y+.08,f.y)*step(yl+w.y+.075,f.y);
    if(s3>.45&&id.y>-.5){float sx=step(w.x*.5+.02,ex)*step(ex,w.x*.5+.20)*step(yl,f.y)*step(f.y,yl+w.y);vec3 sc=s2<.35?vec3(.12,.17,.13):s2<.7?vec3(.30,.33,.34):vec3(.34,.22,.14);c=mix(c,sc*(.75+.35*step(.5,fract(f.y*22.))),sx*z);}
    c*=1.-.35*z*bx(f.y,.0,.028,fw.y);c*=1.+.25*z*bx(f.y,.965,1.,fw.y);
    if(id.y>-.5&&(id.y<.5||abs(id.y-3.)<.5||s2>.8)){float in_=step(f.y,.30),br=max(bx(fract(q.x*11.),.0,.22,fw.x*11.),max(bx(f.y,.26,.30,fw.y),bx(f.y,.02,.045,fw.y)));float k=in_*mix(br,.30,smoothstep(.02,.08,fw.x));c=mix(c,vec3(.022,.024,.026),k);win*=1.-k;c*=1.-.3*z*in_*(1.-k);}}
   if(ap>1.5)win=0.;float r=h1(id+sd*311.);
   if(!gl){ // 창틀, 층 띠, 벽돌 줄눈
    float sill=bx(f.y,.10,.17,fw.y)*(1.-av);c*=1.+.30*sill*step(.5,ty);
    float mid=bx(f.y,.18+w.y*.5-.012,.18+w.y*.5+.012,fw.y);win*=1.-mid*(1.-av)*.8;
    c*=mix(1.,.90+.2*step(.5,fract(y/fh/ (4.+floor(s2*4.)))),ty>.5?.5:.2);
    if(ty<.5&&d<45.){vec2 b=vec2(a*4.4,y*13.);b.x+=.5*mod(floor(b.y),2.);vec2 bf=fract(b);c*=mix(1.,.76+.3*h1(floor(b)),(1.-smoothstep(20.,45.,d))*.9);c=mix(c,vec3(.4,.37,.33),(1.-step(.1,bf.y)*step(.05,bf.x))*.4*(1.-smoothstep(12.,34.,d)));}
   }
   gc=mix(gc,vec3(.34,.32,.28),mix(step(.62,r)*.55,.2,av)*(gl?.12:1.)*uAmb.b);
   lt=mix(step(.70-.14*s2,r)*(.45+.7*h1(id+7.)),.24,av);
   if(gl)lt*=.75;
   float nr=(1.-smoothstep(70.,190.,d))*(1.-av);
   if(nr>.01&&ap<1.5&&!(y<4.6&&vH>5.&&ap<.5)){ // 유리 안쪽의 방: 시선을 방 상자와 교차
    float RW=gl?bw*3.:bw,gx=gl?fract(q.x/3.)*RW:f.x*bw;vec2 rid=gl?vec2(floor(q.x/3.),id.y):id;float rh=h1(rid+sd*97.),D=3.2+rh*3.;vec3 o=vec3(gx,f.y*fh,0.);
    vec3 tt=vec3((rd.x>0.?RW-o.x:-o.x)/(abs(rd.x)<1e-3?1e-3:rd.x),(rd.y>0.?fh-o.y:-o.y)/(abs(rd.y)<1e-3?1e-3:rd.y),D/rd.z);tt=abs(tt);float tm=min(tt.x,min(tt.y,tt.z));vec3 hp=o+rd*tm;
    vec3 ic=tt.y<=tm?(rd.y>0.?vec3(.62,.60,.56):vec3(.20,.14,.09)):mix(vec3(.46,.42,.36),vec3(.36,.40,.42),rh);
    if(tt.z<=tm)ic*=.55+.6*step(.5,h1(floor(hp.xy*1.6)+rid));if(tt.y<=tm&&rd.y>0.)ic+=step(.5,fract(hp.x*.6))*step(.7,fract(hp.z*.7))*.5;
    ic*=.20+.80*exp(-hp.z*.55);
    float bl=.18+w.y*(1.-.75*step(.45,rh)*fract(rh*7.));vec3 cur=mix(vec3(.50,.47,.41),vec3(.40,.43,.45),fract(rh*13.))*(.8+.2*sin(f.x*bw*28.));
    vec3 inn=ic*.34;if(f.y>bl)inn=cur*.62;
    gc=mix(gc,inn,nr*(gl?.45:.9));lt*=mix(1.,.45+1.3*dot(ic,vec3(.5)),nr);
    float rec=smoothstep(.0,.055,.18+w.y-f.y)*smoothstep(0.,.05,min(f.x-.5+w.x*.5,.5+w.x*.5-f.x));if(!gl)gc*=mix(1.,.35+.65*rec,nr);
   }
   // 1층 상점
   if(y<4.6&&vH>5.&&ap<.5){float g=(a+sd*50.)/7.,gi=floor(g),gf=fract(g),gw=max(fwidth(g),1e-4),hh=h1(vec2(gi,sd*97.));
    win=bx(gf,.07,.93,gw)*bx(y,.5,3.1,max(fwidth(y),1e-3))*(vH<14.&&hh<.35?.35:1.);
    win*=1.-bx(fract(gf*3.),.0,.03,gw*3.)*.8;
    vec3 aw=hh<.2?vec3(.45,.05,.05):hh<.36?vec3(.04,.18,.12):hh<.5?vec3(.05,.10,.28):hh<.62?vec3(.6,.42,.05):vec3(.06);
    float ab=bx(y,3.15,4.15,max(fwidth(y),1e-3))*bx(gf,.04,.96,gw);
    c=mix(c*.8,aw,ab*step(hh,.8));if(ab>.5)win=0.;
    lt=.45+hh*.5;
    if(d<110.){float D=6.;vec3 o=vec3(gf*7.,y,0.);vec3 tt=abs(vec3((rd.x>0.?7.-o.x:-o.x)/(abs(rd.x)<1e-3?1e-3:rd.x),(rd.y>0.?3.4-o.y:-o.y)/(abs(rd.y)<1e-3?1e-3:rd.y),D/rd.z));float tm=min(tt.x,min(tt.y,tt.z));vec3 hp=o+rd*tm;
     vec3 ic=tt.y<=tm?(rd.y>0.?vec3(.75):vec3(.26,.22,.18)):vec3(.52,.48,.42);
     float kd=fract(hh*23.);ic=mix(ic,ic*mix(vec3(1.1,.85,.6),vec3(.75,.9,1.05),fract(hh*41.)),.8);
     if(tt.y>tm){vec2 wp=vec2(tt.z<=tm?hp.x:hp.z,hp.y);
      if(kd<.38){vec2 sg=wp*vec2(2.6,2.4);float k=h1(floor(sg)+gi);vec2 sf=fract(sg);ic=mix(ic*.35,(.18+.42*vec3(k,fract(k*7.),fract(k*13.)))*1.05,step(.08,sf.x)*step(.16,sf.y)*step(sf.y,.4+.5*k)*step(hp.y,2.2));}
      else if(kd<.72){ic*=hp.y<1.05?.42:1.;ic=mix(ic,vec3(.10,.09,.08),step(.55,fract(wp.x*.42))*step(1.4,hp.y)*step(hp.y,2.3)*.7);}
      else ic*=.55+.35*step(.5,fract(wp.x*.8));}
     else if(rd.y<0.)ic*=.75+.25*step(.5,fract(hp.x*.9))*step(.5,fract(hp.z*.9));
     if(tt.y<=tm&&rd.y>0.)ic+=.7*step(.72,fract(hp.x*.55))*step(.6,fract(hp.z*.5));
     {float tb=1.6+1.6*fract(hh*61.),tz=tb/rd.z;vec3 q3=o+rd*tz;if(kd>.38&&tz<tm&&q3.y<.95&&fract(q3.x*.45+hh)<.55)ic=vec3(.17,.12,.085)*(1.+.4*step(.86,q3.y));}
     gc=mix(ic*(.28+.72*exp(-hp.z*.3))*.42,gc,smoothstep(60.,110.,d));lt*=.55+1.1*dot(ic,vec3(.4));}em+=aw*ab*uNight*1.4;
    if(d>=110.)gc=mix(gc,vec3(.20,.16,.12)*(.4+hh),.6);}
   if(!gl&&vH-vW.y<1.3&&vH>9.){win=0.;c*=vH-vW.y<.35?1.25:.78;}
  }
  c*=mix(.72,1.10,texture2D(uNz,vec2(a*.11+sd,vW.y*.006)).b);c*=.80+.40*h1(vec2(floor(sd*255.),floor(vH)));
  c*=.74+.44*nz+.16*(texture2D(uNz,vec2(a,vW.y)*.42).g-.5)*(1.-smoothstep(25.,90.,d))*2.;c*=mix(1.,.82,smoothstep(.5,.75,texture2D(uNz,vec2(a*.06,vW.y*.004)+sd).b));
  col=lit(c,N,sh,ao);
  if(bk)col=lit(c*.8,N,sh,ao);
  else if((ty>6.5||ty<4.5)&&ap<1.5){
   vec3 Nr=normalize(N+vec3(h1(floor(vec2(a*.6,y*.25)))-.5,h1(floor(vec2(a*.6,y*.25))+5.)-.5,0.)*(gl?.022:.05));
   vec3 R=reflect(-V,Nr);float fr=(gl?.26:.08)+.62*pow(1.-max(dot(N,V),0.),4.);if(ty>6.5)fr=.6;
   vec3 rc=sky(vec3(R.x,abs(R.y),R.z))*mix(.78,1.,smoothstep(.0,.3,R.y));if(t0>9.5&&t0<10.5)rc*=vec3(1.5,1.02,.48);float cl=texture2D(uNz,R.xz/(abs(R.y)+.35)*.09).r;rc=mix(rc,uSunC*.5+uAmb*.7,smoothstep(.5,.7,cl)*.45*step(0.,R.y));
   {vec3 cy=(uSunC*.05+uAmb*.45)*mix(vec3(.07,.065,.06),vec3(.26,.245,.23),texture2D(uNz,vec2(a*.05,R.y*1.3+vW.y*.01)).g);cy=mix(cy,uHor*.42+uTop*.35,smoothstep(30.,300.,vW.y)*.62);cy*=.55+.9*h1(floor(vec2(a/(gl?4.6:9.),y/(gl?7.8:14.)))+sd*31.);rc=mix(cy,rc*.86,smoothstep(-.05,.14,R.y+min(y*.0006,.05)));}
   if(uEk>.5){float k=(1.-smoothstep(28.,110.,d))*(gl?.75:.65);if(k>0.)rc=mix(rc,env(R,gl?.6:1.2,rc),k);}
   vec3 g=mix(gc*(uSunC*.4+uAmb)*(.4+.6*ao)*1.5,rc*(.45+.55*ao),fr)+uSunC*sh*pow(max(dot(R,uSun),0.),220.)*3.;
   if(ty>6.5)win=.7;
   em+=mix(vec3(1.,.62,.28),vec3(.8,.88,1.),step(.72,s3))*lt*uNight*1.15;
   col=mix(col,g+em*win,win);if(win<.5)col+=em*.0;
  }
 }
 gl_FragColor=vec4(fin(col),1.);}`,{side:THREE.DoubleSide});

// 지면(인도), 공원, 주변 지역
const mLand=mat(`attribute float k;varying float vK;void main(){vK=k;${END}}`,`varying float vK;
void main(){float d=length(vV);vec3 N=vec3(0,1,0);float n=texture2D(uNz,vW.xz*.02).r,n2=texture2D(uNz,vW.xz*.0021).g,n3=texture2D(uNz,vW.xz*.23).b;vec3 c;
 if(vK<.5){c=vec3(.31,.30,.285)*(.70+.5*n);vec2 g=abs(fract(vW.xz/1.55)-.5);float w=1.-smoothstep(25.,60.,d);c*=1.-.22*w*smoothstep(.475,.495,max(g.x,g.y));}
 else if(vK<1.5){c=mix(vec3(.042,.056,.022),vec3(.082,.090,.040),n);c=mix(c,vec3(.25,.23,.12),smoothstep(.55,.8,n2)*.5);c*=.7+.6*n3;
  float w=1.-smoothstep(10.,55.,d);if(w>0.){float e=texture2D(uNz,vW.xz*.11).g,b1=texture2D(uNz,vW.xz*vec2(3.1,1.3)).r,b2=texture2D(uNz,vW.zx*vec2(6.7,2.9)+.37).g,b3=texture2D(uNz,vW.xz*.9).b;c*=mix(1.,(.45+.55*e)*(.55+1.0*b1)*(.55+.9*b2)*1.35,w);c=mix(c,c*vec3(1.35,1.18,.75),w*smoothstep(.45,.7,b3)*.6);
   vec2 q=vW.xz*2.3,i=floor(q);float k=h1(i);c=mix(c,k>.985?vec3(.55,.42,.05):vec3(.55),step(.965,k)*smoothstep(.13,.07,length(fract(q)-.5+(vec2(h1(i+3.),h1(i+7.))-.5)*.6))*(1.-smoothstep(8.,22.,d))*step(.5,e));}}
 else if(vK>2.5){float o=smoothstep(900.,3200.,d);c=mix(vec3(.31,.305,.295),vec3(.255,.25,.24),n2)*(.70+.5*n);vec2 g=abs(fract(vW.xz/vec2(.9,.6))-.5);c*=1.-.16*(1.-smoothstep(16.,45.,d))*smoothstep(.45,.49,max(g.x,g.y));c=mix(c,vec3(.10,.14,.06)*(.6+.8*n),smoothstep(.50,.66,n2)*.75*o);{vec2 u1=floor(vW.xz/24.);float k1=h1(u1);vec3 far=mix(vec3(.06,.065,.06),vec3(.33,.32,.30),k1*k1*.8);far=mix(far,vec3(.07,.10,.05),smoothstep(.48,.62,n2)*.9);far=mix(far,vec3(.13,.14,.125),smoothstep(6000.,15000.,d));c=mix(c,far,smoothstep(1500.,4200.,d)*.9);}}
 else{vec2 q=vW.xz;float t=.32;q=mat2(cos(t),sin(t),-sin(t),cos(t))*q;vec2 b=vec2(mod(q.x,90.),mod(q.y,220.));float r=step(b.x,14.)+step(b.y,16.);
  c=r>.5?vec3(.115,.115,.12)*(.8+.4*n):vec3(.30,.31,.25)*(.6+.7*n);
  if(r>.5){float da=b.x<14.?abs(b.x-7.):abs(b.y-8.);float al=b.x<14.?q.y:q.x;if(da<.09&&fract(al/9.)<.4&&!(b.x<14.&&b.y<16.))c=vec3(.6);}
  c=mix(c,vec3(.10,.15,.05),smoothstep(.57,.66,n2)*(r>.5?.0:1.));
  vec2 u1=floor(vW.xz/26.),u2=floor(vW.xz/vec2(90.,55.));float k1=h1(u1),k2=h1(u2);vec3 far=mix(vec3(.055,.06,.06),vec3(.34,.33,.31),k1*k1*.7+k2*.2);far=mix(far,vec3(.07,.09,.05),smoothstep(.55,.68,n2)*.8);far=mix(far,vec3(.135,.14,.135),smoothstep(5000.,14000.,d));c=mix(c,far,smoothstep(900.,2600.,d));}
 if(vK<.5||vK>2.5){float w=1.-smoothstep(50.,420.,d);c*=mix(1.,.74*(.88+.24*texture2D(uNz,vW.xz*.007).r),w);vec2 q=floor(vW.xz/1.55);c*=1.+(h1(q)-.5)*.13*(1.-smoothstep(20.,70.,d));}
 c=mix(c*(1.-.35*uWet),vec3(.78,.80,.84)*(.85+.2*n),uSnow*.95);c*=1.-.35*(1.-smoothstep(8.,40.,d))*pow(texture2D(uNz,vW.xz*1.9).r,2.);vec3 col=lit(c,N,shadow(N),occ(vW));col+=c*vec3(1.,.62,.3)*uNight*(vK<.5?.22:.05);if(uNight>.6&&vK>1.5){vec2 q=vW.xz/34.,i=floor(q),f=fract(q)-.5;float k=h1(i),p=step(.55,k)*smoothstep(.30,.05,length(f-(k-.77)*.8));float t=smoothstep(3500.,8000.,d);col+=mix(vec3(1.,.60,.25),vec3(.8,.88,1.),step(.93,k))*mix(p*.55,.045*smoothstep(.62,.45,n2),t)*smoothstep(500.,1600.,d)*uNight*(1.-smoothstep(.55,.68,n2)*.8);}
 col+=c*lamp();
 gl_FragColor=vec4(fin(col),1.);}`,{depthTest:false,depthWrite:false});

// 도로: r=(가로 위치, 세로 위치, 길이, 반폭), e=양 끝 교차로 여유(음수면 교차로 아님)
const mRoad=mat(`attribute vec4 r;attribute vec3 e;varying vec4 vR;varying vec3 vE;void main(){vR=r;vE=e;${END}}`,`varying vec4 vR;varying vec3 vE;
float bd(float x,float w,float f){return clamp((w-abs(x))/f+.5,0.,1.);}
void main(){float d=length(vV);vec3 N=vec3(0,1,0);float n=texture2D(uNz,vW.xz*.013).r,n3=texture2D(uNz,vW.xz*.37).b;
 float x=vR.x,s=vR.y,L=vR.z,H=vR.w,fx=max(fwidth(x),.001),fs=max(fwidth(s),.001);
 vec3 c=vec3(.150,.151,.154)*(.72+.45*n)*(.82+.36*n3);
 c*=1.-.25*smoothstep(.6,.72,texture2D(uNz,vec2(x*.09,s*.004)).g);
 {float k=1.-smoothstep(10.,48.,d);float a1=texture2D(uNz,vW.xz*1.7).g,a2=texture2D(uNz,vW.xz*5.3).r;c*=1.+((a1-.5)*.35+(a2-.5)*.55)*k;
  float k2=1.-smoothstep(2.5,9.,d);if(k2>0.){vec2 g=vW.xz*62.,i=floor(g),f=fract(g)-.5;float e=h1(i),e2=h1(i+31.),q=smoothstep(.52,.22,length(f-(vec2(e,e2)-.5)*.42));vec2 g2=mat2(.8,.6,-.6,.8)*vW.xz*117.;float q2=smoothstep(.5,.2,length(fract(g2)-.5)),e3=h1(floor(g2));c*=1.+((q*(.25+e*.55)-.24)*.34+(q2*e3-.2)*.30)*k2;}
  float ln=abs(fract(x/3.25+.5)-.5)*3.25;c*=1.-.13*smoothstep(.55,.15,abs(ln-.78))*(.5+n)*step(abs(x),H);c*=1.-.16*smoothstep(.45,.0,ln)*smoothstep(.45,.7,texture2D(uNz,vec2(x*.3,s*.02)).b);
  float cr=abs(texture2D(uNz,vW.xz*.043+texture2D(uNz,vW.xz*.3).rg*.012).r-.5);c*=1.-.20*k*smoothstep(.0026,.0004,cr)*step(.62,texture2D(uNz,vW.xz*.007).b);
  float pt=step(.70,h1(floor(vec2(s/6.5,x/2.1))+floor(L)));c*=1.-.13*pt*step(.5,texture2D(uNz,vW.xz*.004).g);
  c*=1.-.20*smoothstep(H-.1,H-.55,abs(x))*0.-.28*smoothstep(H-.75,H-.05,abs(x))*step(abs(x),H);}
 if(abs(x)>H){float ks=fract(s/1.05);c=vec3(.37,.365,.35)*mix(.80,1.,smoothstep(50.,420.,d))*(.8+.4*n3)*(1.-.4*step(ks,.02)*step(d,40.));}
 else if(L>0.){
  float a0=vE.x<0.?-1e4:vE.x,a1=vE.y<0.?1e5:L-vE.y;
  float z=min(s-a0,a1-s);           // 정지선까지의 거리
  float wh=0.,fade=1.-smoothstep(120.,900.,d);
  if(z>.6&&z<3.6&&L>24.)wh=max(wh,bd(fract(x/1.2)-.5,.27,fx/1.2)*step(abs(x),H-.5));
  if(z>4.7&&z<5.2&&L>24.)wh=1.;
  if(z>5.2){
   if(vE.z>.5){float two=step(vE.z,1.5);if(H>2.9){float yl=two*max(bd(x-.14,.06,fx),bd(x+.14,.06,fx));if(H<4.2)yl=two*bd(x,.07,fx);c=mix(c,uKR>.5?vec3(.62,.40,.05):vec3(.58),yl*fade*step(3.2,H));
     if(H>5.){float hw=two>.5?H:H*2.,xx=two>.5?abs(x):x+H,nn=max(floor(hw/3.2),1.),ln=hw/nn;wh=max(wh,bd(mod(xx+ln*.5,ln)-ln*.5,.065,fx)*step(.55,fract(s/8.))*step(ln*.5,xx)*step(xx,hw-ln*.5));}
     wh=max(wh,bd(abs(x)-(H-.35),.05,fx)*.8*step(4.,H));}}
   else if(H>8.){float ln=(H-2.6)*2./floor((H-2.6)*2./3.3);float xx=x+H-2.4;
     wh=max(wh,bd(mod(xx+ln*.5,ln)-ln*.5,.07,fx)*step(.62,fract(s/9.))*step(ln*.4,xx)*step(x,H-2.8));
     wh=max(wh,bd(x-(H-2.4),.05,fx));
     float bk=step(x,-H+2.3)*step(-H+.35,x);c=mix(c,vec3(.09,.26,.15)*(.8+.4*n),bk);wh=max(wh,bd(x+H-2.4,.06,fx));}
   else if(H>3.4){wh=max(wh,bd(abs(x)-(H-2.2),.045,fx)*.7);}
  }
  c=mix(c,vec3(.60),wh*fade*(1.-.42*smoothstep(.50,.66,texture2D(uNz,vW.xz*.55).r*.6+texture2D(uNz,vW.xz*2.7).g*.4)));
  vec2 mh=vec2(x-1.2,mod(s,47.)-20.);if(dot(mh,mh)<.16)c*=.45;
 }
 c*=1.-.45*uWet;c=mix(c,vec3(.55,.57,.60),uSnow*.55*smoothstep(.35,.6,n));float sh=shadow(N);vec3 col=lit(c,N,sh,occ(vW));
 vec3 R=reflect(normalize(vV),N);if(uWet>0.){float pu=smoothstep(.42,.62,texture2D(uNz,vW.xz*.05).r);vec3 rr=normalize(R+vec3(n3-.5,0.,n-.5)*.10*(1.-pu));col=mix(col,sky(vec3(rr.x,abs(rr.y),rr.z))*.8+uNight*vec3(.10,.07,.04),uWet*(.10+.55*pow(1.-max(dot(-normalize(vV),N),0.),3.))*(.45+.55*pu));}col=mix(col,sky(normalize(vec3(R.x,abs(R.y)+.05,R.z)))*.6,.22*pow(1.-max(dot(-normalize(vV),N),0.),5.));{vec3 Vr=-normalize(vV);float gz=pow(1.-max(Vr.y,0.),5.),rg=texture2D(uNz,vW.xz*.31).g;if(uEk>.5){vec3 jr=normalize(vec3(R.x+(n3-.5)*.10,abs(R.y)+.03,R.z+(rg-.5)*.10));float pu=smoothstep(.42,.62,texture2D(uNz,vW.xz*.05).r);vec3 e=textureLod(uEnv,jr,mix(3.2,mix(2.4,.4,pu),uWet)).rgb;col=mix(col,e,clamp(gz*(.20+.55*uWet)+uWet*(.10+.28*pu),0.,.85)*(1.-smoothstep(60.,160.,d)));}
  vec3 Hh=normalize(Vr+uSun);col+=uSunC*sh*(pow(max(Hh.y,0.),mix(38.,240.,uWet))*mix(.055,.8,uWet)*(.5+rg)+gz*pow(max(dot(R,uSun),0.),9.)*.22);}
 float pl=exp(-pow((mod(s,32.)-16.)/9.,2.));col+=(c*(.12+1.1*pl)+.004)*vec3(1.,.70,.42)*uNight*.8;col+=vec3(.34,.175,.06)*(.45+.55*pl)*smoothstep(220.,1100.,d)*uNight*uNight;
 col+=(c+.02)*lamp();
 gl_FragColor=vec4(fin(col),1.);}`,{depthTest:false,depthWrite:false});

const mWater=mat(`void main(){${END}}`,`
void main(){float d=length(vV);vec3 V=-vV/d;
 vec2 p=vW.xz;float k=1./(1.+d*.0016);
 vec2 g=(texture2D(uNz,p*.045+uT*vec2(.012,.007)).rg-.5)*.30*k+(texture2D(uNz,p*.0105-uT*vec2(.0021,.0035)).gb-.5)*.24+(texture2D(uNz,p*.0019+uT*.0006).br-.5)*.10;
 vec3 N=normalize(vec3(g.x,1.,g.y));vec3 R=reflect(-V,N);R.y=abs(R.y);
 float fr=.02+.62*pow(1.-max(dot(N,V),0.),4.8);float sh=shadow(vec3(0,1,0));
 float b=texture2D(uNz,p*.00042).r;
 vec3 c=mix(vec3(.005,.014,.018),vec3(.021,.031,.025),smoothstep(.25,.75,b*.45+.55*texture2D(uNz,vec2(p.x*.0011,p.y*.00012)).g))*(uSunC*.62*(.12+.88*sh)+uAmb*.8);c=mix(c*vec3(.62,.82,1.5),c,sh);
 vec3 r=sky(normalize(R+vec3(0,.05,0)));c=mix(c,r*(.55+.45*sh),fr);
 c+=uSunC*sh*pow(max(dot(R,uSun),0.),160.)*1.8*(1.-uNight);
 c+=vec3(.7,.6,.5)*uNight*.012*texture2D(uNz,p*vec2(.02,.004)).r;
 gl_FragColor=vec4(fin(c),1.);}`,{depthTest:false,depthWrite:false});

// 다리, 차량, 사람, 자전거. c.a 코드: 0 기본 1 도색 2 유리 3 전조등 4 후미등 5 나무 6 석재 7 왼다리 8 오른다리 9 금속
const mProp=mat(`attribute vec4 c;varying vec4 vC;varying vec3 vN,vO;uniform float uT;
void main(){vC=c;vO=position;vec3 q=position;
#ifdef USE_INSTANCING
 if(c.a>6.5&&c.a<8.5||c.a>19.5&&c.a<24.5){float id=float(gl_InstanceID),ph=uT*6.6+id*2.1,L=(abs(c.a-7.)<.1||abs(c.a-20.)<.1||abs(c.a-22.)<.1)?1.:-1.;
  if(c.a<8.5){if(q.y<.47)q.z-=(.47-q.y)*.75*max(0.,L*cos(ph+.5));float a=sin(ph)*L*.46,yy=q.y-.90;q.y=.90+yy*cos(a);q.z-=yy*sin(a);float k=fract(id*.381);vC.rgb*=k<.35?vec3(.12,.15,.24):k<.6?vec3(.10):k<.8?vec3(.55,.50,.38):vec3(.34,.40,.52);vC.a=0.;}
  else if(c.a<23.5){float a=-sin(ph)*L*.40,yy=q.y-1.41;q.y=1.41+yy*cos(a);q.z-=yy*sin(a);}
  if(c.a>21.5){vC.rgb*=mix(vec3(.42,.36,.33),vec3(1.12),pow(fract(id*.617),.55));vC.a=0.;}else if(c.a>19.5)vC.a=25.;}
 if(c.a>6.5&&c.a<8.5)vC.a=11.;
#endif
#ifdef USE_INSTANCING_COLOR
 if(abs(vC.a-1.)<.1)vC.rgb=instanceColor*c.r;if(vC.a>24.5){vC.rgb=instanceColor*c.r;vC.a=11.;}
#endif
 vN=normalize(mat3(MM)*normal);vW=(MM*vec4(q,1.)).xyz;vV=vW-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,`varying vec4 vC;varying vec3 vN,vO;
void main(){float d=length(vV);vec3 V=-vV/d,N=normalize(vN);if(dot(N,V)<-.1)N=-N;float a=floor(vC.a+.5);vec3 c=vC.rgb;float sh=shadow(N);
 float fz=0.;
 if(a==11.||a==15.){float nr=1.-smoothstep(8.,40.,d);if(nr>0.){float k=a==11.?1.:.45;vec2 q=vec2(vO.x*1.5+vO.z*2.1,vO.y*1.15+vO.z*.5);float w=texture2D(uNz,q).r,wx=texture2D(uNz,q+vec2(.035,0.)).r-w,wy=texture2D(uNz,q+vec2(0.,.035)).r-w;N=normalize(N+vec3(wx,wy*1.3,-wx)*1.5*k*nr);
   float v=texture2D(uNz,vec2(vO.x+vO.z,vO.y)*23.).g;c*=1.+((w-.5)*.55+(v-.5)*.35)*nr*k;}fz=1.;}
 if(a==12.){float n=texture2D(uNz,vW.xz*.021).r,k=1.-smoothstep(8.,55.,d);c*=.78+.44*n;c*=1.+((texture2D(uNz,vW.xz*1.7).g-.5)*.4+(texture2D(uNz,vW.xz*5.3).r-.5)*.8)*k;c*=1.-.35*uWet;}
 if(a==13.){vec2 q=vec2(vW.x+vW.z,vW.y);float n=texture2D(uNz,q*.05).r,m=texture2D(uNz,q*vec2(.21,.035)).g,e=texture2D(uNz,q*1.3).b;c*=.74+.34*n+.22*(e-.5);c*=1.-.22*smoothstep(.5,.8,m);}
 if(a==14.)c=mix(vec3(.62,.70,.74),c,uNight*.85);
 if(a==5.){c*=.7+.5*texture2D(uNz,vW.xz*.6).r;c*=1.-.45*step(.88,fract((vW.x*.955+vW.z*.298)*5.))*(1.-smoothstep(12.,40.,d));}
 if(a==6.){vec2 q=vec2(vW.x*.4-vW.z,vW.y);vec2 b=vec2(q.x/2.,q.y/1.1);b.x+=.5*mod(floor(b.y),2.);vec2 f=fract(b);float w=1.-smoothstep(60.,260.,d);c*=.75+.4*mix(.5,h1(floor(b)),w)+.15*texture2D(uNz,vW.xy*.02).r;c*=1.-.4*w*(1.-step(.05,f.x)*step(.08,f.y));}
 float oc=occ(vW);vec3 o=lit(c,N,sh,oc);vec3 R=reflect(-V,N);float fr=pow(1.-max(dot(N,V),0.),4.);
 vec3 ev=mix(uAmb*vec3(.32,.31,.30),sky(vec3(R.x,abs(R.y),R.z)),smoothstep(-.02,.38,R.y))*(.4+.6*oc);if(uEk>.5){float k=1.-smoothstep(60.,150.,d);ev=mix(ev,env(R,a==1.?1.1:a==9.?2.:.8,ev),k);o+=c*(textureLod(uEnv,N,5.).rgb-uAmb*.55)*.30*k*oc;}if(a==1.||a==9.)o=mix(o,ev,(a==9.?.38:.13)+.55*fr)+uSunC*sh*(pow(max(dot(R,uSun),0.),260.)*3.+pow(max(dot(R,uSun),0.),24.)*.10);
 if(a==2.)o=mix(vec3(.010,.012,.014),ev,.20+.65*fr)+uSunC*sh*pow(max(dot(R,uSun),0.),200.)*2.;
 if(a==3.)o+=vec3(1.,.92,.75)*(.15+uNight*7.);
 if(a==4.)o+=vec3(.9,.03,.02)*(.12+uNight*4.);
 if(a==10.)o=c*(.25+uNight*1.7);
 if(fz>0.)o+=c*uAmb*fr*.9*oc;if(a==14.)o+=c*uNight*1.1;
 o+=c*vec3(1.,.7,.42)*uNight*.28;
 gl_FragColor=vec4(fin(o),1.);}`,{side:THREE.DoubleSide});

const mTree=mat(`attribute vec4 c;attribute float lf;varying vec4 vC;varying vec3 vN;varying vec2 vU;
void main(){vC=c;vC.a=lf;vU=uv;vN=normalize(mat3(MM)*normal);
#ifdef USE_INSTANCING_COLOR
 if(lf>.5)vC.rgb=instanceColor*c.rgb;
#endif
 vec3 q=position;
#ifdef USE_INSTANCING
 if(lf>.5){float t=uT*1.3+instanceMatrix[3].x*.7;q+=vec3(sin(t+q.y),0.,cos(t*.8+q.x))*.035;}
#endif
 vW=(MM*vec4(q,1.)).xyz;vV=vW-cameraPosition;gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`.replace('void main(){','uniform float uT;void main(){'),`varying vec4 vC;varying vec3 vN;varying vec2 vU;
void main(){float d=length(vV);vec3 V=-vV/d,N=normalize(vN);vec3 c=vC.rgb;float sh,ao=1.;
 if(vC.a>.5){vec4 t=texture2D(uLf,vU);if(t.a<mix(.42,.22,smoothstep(20.,160.,d)))discard;c*=(.35+1.5*t.r)*(.72+.5*c.g*4.);c=mix(c,vec3(.75,.77,.80),uSnow*smoothstep(-.1,.7,N.y)*.75);sh=mix(shadow(vec3(0,1,0)),1.,.10);ao=.45+.55*smoothstep(-.5,.6,N.y);
  vec3 o=lit(c,N,sh,ao);o+=c*vec3(1.25,1.3,.5)*uSunC*.30*sh*pow(max(dot(-V,uSun)*.5+.5,0.),2.)*t.g;o+=c*vec3(1.,.7,.42)*uNight*.3;gl_FragColor=vec4(fin(o),1.);return;}
 c*=.6+.8*texture2D(uNz,vec2(vW.x+vW.z,vW.y*.25)*.9).r;sh=shadow(N);vec3 o=lit(c,N,sh,occ(vW));o+=c*vec3(1.,.7,.42)*uNight*.3;gl_FragColor=vec4(fin(o),1.);}`,{side:THREE.DoubleSide});
{ // 잎 뭉치 텍스처
 const C=document.createElement('canvas');C.width=C.height=256;const g=C.getContext('2d');let q=5;const R=()=>(q=(q*16807)%2147483647)/2147483647;
 for(let i=0;i<620;i++){const a=R()*6.283,r=Math.pow(R(),.62)*112,x=128+Math.cos(a)*r,y=128+Math.sin(a)*r*.92,l=60+R()*150+(128-y)*.25,z=7+R()*8;g.save();g.translate(x,y);g.rotate(R()*6.283);g.fillStyle=`rgb(${l},${90+R()*165},${l})`;g.beginPath();g.ellipse(0,0,z,z*.46,0,0,7);g.fill();g.restore()}
 const t=new THREE.CanvasTexture(C);t.anisotropy=4;U.uLf.value=t}

const mAd=new THREE.ShaderMaterial({uniforms:Object.assign({uAt:{value:null}},U),vertexShader:VS+`attribute vec4 a;varying vec4 vA;varying vec2 vU;void main(){vA=a;vU=uv;${END}}`,fragmentShader:COM+`varying vec4 vA;varying vec2 vU;uniform sampler2D uAt;
void main(){float d=length(vV);float q0=floor(vA.x*997.+.5)/997.,t=uT/5.5+q0*7.,i=floor(t),f=smoothstep(0.,.10,fract(t));
 float id=floor(h1(vec2(i,q0*91.))*8.),ip=floor(h1(vec2(i-1.,q0*91.))*8.);
 bool nw=vU.x<f;float k=nw?id:ip;if(vA.y>.5)k+=8.;
 vec2 u=vU;u.x=fract(u.x*vA.z);u=clamp(u,.004,.996);
 vec2 cell=vA.y>.5?vec2(.125,.5):vec2(.25,.25);vec2 o=vA.y>.5?vec2(mod(k,8.)*.125,0.):vec2(mod(k,4.)*.25,.5+floor(k/4.)*.25);
 vec3 c=texture2D(uAt,o+u*cell).rgb;c=pow(c,vec3(2.2));
 c*=.88+.22*sin(vU.y*9.+uT*2.+vA.x*30.);
 float w=1.-smoothstep(14.,45.,d);vec2 g=fract(vU*vec2(vA.w,vA.w*.8)*7.)-.5;c*=mix(1.,1.35*smoothstep(.55,.2,length(g)),w*.8);
 vec2 b=min(vU,1.-vU);if(min(b.x,b.y)<.012)c=vec3(.03);
 gl_FragColor=vec4(fin(c*(1.15+uNight*1.1)),1.);}`});

// 산
const mHill=mat(`varying vec3 vN;void main(){vN=normal;${END}}`,`varying vec3 vN;
void main(){float d=length(vV);vec3 N=normalize(vN),w=abs(N);w/=w.x+w.y+w.z;
 float a=texture2D(uNz,vW.xz*.045).r,b=texture2D(uNz,vW.xz*.011).g,e=texture2D(uNz,vW.xz*.0026).b,f=texture2D(uNz,vW.xz*.16).b;
 float m=a*.45+b*.35+f*.2;vec3 c=mix(vec3(.030,.048,.020),vec3(.090,.112,.045),smoothstep(.3,.7,m));c=mix(c,vec3(.14,.13,.055),smoothstep(.55,.75,e)*.45);
 c=mix(c,vec3(.36,.34,.31)*(.6+.8*a),smoothstep(330.,620.,vW.y)*smoothstep(.45,.6,b)+smoothstep(.62,.45,N.y)*.5);
 {float w0=1.-smoothstep(10.,60.,d);if(w0>0.){float b1=texture2D(uNz,vW.xz*vec2(3.1,1.3)).r,b2=texture2D(uNz,vW.zx*vec2(6.7,2.9)+.37).g,b3=texture2D(uNz,vW.xz*.9).b,b4=texture2D(uNz,vW.xz*.23).r;c*=mix(1.,(.6+.8*b4)*(.55+b1)*(.55+.9*b2)*1.35,w0);c=mix(c,c*vec3(1.4,1.2,.75),w0*smoothstep(.45,.7,b3)*.7);}}
 vec3 g=vec3(texture2D(uNz,vW.xz*.045+vec2(.012,0.)).r-a,0.,texture2D(uNz,vW.xz*.045+vec2(0.,.012)).r-a);N=normalize(N-g*2.6*(1.-smoothstep(3000.,9000.,d)));
 c=mix(c,vec3(.78,.80,.84),uSnow*smoothstep(.55,.85,N.y)*.8);vec3 o=lit(c*.86,N,cloudSh(),.75+.4*m);o+=c*vec3(1.,.7,.42)*uNight*.05;gl_FragColor=vec4(fin(o),1.);}`);
// 한글 간판
const mSign=new THREE.ShaderMaterial({uniforms:Object.assign({uAt:{value:null}},U),vertexShader:VS+`varying vec2 vU;void main(){vU=uv;${END}}`,fragmentShader:COM+`varying vec2 vU;uniform sampler2D uAt;
void main(){vec3 c=pow(texture2D(uAt,vU).rgb,vec3(2.2));vec3 o=c*(uSunC*.30+uAmb*1.1)*(1.-uNight*.5)+c*uNight*1.5;gl_FragColor=vec4(fin(o),1.);}`});
// 배가 남기는 물살
const mWake=mat(`varying vec2 vU;void main(){vU=uv;${END}}`,`varying vec2 vU;void main(){float x=abs(vU.x-.5)*2.,y=vU.y;float n=texture2D(uNz,vW.xz*.09).r;
 float a=(smoothstep(.28+.72*(1.-y),0.,abs(x-(1.-y)*.75))*.45+smoothstep(.35,0.,x)*.8)*pow(y,1.4)*(.5+n);gl_FragColor=vec4(fin(vec3(.62,.66,.66)*(uSunC*.4+uAmb)),clamp(a,0.,.85));}`,{transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide});

const mRain=mat(`attribute vec4 q;varying float vA;uniform float uT;void main(){float sn=q.w>1.5?1.:0.;float sp=sn>.5?1.6+q.y*.02:15.+q.y*.1;vec3 o=vec3(q.x,mod(q.y-uT*sp,22.),q.z);if(sn>.5){o.x+=sin(uT*.9+q.y*3.)*.7;o.z+=cos(uT*.7+q.x*3.)*.7;}
 vec3 c=cameraPosition;vec3 w=vec3(mod(o.x-c.x,28.)-14.+c.x,o.y-9.+c.y,mod(o.z-c.z,28.)-14.+c.z);w.y+=mod(q.w,1.)>.4?(sn>.5?.05:.62):0.;vA=1.-length(w-c)/15.;vW=w;vV=w-c;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);gl_PointSize=sn>.5?clamp(46./gl_Position.w,1.5,9.):1.;}`.replace('uniform float uT;','uniform float uT;'),`varying float vA;void main(){float a=vA*.42;if(uSnow>.5){vec2 p=gl_PointCoord-.5;a=smoothstep(.5,.2,length(p))*.85;}gl_FragColor=vec4(grade((uHor*.8+uAmb)*.9+uNight*.12),a);}`,{transparent:true,depthWrite:false});
