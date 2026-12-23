// GLSL ES 3.00. Общие куски и все программы сцены
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DShadow; precision highp samplerCube;
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);} float sq(float x){return x*x;}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);} float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
`;
// цвет воздуха: общий для неба, дымки и воды
const AIR = `
uniform vec3 uSun,uSunC,uZen,uHor,uGlow,uAnti; uniform float uHaze,uFogK,uFlood;
vec3 floodL(vec3 w,vec3 n){ vec3 l=normalize(vec3(34.,70.,-46.)-w*vec3(.4,.6,.4)); return vec3(1.,.87,.68)*uFlood*exp(-dot(w.xz,w.xz)/7200.)*(.30+.70*max(dot(n,l),0.)); }
vec3 air(vec3 d){ float e=max(d.y,0.); vec2 a=normalize(d.xz+1e-5),s=normalize(uSun.xz); float az=dot(a,s)*.5+.5;
 vec3 hor=mix(uAnti,uHor,smoothstep(.05,.95,az)); vec3 c=mix(hor,uZen,pow(sat(e*1.55),.52)); float m=max(dot(d,uSun),0.);
 c+=uGlow*(pow(m,6.)*.22+pow(m,48.)*.5)*(1.-.4*e); return c; }
vec3 fogged(vec3 c,vec3 ro,vec3 wp){ vec3 v=wp-ro; float L=length(v); vec3 d=v/L; float h0=max(ro.y,0.),k=uFogK,dy=d.y*k; float t=abs(dy*L)>1e-3?(1.-exp(-dy*L))/dy:L; float od=uHaze*exp(-h0*k)*t; float f=1.-exp(-od); return mix(c,air(normalize(vec3(d.x,max(d.y,.015),d.z))),f); }
`;
const SHADOW = `
uniform sampler2DShadow uShT,uShS; uniform mat4 uMT,uMS;
float shOne(sampler2DShadow s,vec4 p,float b,float r){ vec3 q=p.xyz*.5+.5; if(q.x<.002||q.y<.002||q.x>.998||q.y>.998||q.z>.999)return 1.; q.z-=b; vec2 t=vec2(r)/vec2(textureSize(s,0)); float a=0.;
 a+=texture(s,q);a+=texture(s,q+vec3(t.x,t.y*.4,0));a+=texture(s,q+vec3(-t.x*.4,t.y,0));a+=texture(s,q+vec3(-t.x,-t.y*.4,0));a+=texture(s,q+vec3(t.x*.4,-t.y,0)); return a*.2; }
float shadow(vec3 w,vec3 n){ vec3 p=w+n*.12; return min(shOne(uShT,uMT*vec4(p,1.),.0009,1.3),shOne(uShS,uMS*vec4(p,1.),.0012,1.2)); }
`;
export const FULL_VS = `#version 300 es
precision highp float; out vec2 vT; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vT=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

export const SKY_FS = HEAD + AIR + `
in vec2 vT; out vec4 o; uniform int uFace; uniform sampler2D uN; uniform float uCloud; uniform vec3 uGroundC;
float fb(vec2 p){ return texture(uN,p).r*.55+texture(uN,p*2.13+.31).g*.28+texture(uN,p*5.1+.7).r*.17; }
void main(){ vec2 q=vT*2.-1.; vec3 d=normalize(uFace==0?vec3(1,-q.y,-q.x):uFace==1?vec3(-1,-q.y,q.x):uFace==2?vec3(q.x,1,q.y):uFace==3?vec3(q.x,-1,-q.y):uFace==4?vec3(q.x,-q.y,1):vec3(-q.x,-q.y,-1));
 vec3 c=air(d); float m=max(dot(d,uSun),0.);
 if(d.y>0.){ // два слоя: перистые высоко и слоистые у горизонта
  float t=1./(d.y+.09); vec2 p=d.xz*t; float w=texture(uN,p*.021).g; vec2 st=vec2(p.x*.62+p.y*.78,-p.x*.78+p.y*.62);
  float ci=smoothstep(.50-.1*uCloud,.84,fb(vec2(st.x*.030,st.y*.105)+w*.16)); float cm=smoothstep(.56-.1*uCloud,.80,fb(p*.055+vec2(.37,.11)+w*.08)+.05*uCloud);
  vec3 lit=uSunC*(.10+.55*pow(m,5.)+.10*m)+uZen*.35+uAnti*.35; vec3 dk=uZen*.5+uAnti*.42+uSunC*.03;
  float hz=smoothstep(.0,.16,d.y); c=mix(c,lit*1.05,ci*.55*hz); c=mix(c,mix(lit,dk,smoothstep(.55,.9,fb(p*.055+vec2(.40,.13)+w*.08))),cm*.72*hz*uCloud);
  float bank=smoothstep(.50,.74,fb(d.xz*.62+vec2(.2,d.y*2.1)))*smoothstep(.0,.03,d.y)*smoothstep(.2,.07,d.y); c=mix(c,mix(uAnti,uZen,.45)*.72+uGlow*pow(m,9.)*.5,bank*.55*uCloud);
 } else { c=mix(c,uGroundC,sat(-d.y*7.)); }
 o=vec4(c,1.); }`;
export const SKYDRAW_VS = `#version 300 es
precision highp float; uniform mat4 uIVP; out vec3 vD; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 a=uIVP*vec4(p,1.,1.),b=uIVP*vec4(p,-1.,1.); vD=a.xyz/a.w-b.xyz/b.w; gl_Position=vec4(p,.99999,1.); }`;
export const SKYDRAW_FS = HEAD + `in vec3 vD; out vec4 o; uniform samplerCube uSky; uniform vec3 uSun,uSunC; uniform float uDisk,uStar;
void main(){ vec3 d=normalize(vD); vec3 c=textureLod(uSky,vec3(d.x,max(d.y,.004),d.z),0.).rgb; float m=dot(d,uSun); c+=uSunC*uDisk*smoothstep(.99994,.99997,m)*7.*step(0.,d.y); c+=uSunC*uDisk*(exp((m-1.)*2600.)*.9+exp((m-1.)*240.)*.10);
 if(uStar>0.&&d.y>.02){ vec3 q=d*170.; vec3 g=floor(q),f=fract(q)-.5; float h=h21(g.xy+g.z*17.3); if(h>.985)c+=vec3(.85,.92,1.)*uStar*smoothstep(.30,.04,length(f))*(h-.985)*66.*smoothstep(.02,.25,d.y); } o=vec4(c,1.); }`;

// ---------- карта местности: общая функция, рисуется один раз в две текстуры
export const MAP_FS = HEAD + `
in vec2 vT; out vec4 o; uniform sampler2D uN; uniform float uSpan; uniform float uNear;
float n1(vec2 p){return texture(uN,p).r;} float n2(vec2 p){return texture(uN,p).g;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*sat(dot(q,d)/dot(d,d)));}
float bx(vec2 p,vec2 c,vec2 h){vec2 q=abs(p-c)-h;return length(max(q,0.))+min(max(q.x,q.y),0.);}
void main(){ vec2 w=(vT-.5)*uSpan; float big=n1(w/5200.+.13),mid=n2(w/1300.+.41),sm=n1(w/260.),fi=mix(n2(w/47.),n2(vec2(w.x*.8+w.y*.6,w.y*.8-w.x*.6)/187.),.5+.35*(1.-uNear)); fi=sat((fi-.5)*1.35+.5);
 float coast=560.+150.*(textureLod(uN,vec2(w.y/3800.,.2),3.5).r-.5)+30.*(textureLod(uN,vec2(w.y/900.,.6),4.).g-.5)+9.*(textureLod(uN,vec2(w.y/230.,.3),4.5).r-.5); float s=w.x-coast; // >0 море
 // суша: трава, солончак, дюны, песок
 vec3 g1=vec3(.098,.103,.052),g2=vec3(.205,.182,.105),mud=vec3(.30,.255,.185),sand=vec3(.50,.425,.31);
 vec3 c=mix(g1,g2,smoothstep(.35,.68,mid*.55+sm*.45)); c*=.72+.56*fi; c=mix(c,g1*.55,smoothstep(.60,.72,n1(vec2(w.x*.9-w.y*.44,w.y*.9+w.x*.44)/127.+.7)*.7+.3*mid+.04)*.7);
 float lag=smoothstep(.0,1.,1.)*0.; float inl=big*.62+mid*.38; float dpad=length(w*vec2(.9,1.)-vec2(-60.,10.)); float lv=(inl-.505)*9.-smoothstep(420.,250.,dpad)*4.-smoothstep(-330.,-40.,s)*4.+.5*(sm-.5);
 float el=1.-length((w-vec2(330.,330.))/vec2(205.,160.)*(1.+.20*(sm-.5)+.1*(fi-.5))); lv=max(lv,el*4.); float el2=1.-length((w-vec2(120.,760.))/vec2(330.,190.)*(1.+.3*(sm-.5))); lv=max(lv,el2*3.); float el3=1.-length((w-vec2(-520.,-420.))/vec2(330.,170.)*(1.+.3*(sm-.5))); lv=max(lv,el3*3.);
 float isl=1.-length((w-vec2(395.,390.))/vec2(64.,20.)*(1.+.5*(fi-.5))); lv=min(lv,-isl*3.+.001);
 c=mix(c,mud*(.8+.4*fi),smoothstep(-.62,-.08,lv+.25*(fi-.5))); float water=smoothstep(-.03,.03,lv);
 float dune=smoothstep(-150.,-70.,s+30.*(sm-.5)); c=mix(c,mix(sand*.8,g2*1.05,smoothstep(.42,.6,fi*.6+sm*.4)),dune*(1.-water)); c=mix(c,sand*(.9+.2*fi),smoothstep(-52.,-40.,s+10.*(fi-.5))); c=mix(c,sand*.55,smoothstep(-13.,-2.,s)); 
 float sea=smoothstep(-1.,1.5,s); water=max(water,sea);
 // дорога и площадки
 float px=max(uSpan/2048.*.7,.12); float rd=min(seg(w,vec2(-9000.,-190.),vec2(470.,-190.)),1e5); vec3 asp=vec3(.085,.083,.082);
 float road=smoothstep(5.+px,5.-px,rd); c=mix(c,sand*.72,smoothstep(11.,7.,rd)*(1.-water)); c=mix(c,asp,road); c=mix(c,vec3(.5,.42,.2),smoothstep(.22+px,.22-px,rd)*step(.5,fract(w.x/12.))*uNear); water*=1.-smoothstep(12.,7.,rd);
 float grav=bx(w,vec2(-60.,8.),vec2(180.,112.))-14.; grav=min(grav,bx(w,vec2(-40.,-420.),vec2(80.,70.))-12.); grav+=9.*(fi-.5); float gm=smoothstep(3.,-3.,grav); water*=1.-gm; c=mix(c,vec3(.29,.285,.245)*(.80+.4*fi)*(.86+.28*sm),gm);
 float ln=min(seg(w,vec2(-60.,-190.),vec2(-60.,-90.)),seg(w,vec2(-60.,-190.),vec2(-60.,-350.))); c=mix(c,asp*1.2,smoothstep(5.,4.,ln)*(1.-water)); water*=1.-smoothstep(8.,6.,ln);
 vec2 pc=w-vec2(4.,0.); float con=bx(pc,vec2(0.),vec2(62.,56.)); con=min(con,bx(w,vec2(-40.,-420.),vec2(44.,40.))); float cm=smoothstep(px,-px,con); vec2 sl=abs(fract(w/9.)-.5); float jo=smoothstep(.5-px/9.-.012,.5,max(sl.x,sl.y))*uNear;
 vec3 cc=vec3(.40,.40,.375)*(.82+.3*fi)*(.93+.14*h21(floor(w/9.+.5))); cc*=1.-.45*jo; cc=mix(cc,cc*.36,smoothstep(34.,6.,length(pc*vec2(.8,1.)+7.*(fi-.5)))*.85); c=mix(c,cc,cm);
 float yl=abs(bx(pc,vec2(0.),vec2(54.,48.))); c=mix(c,vec3(.55,.40,.08),smoothstep(.22+px,.22-px,yl)*uNear*.8);
 float tr=bx(w,vec2(4.,0.),vec2(9.,5.4)); c=mix(c,vec3(.02),smoothstep(px,-px,tr));
 o=vec4(sqrt(max(c,0.)),sat(water)); }`;

export const GROUND_VS = `#version 300 es
precision highp float; layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec3 uCam; uniform float uExt; out vec3 vW; void main(){ vW=vec3(aP.x*uExt+uCam.x,0.,aP.y*uExt+uCam.z); gl_Position=uVP*vec4(vW,1.); }`;
export const GROUND_FS = HEAD + AIR + SHADOW + `
in vec3 vW; out vec4 o; uniform vec3 uCam; uniform sampler2D uMapF,uMapN,uMapO,uN,uRefl; uniform samplerCube uSky; uniform float uTime,uReflOn; uniform vec2 uRes; uniform vec4 uFl; uniform vec3 uFlC; uniform float uWind;
void main(){ vec2 w=vW.xz; vec3 V=uCam-vW; float L=length(V); V/=L; vec4 m=texture(uMapO,w/72000.+.5); vec2 fq=w/14000.; float fb_=smoothstep(.5,.45,max(abs(fq.x),abs(fq.y))); if(fb_>0.)m=mix(m,texture(uMapF,fq+.5),fb_); vec2 nq=w/1100.; float nb=smoothstep(.5,.46,max(abs(nq.x),abs(nq.y))); if(nb>0.)m=mix(m,texture(uMapN,nq+.5),nb);
 vec2 fa=abs(w)/36000.; float out_=smoothstep(.85,1.,max(fa.x,fa.y)); if(out_>0.){ float sea=smoothstep(-300.,300.,w.x-600.); m=mix(m,vec4(mix(vec3(.40,.41,.30),vec3(.2),sea),sea),out_); }
 float wat=m.a; vec3 alb=m.rgb*m.rgb; vec3 c=vec3(0.); vec3 Fd=uFl.xyz-vW; float fd2=dot(Fd,Fd); float fl=uFl.w/(fd2+400.);
 float sh=shadow(vW,vec3(0,1,0));
 if(wat<.99){ float d1=texture(uN,w/6.3).g,d2=texture(uN,w/1.7).r,d3=texture(uN,w/31.).r; float k=exp(-L/420.); alb*=mix(1.,(.62+.76*d1)*(.78+.44*d2),k*.9)*(.8+.4*d3);
  vec2 g=(texture(uN,w/9.).ba-.5)*k*.9; vec3 N=normalize(vec3(-g.x,1.,-g.y)); vec3 amb=textureLod(uSky,vec3(0,1,0),7.).rgb*.9+textureLod(uSky,normalize(vec3(uSun.x,.6,uSun.z)),7.).rgb*.35;
  c=alb*(uSunC*max(dot(N,uSun),0.)*sh*1.05+amb+uFlC*fl*max(Fd.y/sqrt(fd2),0.)*1.4+floodL(vW,N)*.8); }
 if(wat>.01){ float lag=smoothstep(560.,470.,w.x); float amp=mix(.42,.10,lag)*(.6+uWind*.05); float t=uTime; vec2 n=(texture(uN,w/43.+vec2(t*.011,t*.006)).ba-.5)+(texture(uN,w/17.-vec2(t*.021,-t*.013)).ba-.5)*.8+(texture(uN,w/5.1+vec2(-t*.05,t*.037)).ba-.5)*.6*exp(-L/500.);
  float ds=exp(-L/2600.); vec3 N=normalize(vec3(n.x*amp*(.35+.65*ds),1.,n.y*amp*(.35+.65*ds))); vec3 R=reflect(-V,N); R.y=abs(R.y); float F=.02+.98*pow(1.-max(dot(N,V),0.),5.); F=mix(F,.55*F+.04,1.-ds);
  vec3 r=textureLod(uSky,R,mix(1.2,3.8,1.-ds)).rgb; if(uReflOn>.5){ vec2 uv=gl_FragCoord.xy/uRes+vec2(n.x*.030,n.y*.075-.0)*amp*7.*min(1.,60./L+.18); vec4 q=texture(uRefl,uv); r=r*(1.-q.a)+q.rgb; }
  vec3 H=normalize(V+uSun); float a=mix(.09,.20,1.-ds); float nh=max(dot(N,H),0.); float D=a*a/(PI*sq(nh*nh*(a*a-1.)+1.)); vec3 sp=uSunC*min(D,60.)*F*.22*sh*step(0.,uSun.y);
  vec3 body=mix(vec3(.030,.052,.056),vec3(.060,.058,.044),lag)*(uSunC*max(uSun.y,0.)*.7+textureLod(uSky,vec3(0,1,0),7.).rgb*1.1);
  float coast=560.; float fo=0.; vec4 mm=texture(uMapF,(w+vec2(-22.+7.*sin(t*.35+w.y*.02),0.))/14000.+.5); vec2 fw=vec2(w.x*.8+w.y*.6,w.y*.8-w.x*.6); float fn=texture(uN,fw/143.+vec2(t*.004,0.)).r*.6+texture(uN,w/61.-vec2(t*.009,0.)).g*.4; fo=(1.-mm.a)*smoothstep(480.,540.,w.x)*smoothstep(.30,.72,fn)*.7;
  vec3 W=body*(1.-F)+r*F+sp; W+=uFlC*fl*.10; W=mix(W,(uSunC*max(uSun.y,.08)+textureLod(uSky,vec3(0,1,0),7.).rgb)*.62,sat(fo)); c=mix(c,W,smoothstep(.35,.65,wat)); }
 o=vec4(fogged(c,uCam,vW),1.); }`;

// ---------- твёрдые тела
export const MESH_VS = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aM; uniform mat4 uVP,uM; uniform float uFlip; out vec3 vW,vN,vL,vLN; flat out float vM;
void main(){ vec4 w=uM*vec4(aP,1.); vW=w.xyz; vN=mat3(uM)*aN; vL=aP; vLN=aN; vM=aM; gl_Position=uVP*w; }`;
export const MESH_FS = HEAD + AIR + SHADOW + `
in vec3 vW,vN,vL,vLN; flat in float vM; out vec4 o; uniform vec3 uCam; uniform samplerCube uSky; uniform sampler2D uN; uniform vec4 uFl; uniform vec3 uFlC; uniform float uHot,uLamp,uClipY,uCheap,uSoot;
vec4 hexa(vec2 p){ const vec2 r=vec2(1.,1.7320508); vec2 h=r*.5,a=mod(p,r)-h,b=mod(p-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; vec2 q=abs(g); float e=.5-max(dot(q,normalize(r)),q.x); return vec4(p-g,e,0.); }
void tiles(vec2 uv,float px,inout vec3 al,inout float me,inout float ro,inout vec3 N,vec3 T,vec3 B){ vec4 h=hexa(uv/.42); float r=h21(floor(h.xy*7.+.5)),k=sat(1.-px*3.4); float e=mix(1.,smoothstep(.015,.055,h.z),k);
 al=vec3(.0115,.0122,.0145)*(.74+.7*r)*mix(1.,e,.85); if(r>.994)al=mix(al,vec3(.05),.5*k); me=0.; ro=mix(.50,.36+.22*r,k); vec2 j=(vec2(h11(r*91.),h11(r*37.))-.5)*.10*k; N=normalize(N+T*j.x+B*j.y); }
void main(){ if(vW.y<uClipY)discard; int m=int(vM+.5); vec3 N=normalize(vN),V=uCam-vW; float L=length(V); V/=L; vec3 al=vec3(.5); float me=0.,ro=.6,ao=1.,sp=1.; vec3 em=vec3(0.); float px=length(fwidth(vL));
 if(m==0){ float ph=atan(vL.x,-vL.z),y=vL.y; vec2 uv=vec2(ph*4.5,y); vec3 T=normalize(cross(vec3(0,1,0),N)+1e-4),B=cross(N,T); vec4 h=hexa(uv/.42); vec2 c=h.xy*.42; float a=abs(c.x)/4.5,Y=c.y;
  float lim=1.60; if(Y>6.2&&Y<13.)lim+=.62*(1.-(Y-6.2)/7.5); else if(Y>=13.&&Y<20.5)lim+=.36-.02*(Y-13.); else if(Y>=20.5)lim+=.16; if(Y>-15.5&&Y<-5.5)lim+=.24*sat((-5.5-Y)/3.); if(Y>25.4)lim=4.;
  if(a<lim){tiles(uv,px,al,me,ro,N,T,B);sp=.42;}
  else { float ring=floor(y/1.83),fy=fract(y/1.83)*1.83,rh=h11(ring+40.); al=vec3(.60,.595,.585)*(.90+.12*rh); me=1.; ro=.27+.10*rh; vec4 t=texture(uN,vec2(ph*.42,y*.045)),t2=texture(uN,vec2(ph*1.7,y*.31));
   float dent=(t.b-.5)*.10+(t2.b-.5)*.05; float dv=(t.a-.5)*.09+(t2.a-.5)*.05; N=normalize(N+T*dent+B*dv); al*=.80+.40*t.r; al*=1.-.16*smoothstep(.5,.8,texture(uN,vec2(ph*3.1,y*.02)).g); 
   float w=max(px,.035); float s=smoothstep(w,0.,min(fy,1.83-fy)); float g=y>13.5?16.:9.; float vs=abs(fract(ph/6.2832*g+rh*(y>13.5?0.:1.))-.5)/g*28.3; s=max(s,.7*smoothstep(w,0.,vs)); al*=1.-.55*s*sat(.10/w+.25); ro+=.2*s;
   float riv=smoothstep(.30,.24,abs(fy-.35))*step(.55,h11(ring*3.+7.))*smoothstep(.12,.06,length(fract(vec2(ph*4.5,y)/.3)-.5)); al*=1.-.35*riv*sat(1.-px*5.);
   al*=mix(1.,.72,smoothstep(-19.,-24.,y)*.8); al=mix(al,al*vec3(.93,.84,.74),.5*smoothstep(.62,.4,t.g)); for(int i=0;i<2;i++){ vec2 q=vec2((abs(ph)-(i==0?2.55:2.75))*4.5,y-(i==0?4.6:-17.)); float r=length(q*vec2(1.,.8)); if(r<.40){al=vec3(.012);ro=.3;me=0.;sp=.5;} } }
  al*=1.-.75*uSoot*smoothstep(10.,-24.,y); }
 else if(m==5){ vec3 T=vec3(1,0,0),B=vec3(0,1,0); if(vLN.z<-.5||abs(vLN.z)<.5){ vec3 Tw=normalize(cross(N,vec3(.3,.9,.2))),Bw=cross(N,Tw); tiles(vL.xy+vL.zz*.7,px,al,me,ro,N,Tw,Bw);sp=.42;} else { al=vec3(.50,.495,.485)*(.82+.36*texture(uN,vL.xy*.09).r); me=1.; ro=.42; vec2 g=abs(fract(vec2(vL.x*.55+vL.y*.18,vL.y*.5))-.5); float s=smoothstep(.5-max(px,.02)*.7,.5,max(g.x,g.y)); al*=1.-.4*s*sat(1.-px*2.); vec3 q=(texture(uN,vL.xy*.05).bar-.5)*.10; N=normalize(N+q);} }
 else if(m==1){ al=vec3(.072,.075,.082); ro=.55; me=.35; }
 else if(m==2){ float t=texture(uN,vW.xy*.031+vW.z*.027).r; al=vec3(.29,.30,.315)*(.7+.6*t); ro=.45; me=.55; }
 else if(m==3){ float t=texture(uN,vW.xz*.05+vW.y*.06).g,u=texture(uN,vec2(vW.x+vW.z,vW.y*.22)*.06).r; al=vec3(.40,.385,.36)*(.62+.5*t+.26*u); ro=.9; }
 else if(m==4){ al=vec3(.23,.20,.18); me=1.; ro=.33; float y=fract(vL.y*5.); al*=.8+.2*smoothstep(.0,.2,y); }
 else if(m==6){ al=vec3(.72,.71,.69)*(.86+.24*texture(uN,vec2(vL.x+vL.z,vL.y*.3)*.07).r); ro=.42; }
 else if(m==7){ al=vec3(.028,.029,.033); ro=.48; me=.2; }
 else if(m==8){ al=vec3(.5); em=vec3(1.,.90,.72)*uLamp; if(vW.y>70.)em=vec3(2.6,.10,.05)*(.3+.7*uLamp)*1.2; }
 else if(m==9){ al=vec3(.42,.075,.035); ro=.5; }
 else if(m==10){ al=vec3(.045,.058,.020)*(.6+.8*texture(uN,vL.xz*.21+vL.y*.3).r); ro=.95; ao=.35+.65*sat(vL.y*.5); N=normalize(N+(texture(uN,vL.xy*.4+vL.z*.3).bar-.5)*1.2); }
 else if(m==11){ float s=fract(vL.x*4.5); al=mix(vec3(.34,.055,.035),vec3(.45),step(.42,s)); ro=.5; me=.3; }
 else if(m==12){ al=vec3(.045); ro=.6; me=.3; em=vec3(1.,.42,.13)*uHot*2.4; }
 else if(m==13){ al=vec3(.12,.105,.095)*(.4+1.2*texture(uN,vL.xy*.12).r); me=.7; ro=.55; }
 if(!gl_FrontFacing&&m!=10)N=-N;
 vec3 R=reflect(-V,N); float nv=max(dot(N,V),.02); vec3 F0=mix(vec3(.04),al,me); vec3 Fr=(F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.))*sp;
 float up=N.y*.5+.5; vec3 amb=textureLod(uSky,N,6.5).rgb; float sh=uCheap>.5?1.:shadow(vW,normalize(vN)); float nl=max(dot(N,uSun),0.);
 vec3 H=normalize(V+uSun); float a=ro*ro,nh=max(dot(N,H),0.),D=a*a/(PI*sq(nh*nh*(a*a-1.)+1.)),k=a*.5+.04,G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)*4.);
 vec3 c=al*(1.-me)*(uSunC*nl*sh/1.+amb*ao)*1.; c+=uSunC*nl*sh*Fr*min(D*G,30.)*.55; vec3 env=textureLod(uSky,R,ro*7.5).rgb; c+=env*Fr*ao*mix(1.,.75+.25*sh,.5);
 vec3 Fd=uFl.xyz-vW; float d2=dot(Fd,Fd); Fd/=sqrt(d2); float fl=uFl.w/(d2+90.); c+=uFlC*fl*(al*(1.-me*.8)*(max(dot(N,Fd),0.)*.85+.1)+Fr*pow(max(dot(R,Fd),0.),mix(60.,6.,ro))*.9*step(.0,dot(N,Fd)+.2));
 c+=al*floodL(vW,N)*mix(1.,.62,me); c+=em; o=vec4(uCheap>.5?c:fogged(c,uCam,vW),1.); }`;
export const DEPTH_FS = `#version 300 es
precision highp float; void main(){}`;

// ---------- факел: трассировка объёма в системе корабля
export const PLUME_VS = `#version 300 es
precision highp float; uniform mat4 uVP,uM; uniform vec4 uBox; out vec3 vL; void main(){ int i=gl_VertexID; int f=i/6,k=i%6; vec2 q=k==0?vec2(-1,-1):k==1||k==3?vec2(1,-1):k==2||k==5?vec2(-1,1):vec2(1,1); vec3 p; int ax=f/2; float s=(f&1)==0?1.:-1.; if(ax==0)p=vec3(s,q.x*s,q.y);else if(ax==1)p=vec3(q.y,s,q.x*s);else p=vec3(q.x*s,q.y,s);
 p=vec3(p.x*uBox.x,mix(-24.-uBox.y,-23.2,p.y*.5+.5),p.z*uBox.x)+vec3(uBox.z*step(p.y,0.),0.,uBox.w*step(p.y,0.)); vL=p; gl_Position=uVP*uM*vec4(p,1.); }`;
export const PLUME_FS = HEAD + `
in vec3 vL; out vec4 o; uniform vec3 uRo; uniform mat4 uM; uniform vec4 uBox; uniform vec3 uThr; uniform vec2 uG0,uG1,uG2,uBend; uniform float uT,uLen,uGain,uDay; uniform sampler3D uN3; uniform int uSteps; uniform vec2 uJ;
const vec2 E0=vec2(0.,1.5),E1=vec2(-1.299,-.75),E2=vec2(1.299,-.75);
void main(){ vec3 rd=normalize(vL-uRo),ro=uRo; vec2 b0=min(vec2(0.),uBox.zw),b1=max(vec2(0.),uBox.zw); vec3 lo=vec3(-uBox.x+b0.x,-24.-uBox.y,-uBox.x+b0.y),hi=vec3(uBox.x+b1.x,-23.2,uBox.x+b1.y); vec3 iv=1./(rd+1e-6),a=(lo-ro)*iv,b=(hi-ro)*iv,mn=min(a,b),mx=max(a,b); float t0=max(max(mn.x,mn.y),max(mn.z,0.)),t1=min(mx.x,min(mx.y,mx.z)); if(t1<=t0)discard;
 vec3 wd=mat3(uM)*rd,wo=(uM*vec4(ro,1.)).xyz; if(wd.y<0.)t1=min(t1,-wo.y/wd.y); if(t1<=t0)discard; int n=uSteps; float dt=(t1-t0)/float(n),t=t0+dt*fract(h21(gl_FragCoord.xy+uJ)); vec3 em=vec3(0.); float tr=1.;
 for(int i=0;i<n;i++,t+=dt){ vec3 p=ro+rd*t; float s=-24.2-p.y; if(s<0.||s>uLen*1.15)continue; vec2 q=p.xz-uBend*s*s; float core=0.,body=0.,dia=0.;
  float r=.62+.052*s+.0006*s*s,rb=.75+.085*s; float wob=.020*s; vec3 np=vec3(q*.16,s*.055-uT*3.1); vec4 nz=texture(uN3,np); vec4 n2=texture(uN3,vec3(q*.42+.3,s*.13-uT*6.3)); vec2 qq=q+(nz.gb-.5)*wob*2.4+(n2.gb-.5)*wob;
  for(int k=0;k<3;k++){ float th=k==0?uThr.x:k==1?uThr.y:uThr.z; if(th<.05)continue; vec2 g=k==0?uG0:k==1?uG1:uG2,e=k==0?E0:k==1?E1:E2; vec2 d=qq-e*(1.+.0*s)-g*s; float d2=dot(d,d),len=uLen*(.45+.62*th),f=s/len; float fall=sat(1.-f); core+=exp(-d2/(r*r)*1.5)*th*fall*fall; body+=exp(-d2/(rb*rb)*1.05)*th*sat(1.12-f)*smoothstep(0.,6.,s);
   float dm=.5+.5*cos(s*1.75-.6); dia+=exp(-d2/.22)*pow(dm,5.)*exp(-s*.13)*th; }
  float er=nz.r*.62+n2.r*.38; float ed=smoothstep(.02,.34,body-(er)*(.10+.013*s)*1.15); float den=ed*body; float T=sat(core*1.15+den*.42-er*.20);
  vec3 hot=mix(vec3(1.,.22,.035),mix(vec3(1.,.50,.13),vec3(1.,.86,.62),smoothstep(.35,.95,T)),smoothstep(.05,.42,T)); float I=core*1.9+den*(.35+.9*T); em+=tr*hot*I*dt*(1.+.35*(er-.4)); em+=tr*(vec3(.75,.80,1.)*dia*2.1+vec3(.42,.50,1.)*core*exp(-s*.35)*1.2)*dt; tr*=exp(-(den*.055+core*.03)*dt*uDay); }
 em*=uGain; o=vec4(em,1.-tr); }`;

// ---------- частицы: дым, пар, огонь взрыва
export const PART_VS = `#version 300 es
precision highp float; layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC; uniform mat4 uVP; uniform vec3 uR,uU; out vec2 vQ; out vec4 vB,vC; out vec3 vW; out float vS;
void main(){ int k=gl_VertexID; vec2 q=vec2(k==1||k==2||k==4?1.:-1.,k==2||k==4||k==5?1.:-1.); if(k==3)q=vec2(-1,-1); float c=cos(aB.z),s=sin(aB.z); vQ=mat2(c,s,-s,c)*q; vec3 w=aA.xyz+(uR*q.x+uU*q.y)*aA.w; vW=w; vB=aB; vC=aC; vS=aA.w; gl_Position=uVP*vec4(w,1.); }`;
export const PART_FS = HEAD + AIR + `
in vec2 vQ; in vec4 vB,vC; in vec3 vW; in float vS; out vec4 o; uniform vec3 uCam,uR,uU; uniform samplerCube uSky; uniform sampler2D uN; uniform vec4 uFl; uniform vec3 uFlC;
void main(){ float r2=dot(vQ,vQ); if(r2>1.)discard; float sd=vB.w; vec4 a=texture(uN,vQ*.19+sd),b=texture(uN,vQ*.47+sd*3.1); float f=a.r*.62+b.g*.38; float d=(1.-r2)*1.25-(1.-f)*.95; float al=smoothstep(.0,.55,d)*vB.x; al*=smoothstep(0.,1.,vW.y/(vS*.30+.4)); if(al<.004)discard;
 vec3 n=vec3(vQ*.8+(a.ba-.5)*1.5+(b.ba-.5)*.7,sqrt(max(0.,1.-r2))+.15); vec3 F=normalize(cross(uR,uU)); vec3 N=normalize(uR*n.x+uU*n.y+F*n.z); vec3 V=normalize(vW-uCam); float dif=sat(dot(N,uSun)*.62+.38); float back=pow(sat(dot(V,uSun)),5.)*(1.-al)*1.4;
 vec3 amb=textureLod(uSky,vec3(N.x,abs(N.y)*.7+.25,N.z),7.).rgb; vec3 c=vC.rgb*(uSunC*(dif*.55+back*.5)+amb*(.62+.38*N.y)); vec3 Fd=uFl.xyz-vW; float d2=dot(Fd,Fd); c+=vC.rgb*uFlC*uFl.w/(d2+260.)*(.42+.58*sat(dot(N,normalize(Fd))))*1.25;
 float h=vC.a; if(h>0.){ float T=sat(h*1.35-(1.-f)*.85-r2*.25); vec3 fc=mix(vec3(1.,.13,.015),mix(vec3(1.,.42,.08),vec3(1.,.83,.50),smoothstep(.45,.95,T)),smoothstep(.08,.5,T)); c=mix(c,fc*(1.+13.*T),smoothstep(.0,.25,T)); }
 c=fogged(c,uCam,vW); o=vec4(c*al,al*(1.-vB.y)); }`;
export const GLOW_VS = `#version 300 es
precision highp float; uniform mat4 uVP; uniform vec3 uR,uU; uniform vec4 uG; out vec2 vQ; void main(){ int k=gl_VertexID; vec2 q=vec2(k==1||k==2||k==4?1.:-1.,k==2||k==4||k==5?1.:-1.); if(k==3)q=vec2(-1,-1); vQ=q; gl_Position=uVP*vec4(uG.xyz+(uR*q.x+uU*q.y)*uG.w,1.); }`;
export const GLOW_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform vec3 uC; void main(){ float r=length(vQ); float a=max(0.,1.-r); o=vec4(uC*(a*a*a*.6+a*a*a*a*a*a*a*a),0.); }`;

// ---------- дождь и полосы ветра: штрихи в кубе вокруг камеры
export const RAIN_VS = HEAD + `
uniform mat4 uVP; uniform vec3 uCam,uBox,uOff,uDir; uniform float uWid; out float vA; out vec2 vQ;
void main(){ float i=float(gl_InstanceID); vec3 h=vec3(h11(i+.5),h11(i*1.7+31.3),h11(i*2.3+77.7)); vec3 p=mod(h*uBox+uOff-uCam,uBox)-uBox*.5; int k=gl_VertexID; float s=k==1||k==2||k==4?1.:-1.,t=k==2||k==4||k==5?1.:0.; vec3 w=p+uDir*(t-.5); vec3 sd=normalize(cross(uDir,p)+1e-5); w+=sd*s*uWid*(.5+h.x);
 float d=length(p)/(uBox.x*.5); vA=smoothstep(1.,.55,d)*smoothstep(.03,.16,d)*(.4+.6*h.y); vQ=vec2(s,t); gl_Position=uVP*vec4(w+uCam,1.); }`;
export const RAIN_FS = `#version 300 es
precision highp float; in float vA; in vec2 vQ; out vec4 o; uniform vec4 uC; void main(){ float a=vA*uC.a*(1.-vQ.x*vQ.x)*sin(vQ.y*3.1416); o=vec4(uC.rgb*a,a*.4); }`;
// ---------- свечение и вывод
export const DOWN_FS = HEAD + `in vec2 vT; out vec4 o; uniform sampler2D uS; uniform float uTh; vec3 fin(vec3 c){ return vec3(c.r>=0.?min(c.r,60.):0.,c.g>=0.?min(c.g,60.):0.,c.b>=0.?min(c.b,60.):0.); } // один пиксель без числа (NaN) иначе зачернит весь кадр
vec3 g(vec2 d){ vec3 c=min(fin(texture(uS,vT+d).rgb),vec3(40.)); if(uTh>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uTh,uTh*2.6,l); } return c; }
void main(){ vec2 t=1./vec2(textureSize(uS,0)); vec3 c=g(vec2(0.))*.25; c+=(g(t*vec2(1,1))+g(t*vec2(-1,1))+g(t*vec2(1,-1))+g(t*vec2(-1,-1)))*.125; c+=(g(t*vec2(2,0))+g(t*vec2(-2,0))+g(t*vec2(0,2))+g(t*vec2(0,-2)))*.0625; o=vec4(c,1.); }`;
export const UP_FS = HEAD + `in vec2 vT; out vec4 o; uniform sampler2D uS; uniform float uK; void main(){ vec2 t=1.2/vec2(textureSize(uS,0)); vec3 c=texture(uS,vT).rgb*.25; c+=(texture(uS,vT+t*vec2(1,0)).rgb+texture(uS,vT-t*vec2(1,0)).rgb+texture(uS,vT+t*vec2(0,1)).rgb+texture(uS,vT-t*vec2(0,1)).rgb)*.125; c+=(texture(uS,vT+t).rgb+texture(uS,vT-t).rgb+texture(uS,vT+t*vec2(1,-1)).rgb+texture(uS,vT-t*vec2(1,-1)).rgb)*.0625; o=vec4(c*uK,1.); }`;
export const OUT_FS = HEAD + `in vec2 vT; out vec4 o; uniform sampler2D uS,uB; uniform float uExp,uT,uBl,uAsp; uniform vec3 uTint;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec3 fin(vec3 c){ return vec3(c.r>=0.?min(c.r,60.):0.,c.g>=0.?min(c.g,60.):0.,c.b>=0.?min(c.b,60.):0.); }
void main(){ vec3 c=fin(texture(uS,vT).rgb)+texture(uB,vT).rgb*uBl; vec2 q=vT-.5; c*=1.-.62*dot(q,q)*1.1; c*=uExp; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.08)*uTint; float pk=max(c.r,max(c.g,c.b))+1e-4; c=mix(aces(c),c/pk*aces(vec3(pk)),.55); c=mix(c,c*c*(3.-2.*c),.28); c=pow(max(c,0.),vec3(1./2.2)); float g=h21(gl_FragCoord.xy+fract(uT*7.)*311.)-.5; o=vec4(c+g*.022,1.); }`;
