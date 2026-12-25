// Tous les programmes GLSL. Les positions « p » sont relatives à la caméra : la précision reste bonne même après 10 km.
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;
layout(std140) uniform Frame{
  mat4 uVP; mat4 uShM;
  vec4 uCam;      // x,z du monde (modulo 64), temps, hauteur de rendu en pixels
  vec4 uKeyDir;   // vers la lune ou le soleil ; w : force des ombres
  vec4 uKeyCol;   // w : scintillement
  vec4 uAmbUp; vec4 uAmbDn;
  vec4 uFogP;     // densité, exposant, luminosité, aurore
  vec4 uLM;       // carte de lumière : origine xz, 1/taille
  vec4 uTM;       // carte des traces : origine xz, 1/taille, 1/résolution
  vec4 uFlame;    // couleur des flambeaux
  vec4 uRight; vec4 uUp; vec4 uFwd;   // w : tan(fov/2)*aspect, tan(fov/2), -
  vec4 uWind;     // direction x, force, avancée, -
};
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
uvec2 pcg(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v;}
const float AZ=1.35,E0=-.55,E1=1.25;
vec2 dirUV(vec3 v){return vec2(atan(v.x,-v.z)/(2.*AZ)+.5,(asin(clamp(v.y,-1.,1.))-E0)/(E1-E0));}
float fogAmt(float d){return 1.-exp(-pow(d*uFogP.x,uFogP.y));}
`;
const LIGHT = `
uniform sampler2DShadow uShadow; uniform sampler2D uLight; uniform sampler2D uSky;
float shadow(vec3 p,float soft){
  vec4 q=uShM*vec4(p,1.); vec3 s=q.xyz; vec2 e=abs(s.xy-.5); if(max(e.x,e.y)>.495||s.z>1.) return 1.;
  float t=soft/float(textureSize(uShadow,0).x); float r=0.;
  r+=texture(uShadow,s+vec3(-t*.94,-t*.40,0));r+=texture(uShadow,s+vec3(t*.94,t*.40,0));r+=texture(uShadow,s+vec3(-t*.40,t*.94,0));r+=texture(uShadow,s+vec3(t*.40,-t*.94,0));
  float f=smoothstep(.40,.495,max(e.x,e.y)); return mix(1.,mix(r*.25,1.,f),uKeyDir.w);
}
vec4 torch(vec3 p){vec2 u=(p.xz-uLM.xy)*uLM.z; vec2 e=abs(u-.5); if(max(e.x,e.y)>.5) return vec4(0.); vec4 t=texture(uLight,u); return t*(1.-smoothstep(.42,.5,max(e.x,e.y)))/(1.+t.w*.30);} // l'œil s'habitue : dix flambeaux n'éblouissent pas
vec3 fogged(vec3 c,vec3 p){float d=length(p);vec3 v=p/max(d,1e-3);float f=fogAmt(d);return f<.004?c:mix(c,textureLod(uSky,dirUV(v),1.).rgb,f);}
`;
const VQ = HEAD + `layout(location=0) in vec2 aP; out vec2 vUv; void main(){vUv=aP*.5+.5; gl_Position=vec4(aP,0.,1.);}`;

// ---------- Déballage des mosaïques grises vers RGBA
export const unpack = { vs: VQ, fs: HEAD + `in vec2 vUv; uniform sampler2D uA; uniform vec2 uGrid; uniform vec4 uCell; uniform vec4 uCell2; out vec4 o;
float g(float c){vec2 k=vec2(mod(c,uGrid.x),floor(c/uGrid.x)); vec2 u=vUv; vec2 s=vec2(textureSize(uA,0))/uGrid; u=clamp(u*s,vec2(.5),s-.5); return texelFetch(uA,ivec2(k*s+u),0).r;}
void main(){o=vec4(uCell.x<0.?0.:g(uCell.x),uCell.y<0.?0.:g(uCell.y),uCell.z<0.?0.:g(uCell.z),uCell.w<0.?1.:g(uCell.w));}` };

// ---------- Neige et glace
export const terrain = {
  vs: HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aE; uniform vec3 uOff; uniform vec2 uUv0;
out vec3 vP; out vec3 vN; out vec2 vU; out vec4 vE; void main(){vec3 p=aP+uOff; float b=max(0.,aE.x+3.),q=smoothstep(150.,292.,-p.z); p.y-=aE.w*b*b/(b+9.)*q*q; vP=p; vN=aN; vU=aP.xz+uUv0; vE=aE; gl_Position=uVP*vec4(p,1.);}`,
  fs: HEAD + LIGHT + `in vec3 vP; in vec3 vN; in vec2 vU; in vec4 vE; uniform sampler2D uSnowA; uniform sampler2D uSnowB; uniform sampler2D uIce; uniform sampler2D uNoise; uniform sampler2D uTrack; uniform float uGlow; out vec4 o;
float glint(vec2 p,vec3 H,float px,float dens){
  float lv=log2(max(px*1.5,.0035)),l0=floor(lv),f=lv-l0,s=0.;
  for(int i=0;i<2;i++){float c=exp2(-(l0+float(i)));vec2 q=p*c;ivec2 k=ivec2(floor(q));uvec2 r=pcg(uvec2(k+65536));vec2 h=vec2(r&65535u)/65535.,h2=vec2(r>>16u)/65535.;
    float tw=fract(h2.x*17.+dot(H.xz,vec2(h.x*46.+9.,h.y*46.+9.))+H.y*13.*h2.y);
    float on=step(1.-dens,h2.y); vec2 d=fract(q)-.5-(h-.5)*.5; s+=on*smoothstep(.86,1.,tw)*smoothstep(.42,.05,length(d))*(i==0?1.-f:f);}
  return s;}
void main(){
  float dist=length(vP); vec3 V=-vP/dist; vec3 Ng=normalize(vN); float px=dist*uUp.w*2./uCam.w; float lodF=1.-smoothstep(30.,110.,dist);
  float ice=vE.y, wind=vE.z;
  vec4 a=texture(uSnowA,vU*.125), b=texture(uSnowB,vU*.0625), a2=texture(uSnowA,vU.yx*.4375+.37), n0=texture(uNoise,vU*.015625), n1=texture(uNoise,vU*.0625+.21);
  float wB=sat(wind*(.35+.95*smoothstep(.35,.65,n0.r)));
  vec2 g=(a.xy-.5)*mix(1.55,.55,wB)+(b.xy-.5)*wB*1.75+(a2.xy-.5)*.55*lodF;
  float cav=mix(a.z,b.z,wB)*.75+a2.z*.25;
  // traces des skis
  vec2 tu=(vP.xz-uTM.xy)*uTM.z; vec2 te=abs(tu-.5); float tr=0.,ao=0.,trk=0.,heat=0.; vec2 tg=vec2(0.);
  if(max(te.x,te.y)<.495){float e=uTM.w; vec4 c=texture(uTrack,tu); vec2 h=c.rg; tr=h.r; ao=h.g; heat=c.b;
    float hx=texture(uTrack,tu+vec2(e,0.)).r-texture(uTrack,tu-vec2(e,0.)).r, hz=texture(uTrack,tu+vec2(0.,e)).r-texture(uTrack,tu-vec2(0.,e)).r; tg=vec2(hx,hz)*(.16/(2.*e/uTM.z)); trk=smoothstep(.02,.35,tr);}
  float sn=1.; vec3 icol=vec3(0.); vec3 N=normalize(vec3(Ng.x+g.x*.62,Ng.y,Ng.z+g.y*.62)); 
  N=normalize(vec3(N.x+tg.x,N.y,N.z+tg.y));
  float sh=shadow(vP+Ng*.06,1.35); vec4 T=torch(vP); sh=mix(sh,1.,min(.46,T.w*.8)); vec3 H=normalize(uKeyDir.xyz+V);
  vec3 alb=mix(vec3(.86,.90,.965),vec3(.93,.95,.985),cav)*(.93+.07*n1.g); alb=mix(alb,vec3(.74,.82,.93),trk*.55); alb*=1.-ao*.55;
  float nl=dot(N,uKeyDir.xyz); float d=max(0.,nl*.93+.07)*sh; float occ=mix(.62,1.,cav)*(1.-ao*.6);
  vec3 amb=mix(uAmbDn.rgb,uAmbUp.rgb,sat(N.y*.5+.5+N.z*.25-.02));
  // lumière diffusée sous la surface : les flancs à contre-jour s'éclairent un peu
  vec3 sss=uKeyCol.rgb*vec3(1.,.55,.42)*pow(sat(-nl*.5+.35),2.)*.16*sh;
  vec3 c=alb*(amb*occ+uKeyCol.rgb*d+sss);
  float sheen=pow(sat(dot(N,H)),18.)*.16*sh; c+=uKeyCol.rgb*sheen*(1.-trk*.3);
  vec3 tv=T.xyz; float td=max(0.,dot(N,tv)); c+=alb*uFlame.rgb*(td+T.w*.10)*(.75+.25*cav)*(1.-ao*.3);
  float gl=glint(vU,H,px,.16); float lobe=pow(sat(dot(Ng,H)*.55+.45),5.); c+=uKeyCol.rgb*gl*lobe*uKeyCol.w*sh*(1.-trk*.6);
  if(T.w>.02){vec3 Lt=normalize(tv+vec3(0.,1e-4,0.)); float g2=glint(vU+7.,normalize(Lt+V),px,.13); c+=uFlame.rgb*g2*T.w*1.6;}
  c+=uFlame.rgb*heat*vec3(1.2,.8,.6)*uGlow;
  // glace
  if(ice>.02){
    float k=n0.r*.62+n1.g*.24+a.w*.14; float th=mix(.80,.20,ice); float m=smoothstep(th,th+.055,k); m*=smoothstep(4.5,-1.5,vE.x-(ice>.8?6.:0.)); m*=1.-trk*.35;
    if(m>.003){
      vec2 par=V.xz/max(V.y,.22); vec4 i0=texture(uIce,vU*.1),i1=texture(uIce,(vU-par*.16)*.1),i2=texture(uIce,(vU-par*.55)*.1+.013);
      vec3 Ni=normalize(vec3(Ng.x+(n1.r-.5)*.05+dFdx(i0.r)*.0,Ng.y,Ng.z+(n1.b-.5)*.05)); vec3 deep=mix(vec3(.004,.030,.055),vec3(.016,.13,.185),ice<.8?.9:.35);
      vec3 Lsum=uAmbUp.rgb*.9+uKeyCol.rgb*sh*max(.25,uKeyDir.y)*.9+uFlame.rgb*T.w*.8;
      vec3 body=deep+vec3(.05,.27,.36)*(i1.g*.55+i2.b*.5+i2.g*.35)*mix(1.,1.6,ice<.8?1.:0.); body+=vec3(.55,.80,.92)*(i0.r*.40+i1.g*.08+i1.b*.15+i2.b*.10);
      vec3 R=reflect(-V,Ni); R.y=abs(R.y); float fr=.035+.90*pow(1.-sat(dot(Ni,V)),4.2); vec3 sky=textureLod(uSky,dirUV(R),0.).rgb;
      vec3 ic=body*Lsum*(1.-fr*.7)+sky*fr*1.25; vec3 Rs=reflect(-V,normalize(Ni+vec3((i0.a-.5)*.10+(a2.x-.5)*.10,0.,(a2.y-.5)*.10))); vec2 rd=vec2(dot(Rs-uKeyDir.xyz,normalize(vec3(uKeyDir.z,0.,-uKeyDir.x))),Rs.y-uKeyDir.y); ic+=uKeyCol.rgb*(exp(-rd.x*rd.x*420.-rd.y*rd.y*16.)*.55+exp(-rd.x*rd.x*60.-rd.y*rd.y*5.)*.07)*sh;
      ic+=uFlame.rgb*T.w*fr*.6; ic*=1.-ao*.5; c=mix(c,ic,m);
    }
  }
  o=vec4(fogged(c,vP),1.);
}` };

// ---------- Arbres : silhouettes haute définition rééclairées
const TREEV = `layout(location=0) in vec2 aP; layout(location=1) in vec4 iPos; layout(location=2) in vec4 iInf; // xyz,hauteur | case, phase, secousse, effacement
`;
export const tree = {
  vs: HEAD + TREEV + `out vec3 vP; out vec2 vT; out vec3 vR; out vec3 vF; out float vH; flat out float vS; out float vFd; void main(){
  vec3 b=iPos.xyz; vFd=smoothstep(2.6,7.,length(b.xz))*(1.-iInf.w); vec3 toC=normalize(vec3(-b.x,0.,-b.z)); vec3 R=normalize(vec3(toC.z,0.,-toC.x)); float h=iPos.w*1.075; float y=aP.y;
  float sw=sin(uCam.z*1.3+iInf.y)*.006+sin(uCam.z*2.9+iInf.y*2.)*.003*uWind.y; sw+=sin(uCam.z*31.+iInf.y)*.022*iInf.z; vec3 p=b+R*((aP.x-.5)*h*.5+sw*y*y*h)+vec3(0.,(y-.045)*h,0.);
  vP=p; vR=R; vF=toC; vH=(y-.045)*h; vS=iInf.x; vec2 c=vec2(mod(iInf.x,4.),floor(iInf.x/4.)); vT=(c+vec2(aP.x,1.-y))*vec2(.25,.5); gl_Position=vFd<.06?vec4(3.,3.,3.,1.):uVP*vec4(p,1.);}`,
  fs: HEAD + LIGHT + `in vec3 vP; in vec2 vT; in vec3 vR; in vec3 vF; in float vH; flat in float vS; in float vFd; uniform sampler2D uTA; uniform sampler2D uTB; uniform sampler2D uNoise; out vec4 o;
void main(){
  vec4 A=texture(uTA,vT); float a=A.a*(1.+max(0.,textureQueryLodX(vT))*.22); a=(a-.48)/max(fwidth(a),.02)+.5; a=min(a,1.)*vFd; if(a<.02) discard;
  float gb=texture(uNoise,vec2(vP.x*.9+vT.x*9.,.3)).g; a*=smoothstep(-.02,.34,vH-gb*.42); if(a<.02) discard; float code=texture(uTB,vT).r; vec2 n2=(A.xy*2.-1.)*1.04; float nz=sqrt(max(.02,1.-dot(n2,n2))); vec3 n=normalize(vR*n2.x+vec3(0.,1.,0.)*(n2.y+nz*.12)+vF*nz); float ao=A.z;
  float sn=smoothstep(.45,.8,code); vec3 dark=mix(vec3(.050,.034,.026),vec3(.013,.030,.024),smoothstep(.06,.26,code)); vec3 alb=mix(dark,vec3(.88,.915,.97),sn);
  float sh=shadow(vP+uKeyDir.xyz*2.6+vec3(0.,.4,0.),2.2); float nl=dot(n,uKeyDir.xyz); float self=smoothstep(.10,.72,ao+.10); float d=sat(nl*.80+.20)*self;
  // contre-jour : la neige des bords laisse passer la lumière
  float back=pow(sat(-dot(vF,uKeyDir.xyz)*.5+.5),2.)*sn*smoothstep(.35,.95,ao)*.20;
  vec3 amb=mix(uAmbDn.rgb,uAmbUp.rgb,sat(n.y*.5+.52)); float base=smoothstep(0.,1.4,vH)*.35+.65;
  vec3 c=alb*(amb*ao*base+uKeyCol.rgb*(d+back)*sh); 
  vec4 T=torch(vP+vF*.9); if(T.w>.002){float hh=max(0.,vH-1.2); float at=1./(1.+hh*hh*.075); vec3 L=T.xyz; L.y*=1.-vH*.32; float td=sat(dot(n,L)*.85+T.w*.22); c+=alb*uFlame.rgb*td*at*smoothstep(.05,.6,ao)*1.15;}
  o=vec4(fogged(c,vP),sat(a));
}`.replace('textureQueryLodX(vT)', '(.5*log2(max(dot(dFdx(vT*2048.),dFdx(vT*2048.)),dot(dFdy(vT*2048.),dFdy(vT*2048.)))))') };
export const treeSh = {
  vs: HEAD + TREEV + `out vec2 vT; out vec2 vB; flat out float vR0; void main(){vec3 L=uKeyDir.xyz; vec3 R=normalize(vec3(L.z,0.,-L.x)); float h=iPos.w*1.075; vec3 p=iPos.xyz+R*(aP.x-.5)*h*.5+vec3(0.,(aP.y-.045)*h,0.); vB=vec2((aP.x-.5)*h*.5,(aP.y-.045)*h*length(L.xz)/max(L.y,.08)); vR0=.20*h; vec2 c=vec2(mod(iInf.x,4.),floor(iInf.x/4.)); vT=(c+vec2(aP.x,1.-aP.y))*vec2(.25,.5); vec4 q=uShM*vec4(p,1.); gl_Position=vec4(q.xyz*2.-1.,1.);}`,
  fs: HEAD + `in vec2 vT; in vec2 vB; flat in float vR0; uniform sampler2D uTA; void main(){if(textureLod(uTA,vT,1.).a<.4) discard; float t=vR0-vB.y; if(t>0.&&vB.x*vB.x>vR0*vR0-t*t) discard;}` };

// ---------- Objets : bois, pierre, fer, tricot… et la neige qui se pose dessus
const PROPV = `layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aM; // matière, émission, neige, teinte
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; // position+échelle | rotation cos/sin, étirement x, teinte | libre
vec3 wp(vec3 q){q.x*=iB.z; q*=iA.w; return vec3(iB.x*q.x+iB.y*q.z,q.y,-iB.y*q.x+iB.x*q.z)+iA.xyz;}
`;
export const prop = {
  vs: HEAD + PROPV + `out vec3 vP; out vec3 vN; out vec2 vU; out vec3 vL; flat out vec4 vM; out float vAO; flat out vec4 vC; void main(){
  vec3 p=wp(aP); vP=p; vec3 n=aN.xyz; vN=vec3(iB.x*n.x+iB.y*n.z,n.y,-iB.y*n.x+iB.x*n.z); vU=aU*vec2(floor(aM.x*255.+.5)==1.?iB.z:1.,1.); vM=vec4(floor(aM.x*255.+.5),aM.y,aM.z,aM.w); vAO=aN.w; vC=iC; vL=aP*iA.w; gl_Position=uVP*vec4(p,1.);}`,
  fs: HEAD + LIGHT + `in vec3 vP; in vec3 vN; in vec2 vU; in vec3 vL; flat in vec4 vM; in float vAO; flat in vec4 vC; uniform sampler2DArray uMat; uniform sampler2D uSnowA; uniform sampler2D uRock; uniform vec3 uRampA[16]; uniform vec3 uRampB[16]; out vec4 o;
void main(){
  float dist=length(vP); vec3 V=-vP/dist, Ng=normalize(vN); int m=int(vM.x+.5); vec3 alb; vec3 N=Ng; float cav=1.; float spec=.0;
  if(m==9){ alb=vec3(.88,.915,.97); vec4 a=texture(uSnowA,vL.xz*.35+vL.y*.21); N=normalize(Ng+vec3(a.x-.5,0.,a.y-.5)*.8); cav=a.z*.5+.5; }
  else if(m==8){ vec3 w=pow(abs(Ng),vec3(3.)); w/=w.x+w.y+w.z; vec4 t=texture(uRock,vL.zy*.32)*w.x+texture(uRock,vL.xz*.32)*w.y+texture(uRock,vL.xy*.32)*w.z; alb=mix(uRampA[8],uRampB[8],t.w); N=normalize(Ng+(t.x-.5)*vec3(Ng.z,0.,-Ng.x)*1.3+vec3(0.,t.y-.5,0.)*1.1); cav=t.z; }
  else if(m>=10){ alb=mix(uRampA[m],uRampB[m],vM.w); }
  else { vec4 t=texture(uMat,vec3(vU,float(m))); vec3 q1=dFdx(vP),q2=dFdy(vP); vec2 s1=dFdx(vU),s2=dFdy(vU); float dt=s1.x*s2.y-s2.x*s1.y; vec3 tx=(q1*s2.y-q2*s1.y)*sign(dt),ty=(q2*s1.x-q1*s2.x)*sign(dt); tx=normalize(tx+1e-6);ty=normalize(ty+1e-6);
    N=normalize(Ng+tx*(t.x-.5)*1.7-ty*(t.y-.5)*1.7); cav=t.z; alb=mix(uRampA[m],uRampB[m],t.w)*mix(vec3(1.),vec3(.55+.9*vM.w),.8); if(m==5) spec=.5; }
  if(vC.x>0.&&(m==12)) alb=mix(alb,vC.yzw,vC.x);
  // neige posée sur tout ce qui regarde le ciel
  float ns=texture(uSnowA,vL.xz*.5+vL.y*.3).w; float s=smoothstep(.52,.70,Ng.y*.86+N.y*.14+(ns-.5)*.42)*vM.z; if(m<9||m>10){alb=mix(alb,vec3(.87,.905,.965),s); N=normalize(mix(N,Ng,s*.7)); spec*=1.-s; cav=mix(cav,1.,s*.7);}
  float ao=vAO*(.45+.55*cav); float sh=shadow(vP+Ng*.10,1.4); float nl=dot(N,uKeyDir.xyz); vec3 amb=mix(uAmbDn.rgb,uAmbUp.rgb,sat(N.y*.5+.5));
  vec3 c=alb*(amb*ao+uKeyCol.rgb*sat(nl*.92+.08)*sh*smoothstep(.0,.35,vAO)); vec4 T=torch(vP+Ng*.3); c+=alb*uFlame.rgb*sat(dot(N,T.xyz)*.9+T.w*.12)*(.4+.6*ao); 
  vec3 H=normalize(uKeyDir.xyz+V); c+=uKeyCol.rgb*spec*pow(sat(dot(N,H)),30.)*sh; c+=uFlame.rgb*spec*T.w*pow(sat(dot(reflect(-V,N),normalize(T.xyz+1e-4))),14.);
  c+=vM.y*(m==11?vec3(9.,4.1,1.3)*uAmbUp.w:uFlame.rgb*2.); 
  o=vec4(fogged(c,vP),1.);
}` };
export const propSh = { vs: HEAD + PROPV + `void main(){vec4 q=uShM*vec4(wp(aP),1.); gl_Position=vec4(q.xyz*2.-1.,1.);}`, fs: HEAD + `void main(){}` };
// Glace des séracs : translucide, traversée par la lumière des flambeaux
export const icep = { vs: prop.vs, fs: HEAD + LIGHT + `in vec3 vP; in vec3 vN; in vec2 vU; in vec3 vL; flat in vec4 vM; in float vAO; flat in vec4 vC; uniform sampler2D uIce; uniform sampler2D uSnowA; out vec4 o;
void main(){vec3 V=normalize(-vP), Ng=normalize(vN); vec3 w=pow(abs(Ng),vec3(4.)); w/=w.x+w.y+w.z; vec4 t=texture(uIce,vL.zy*.17)*w.x+texture(uIce,vL.xz*.17)*w.y+texture(uIce,vL.xy*.17)*w.z; vec4 t2=texture(uIce,vL.xy*.09-V.xy*.05);
  vec3 N=normalize(Ng+vec3(t.w-.5,0.,t.b-.5)*.35); float ns=texture(uSnowA,vL.xz*.4+vL.y*.2).w; float s=smoothstep(.55,.72,Ng.y+(ns-.5)*.4); float ao=vAO; float sh=shadow(vP+Ng*.15,1.6);
  vec3 body=mix(vec3(.02,.16,.24),vec3(.10,.42,.54),sat(t2.b*.8+t.g*.6+ao*.35)); body+=vec3(.5,.75,.88)*(t.r*.40+t.b*.10);
  float thru=pow(sat(-dot(V,uKeyDir.xyz)*.5+.5),2.)*.55; vec3 amb=mix(uAmbDn.rgb,uAmbUp.rgb,sat(N.y*.5+.5)); vec4 T=torch(vP+Ng*.25);
  vec3 c=body*(amb*ao*1.25+uKeyCol.rgb*(sat(dot(N,uKeyDir.xyz)*.6+.4)*sh+thru*.6)+uFlame.rgb*(sat(dot(N,T.xyz))*.5+T.w*.85*vec3(1.,.8,.75)));
  vec3 sc=vec3(.87,.905,.965)*(amb*ao+uKeyCol.rgb*sat(dot(N,uKeyDir.xyz)*.9+.1)*sh+uFlame.rgb*(sat(dot(N,T.xyz))+T.w*.1)); 
  vec3 R=reflect(-V,N); float fr=.04+.7*pow(1.-sat(dot(N,V)),4.); c+=textureLod(uSky,dirUV(vec3(R.x,abs(R.y),R.z)),1.).rgb*fr; c+=uKeyCol.rgb*pow(sat(dot(R,uKeyDir.xyz)),60.)*.8*sh; c+=uFlame.rgb*T.w*pow(sat(dot(R,normalize(T.xyz+1e-4))),20.)*1.4;
  c=mix(c,sc,s); o=vec4(fogged(c,vP),1.);}` };

// ---------- Skieurs : squelette lu dans une texture, un seul appel pour toute la file
const SKV = `layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aU; layout(location=3) in vec4 aM; layout(location=4) in uvec4 aB; layout(location=5) in vec4 aW; uniform sampler2D uBones;
mat4x3 B(uint b){int y=gl_InstanceID,x=int(b)*3; vec4 a=texelFetch(uBones,ivec2(x,y),0),c=texelFetch(uBones,ivec2(x+1,y),0),d=texelFetch(uBones,ivec2(x+2,y),0); return mat4x3(a.x,c.x,d.x,a.y,c.y,d.y,a.z,c.z,d.z,a.w,c.w,d.w);}
mat4x3 skin(){return B(aB.x)*aW.x+B(aB.y)*aW.y+B(aB.z)*aW.z;}
`;
export const skier = {
  vs: HEAD + SKV + `out vec3 vP; out vec3 vN; out vec2 vU; out vec3 vL; flat out int vM; out float vAO; flat out vec4 vI; flat out int vId; void main(){mat4x3 m=skin(); vec3 p=m*vec4(aP,1.); vP=p; vN=mat3(m[0],m[1],m[2])*aN.xyz; vU=aU; vL=aP; vM=int(aM.x*255.+.5); vAO=aN.w; vI=texelFetch(uBones,ivec2(48,gl_InstanceID),0); vId=gl_InstanceID; gl_Position=uVP*vec4(p,1.);}`,
  fs: HEAD + LIGHT + `in vec3 vP; in vec3 vN; in vec2 vU; in vec3 vL; flat in int vM; in float vAO; flat in vec4 vI; flat in int vId; uniform sampler2DArray uMat; uniform sampler2D uJac; uniform sampler2D uBones; out vec4 o;
// vI : flambeau xyz (relatif caméra), allumé
vec3 pal(int k){return texelFetch(uBones,ivec2(49+k,vId),0).rgb;}
void main(){
  vec3 V=normalize(-vP), Ng=normalize(vN), N=Ng, alb=vec3(.5); float cav=1.,spec=0.,rough=.5; float dist=length(vP);
  if(vM<=3){ // laine : pull jacquard, bonnet, écharpe
    vec4 t=texture(uMat,vec3(vU*6.25,4.)); vec3 c1=pal(0),c2=pal(1); if(vM==0){float j=texture(uJac,vec2(vU.x*6.25*20./24.,(1.60-vU.y)/.60)).r; alb=mix(c1,c2,smoothstep(.4,.6,j));}
    else if(vM==1){alb=mix(c2,pal(2),smoothstep(.047,.053,vU.y));} else if(vM==2) alb=c2*1.0; else alb=pal(3);
    float nr=1.-smoothstep(7.,22.,dist); cav=mix(1.,.45+.75*t.z,nr); alb*=mix(1.,.62+.5*t.w,nr); vec3 q1=dFdx(vP),q2=dFdy(vP); vec2 s1=dFdx(vU),s2=dFdy(vU); float dt=sign(s1.x*s2.y-s2.x*s1.y+1e-9); N=normalize(Ng+(normalize((q1*s2.y-q2*s1.y)*dt+1e-6)*(t.x-.5)+normalize((q2*s1.x-q1*s2.x)*dt+1e-6)*(t.y-.5))*1.1*nr);
  } else if(vM==4){vec4 t=texture(uMat,vec3(vU*2.,6.)); alb=pal(4)*(.7+.4*t.w); cav=t.z*.5+.5;}
  else if(vM==5) alb=vec3(.62,.38,.27); else if(vM==6){alb=vec3(.045,.032,.026); spec=.35;} else if(vM==7){vec4 t=texture(uMat,vec3(vU.yx*vec2(.9,.9),7.)); alb=mix(vec3(.10,.045,.018),vec3(.55,.27,.10),t.w)*1.0; spec=.5; if(Ng.y<-.2) alb*=.4;} else if(vM==8){alb=vec3(.20,.12,.06);} else if(vM==9){alb=vec3(.02,.018,.018);spec=.6;} else alb=pal(3);
  float ao=vAO*cav; float sh=shadow(vP+Ng*.05+uKeyDir.xyz*.08,1.1); vec3 amb=mix(uAmbDn.rgb,uAmbUp.rgb,sat(N.y*.5+.5)); 
  vec3 c=alb*(amb*ao*1.1+uKeyCol.rgb*sat(dot(N,uKeyDir.xyz)*.85+.15)*sh*sat(vAO*1.4)); vec4 T=torch(vP+Ng*.2); c+=alb*uFlame.rgb*(sat(dot(N,T.xyz)*.7)+T.w*.10)*.55*ao;
  vec3 L=vI.xyz-vP; float d2=dot(L,L)+.05; L/=sqrt(d2); c+=alb*uFlame.rgb*vI.w*sat(dot(N,L)*.8+.2)/d2*1.05*sat(ao*1.3);
  float rim=pow(1.-sat(dot(N,V)),3.); c+=(uKeyCol.rgb*sat(dot(uKeyDir.xyz,-V)*.6+.4)*.30*sh+uAmbUp.rgb*.35)*rim*(vM<=3?1.:.6)*vAO; 
  vec3 H=normalize(uKeyDir.xyz+V); c+=uKeyCol.rgb*spec*pow(sat(dot(N,H)),24.)*sh+uFlame.rgb*vI.w*spec*pow(sat(dot(reflect(-V,N),L)),12.)/d2*.6;
  o=vec4(fogged(c,vP),1.);
}` };
export const skierSh = { vs: HEAD + SKV + `void main(){vec4 q=uShM*vec4(skin()*vec4(aP,1.),1.); gl_Position=vec4(q.xyz*2.-1.,1.);}`, fs: HEAD + `void main(){}` };

// ---------- Ciel : dégradé, aurore, mer de nuages (petite carte), puis étoiles, lune et montagnes
export const skyMap = { vs: VQ, fs: HEAD + `in vec2 vUv; uniform vec3 uTop; uniform vec3 uMidC; uniform vec3 uHor; uniform vec3 uSunGlow; uniform vec3 uCloudA; uniform vec3 uCloudB; uniform vec4 uGlowDir; uniform float uAur; uniform vec3 uAu0; uniform vec3 uAu1; uniform vec3 uAu2; uniform sampler2D uNoise; out vec4 o;
float nz(vec2 p){return texture(uNoise,p).r;}
void main(){
  float az=(vUv.x-.5)*2.*AZ, el=mix(E0,E1,vUv.y); vec3 v=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); float t=uCam.z;
  float e=max(el,0.); vec3 c=mix(uHor,uMidC,smoothstep(-.01,.19,e)); c=mix(c,uTop,smoothstep(.10,.80,e));
  float g=sat(dot(v,uGlowDir.xyz)*.5+.5); c+=uSunGlow*(pow(g,7.)*exp(-e*3.2)*.85+pow(g,60.)*.55*exp(-e*2.));
  // voiles de nuages hauts
  float ci=nz(vec2(az*.42+t*.0006,el*1.7+az*.1))*.6+nz(vec2(az*1.1-t*.0011,el*4.2))*.4; ci=smoothstep(.50,.82,ci)*smoothstep(.02,.16,e)*smoothstep(.95,.35,e); c+=(uSunGlow*.22+uHor*.35)*ci*.55*uFogP.z;
  if(uAur>.003&&el>.02){ vec3 A=vec3(0.);
    for(int k=0;k<4;k++){float fk=float(k); float w=nz(vec2(az*.13+fk*.31+t*.0035,fk*.37+t*.0022))*2.-1.; float w2=nz(vec2(az*.42+fk*.17-t*.0062,fk*.71))*2.-1.;
      float b=.15+fk*.135+w*.23+w2*.075; float H=.30+.20*nz(vec2(az*.5+fk,t*.003+fk)); float x=(el-b)/H; float ed=smoothstep(-.10,.035,x)*exp(-max(x,0.)*2.5);
      float r=nz(vec2(az*1.55+w*.45+fk*.4,t*.012+fk*.21)); float r2=nz(vec2(az*5.6+w2*.9+fk*.7,t*.02+fk*.4+el*.05)); float ray=mix(.30,1.45,smoothstep(.28,.78,r))*mix(.55,1.3,r2);
      float br=smoothstep(.28,.72,nz(vec2(az*.27-t*.005+fk*.5,fk*.63+t*.003)));
      vec3 col=mix(uAu0,uAu1,smoothstep(.18,.85,x)); col=mix(col,uAu2,smoothstep(.6,1.5,x)*.65); col+=vec3(.9,.25,.45)*smoothstep(.03,-.07,x)*.35; A+=col*ed*ray*br*(1.-fk*.14);}
    c+=A*uAur*.62*smoothstep(.02,.12,el); c+=uAu0*.42*uAur*.055; }
  if(el<.012){ // mer de nuages
    float dn=max(-v.y,.012); vec2 p=v.xz/dn; float far=sat(.035/dn); float a=nz(p*.021+vec2(t*.0009,0.))*.55+nz(p*.057-vec2(t*.0013,.2))*.30+nz(p*.17)*.15; float a2=nz((p+uGlowDir.xz*1.6)*.021+vec2(t*.0009,0.))*.55+nz((p+uGlowDir.xz*.8)*.057-vec2(t*.0013,.2))*.30; 
    float lit=sat(.5+(a-a2-.05)*3.2); vec3 cl=mix(uCloudA,uCloudB,mix(sat(a*1.25-.08),lit,.6)); cl=mix(cl,uHor*.92,smoothstep(.15,.95,far)); cl+=uSunGlow*pow(g,5.)*.22; c=mix(c,cl,smoothstep(.012,-.010,el)); }
  o=vec4(max(c,0.),1.);
}` };
export const sky = { vs: HEAD + `layout(location=0) in vec2 aP; out vec3 vV; void main(){vV=uFwd.xyz+uRight.xyz*aP.x*uRight.w+uUp.xyz*aP.y*uUp.w; gl_Position=vec4(aP,.999999,1.);}`,
  fs: HEAD + `in vec3 vV; uniform sampler2D uSky; uniform sampler2D uPanA; uniform sampler2D uPanB; uniform sampler2D uNoise; uniform vec3 uPD; uniform vec3 uPM; uniform vec3 uPW; uniform vec3 uPAmb; uniform vec4 uMoon; uniform vec3 uMoonC; uniform vec4 uStar; uniform vec3 uHaze; uniform vec4 uGlowDir; uniform vec3 uCloudB; uniform float uLights; out vec4 o;
void main(){
  vec3 v=normalize(vV); float az=atan(v.x,-v.z), el=asin(clamp(v.y,-1.,1.)); vec3 base=texture(uSky,dirUV(v)).rgb; vec3 c=base;
  if(uStar.x>.01&&el>-.02){ // étoiles
    float s=0.; vec3 sc=vec3(0.); for(int i=0;i<2;i++){float K=i==0?92.:47.; vec2 q=vec2(az*K*cos(el*.8),el*K)+float(i)*31.; ivec2 k=ivec2(floor(q)); uvec2 r=pcg(uvec2(k+4096)); vec2 h=vec2(r&65535u)/65535.,h2=vec2(r>>16u)/65535.; float on=step(i==0?.84:.91,h2.x); vec2 d=fract(q)-.5-(h-.5)*.7; float mag=pow(h2.y,5.)*1.9+.14; float tw=.72+.28*sin(uCam.z*(1.5+h.x*4.)+h.y*40.); float rr=length(d)/K/(2.*uUp.w/uCam.w); float st=on*mag*tw*exp(-rr*rr*(i==0?1.5:.8)); sc+=mix(vec3(1.,.82,.62),vec3(.68,.80,1.),h.x)*st;}
    float mw=exp(-pow((el-.55-az*.42)/.20,2.)); float mn=texture(uNoise,vec2(az*.5,el*.9)).r*texture(uNoise,vec2(az*1.7+.3,el*2.3)).g; c+=(vec3(.30,.36,.55)*mw*mn*.16+sc*1.5)*uStar.x*smoothstep(-.01,.14,el);
  }
  // lune
  vec3 md=uMoon.xyz; float cm=dot(v,md); if(uMoon.w>.01){float R=.026; float an=acos(clamp(cm,-1.,1.)); float disc=smoothstep(R+.0011,R-.0011,an); vec3 mx=normalize(cross(vec3(0.,1.,0.),md)),my=cross(md,mx); vec2 q=vec2(dot(v,mx),dot(v,my))/R; float z=sqrt(max(0.,1.-dot(q,q))); float mar=texture(uNoise,q*.115+.37).r*.6+texture(uNoise,q*.31+.11).g*.4; float cr=smoothstep(.36,.66,mar);
    vec3 mc=mix(vec3(.62,.64,.70),vec3(1.05,1.02,.95),cr)*(.55+.45*z); c=mix(c,mc*uMoonC*1.05,disc*smoothstep(.05,.5,uMoon.w)); c+=vec3(.55,.68,1.)*uMoonC*uMoon.w*(exp(-an*13.)*.13+exp(-an*4.5)*.045+exp(-max(an-R,0.)*60.)*.16);}
  // montagnes
  vec2 u=vec2(az/2.0943951+.5,(.27925268-el)/.55850536);
  if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ vec4 A=texture(uPanA,u),B=texture(uPanB,u); float km=B.r*B.r*28., alt=B.g*3200.+800.; vec3 alb=mix(vec3(.085,.08,.088),vec3(.85,.88,.94),B.b);
    vec3 m=alb*(uPD*A.r+uPM*A.g+uPW*A.b+uPAmb*A.a); float hz=1.-exp(-km*uStar.y); vec3 hc=texture(uSky,dirUV(normalize(vec3(v.x,.018,v.z)))).rgb; m=mix(m,hc*uHaze,hz);
    float n=texture(uNoise,vec2(az*1.9+uCam.z*.0010,km*.021+el*1.3)).r*.62+texture(uNoise,vec2(az*6.3-uCam.z*.0016,km*.09+el*4.)).g*.38; float top=uStar.z+(n-.5)*620.; float f=smoothstep(top+130.,top-210.,alt); vec3 cc=mix(texture(uSky,dirUV(normalize(vec3(v.x,-.09,v.z)))).rgb,uCloudB,sat((n-.35)*1.1)); 
    m=mix(m,cc,f*.96); float bm=smoothstep(.35,.65,B.a); c=mix(c,m,bm); }
  o=vec4(c,1.);
}` };

// ---------- Cartes au sol
export const ribbon = { vs: HEAD + `layout(location=0) in vec4 aP; layout(location=1) in vec2 aA; out vec2 vA; out float vS; void main(){vec2 u=(aP.xy-uTM.xy)*uTM.z; vA=aA; vS=aP.z; gl_Position=vec4(u*2.-1.,0.,1.);}`,
  fs: HEAD + `in vec2 vA; in float vS; out vec4 o; void main(){float x=abs(vS); float groove=smoothstep(.72,.42,x); float lip=exp(-pow((x-.82)/.13,2.))*.20; float h=.22+groove*vA.x*.78-lip*step(.001,vA.x); o=vec4(max(0.,(h-.22))*smoothstep(1.,.9,x),0.,groove*vA.y,1.);}` };
export const blob = { vs: HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out vec2 vQ; out vec4 vB; void main(){vQ=aP; vB=iB; vec2 p=iA.xy+vec2(iA.w*aP.x*iB.y+iB.z*aP.y*iB.x,-iB.z*aP.x*iB.y+iA.w*aP.y*iB.x)*iA.z; vec2 u=(p-uTM.xy)*uTM.z; gl_Position=vec4(u*2.-1.,0.,1.);}`,
  fs: HEAD + `in vec2 vQ; in vec4 vB; out vec4 o; void main(){float r=length(vQ); o=vec4(0.,smoothstep(1.,.15,r)*vB.w,0.,1.);}` };
// Le titre : projeté depuis la caméra d'accueil, comme les logos tracés sur les pistes de course
export const stamp = { vs: HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec3 aT; uniform vec2 uOff; out vec3 vT; void main(){vT=aT; vec2 u=(aP+uOff-uTM.xy)*uTM.z; gl_Position=vec4(u*2.-1.,0.,1.);}`,
  fs: HEAD + `in vec3 vT; uniform sampler2D uT; uniform vec2 uK; out vec4 o; void main(){vec2 u=vT.xy/vT.z; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) discard; float a=texture(uT,u).r,w=textureLod(uT,u,3.2).r; o=vec4(a*uK.x,w*(1.-a)*.85,a*a*uK.y,1.);}` };
export const lamp = { vs: HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec4 iL; out vec2 vD; flat out vec4 vI; void main(){vec2 p=iL.xy+aP*iL.w; vD=p; vI=iL; vec2 u=(p-uLM.xy)*uLM.z; gl_Position=vec4(u*2.-1.,0.,1.);}`,
  fs: HEAD + `in vec2 vD; flat in vec4 vI; uniform vec4 uOcc[28]; uniform int uNO; out vec4 o; // éclairement vectoriel, avec l'ombre portée des troncs et des rochers
void main(){vec2 d=vI.xy-vD; float r2=dot(d,d),r=sqrt(r2); float edge=1.-smoothstep(.55,1.,r/vI.w); if(edge<=0.) discard; const float h=1.75; float D2=r2+h*h; float E=vI.z/D2*edge; float s=1.; vec2 n=d/max(r,1e-3);
  for(int i=0;i<uNO;i++){vec4 c=uOcc[i]; vec2 q=c.xy-vD; float t=dot(q,n); if(t>.05&&t<r-c.z*.7){float w=abs(q.x*n.y-q.y*n.x); float pen=.10+.16*t*(c.z/max(r-t,.6)); float k=smoothstep(c.z*.55-pen,c.z+pen,w); float fade=smoothstep(c.w*4.5,c.w*1.2,t); s*=1.-(1.-k)*.82*fade;}}
  E*=s; float l=inversesqrt(D2); o=vec4(d.x*l*E,h*l*E,d.y*l*E,E);}` };

// ---------- Flammes, étincelles, neige qui tombe, poudreuse
export const flame = { vs: HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out vec2 vQ; flat out vec2 vS; out vec3 vP; void main(){ // position+taille | axe incliné, graine
  vec3 ax=iB.xyz; vec3 V=normalize(-iA.xyz); vec3 sd=normalize(cross(ax,V)); vec3 p=iA.xyz+sd*aP.x*iA.w*.42+ax*(aP.y*.5+.40)*iA.w*1.16; vQ=vec2(aP.x,aP.y*.5+.5); vS=vec2(iB.w,iA.w); vP=p; gl_Position=uVP*vec4(p,1.);}`,
  fs: HEAD + `in vec2 vQ; flat in vec2 vS; in vec3 vP; uniform sampler2D uNoise; uniform vec3 uF0; uniform vec3 uF1; uniform vec3 uF2; uniform float uK; out vec4 o; void main(){
  float t=uCam.z+vS.x*7.3, y=vQ.y; float n1=texture(uNoise,vec2(vQ.x*.10+vS.x,y*.15-t*.62)).r-.5, n2=texture(uNoise,vec2(vQ.x*.20-vS.x*1.7,y*.30-t*1.05)).g-.5;
  float x=vQ.x+n1*1.9*y*y+n2*.60*y; float yy=y*(1.+n1*.35*y); float w=.62*pow(max(yy+.012,0.),.40)*pow(max(1.-yy,0.),.88)+.02; float d=1.-smoothstep(.0,1.,abs(x)/max(w,.001)); d*=smoothstep(0.,.05,y);
  float lick=texture(uNoise,vec2(x*.26+vS.x*3.,y*.36-t*1.18)).r; d*=mix(1.,smoothstep(.20,.58,lick+(1.-y)*.55),smoothstep(.25,.85,y)); if(d<.004) discard;
  float core=smoothstep(.34,.95,d*(1.22-y*.78)); vec3 c=mix(uF2*1.4,uF1*2.6,smoothstep(.03,.40,d)); c=mix(c,uF0*6.5,core); c=mix(c,uF2*vec3(.30,.45,1.5),smoothstep(.13,.0,y)*.55); o=vec4(c*smoothstep(.0,.30,d)*uK*exp(-length(vP)*uFogP.x*.35),0.);}` };
export const glow = { vs: HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out vec2 vQ; out vec4 vC; void main(){vec3 p=iA.xyz+(uRight.xyz*aP.x+uUp.xyz*aP.y)*iA.w; vQ=aP; vC=vec4(iB.rgb*exp(-length(iA.xyz)*uFogP.x*.30),iB.a); gl_Position=uVP*vec4(p,1.);}`,
  fs: HEAD + `in vec2 vQ; in vec4 vC; out vec4 o; void main(){float r=length(vQ); if(r>1.) discard; float a=mix(exp(-r*r*5.)*(1.-r),pow(1.-r,3.)*.55+exp(-r*26.)*2.6,vC.a); o=vec4(vC.rgb*a,0.);}` };
export const spark = { vs: HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out vec2 vQ; out vec3 vC; void main(){vec3 p=iA.xyz; vec3 ax=iB.xyz; float L=length(ax); ax/=max(L,1e-4); vec3 sd=normalize(cross(ax,normalize(-p))); float w=max(iA.w,length(p)*uUp.w*1.4/uCam.w); p+=sd*aP.x*w+ax*aP.y*(w+L*.5); vQ=aP; vC=uFlame.rgb*iB.w; gl_Position=uVP*vec4(p,1.);}`,
  fs: HEAD + `in vec2 vQ; in vec3 vC; out vec4 o; void main(){float d=sat(1.-dot(vQ,vQ)); o=vec4(vC*d*d,0.);}` };
export const flakes = { vs: HEAD + LIGHT + `layout(location=0) in vec2 aP; layout(location=1) in vec4 iR; uniform vec4 uBox; uniform vec4 uMove; uniform vec4 uSlide; uniform float uHero; out vec2 vQ; out vec4 vC; flat out float vK; void main(){
  vec3 B=uBox.xyz; vec3 q=iR.xyz*B; q.y-=uCam.z*(.75+iR.w*.75)*uMove.w; q.x+=sin(uCam.z*.9+iR.w*40.)*.35+uCam.z*uWind.x*uWind.y*(1.2+iR.w); q-=uMove.xyz; q=mod(q,B)-vec3(B.x*.5,B.y*.42,B.z*uBox.w); 
  float dist=length(q); float s=(uHero>.5?.034:.0125)*(.6+iR.w*.8); float px=dist*uUp.w*2./uCam.w; s=max(s,px*.62); vec3 vel=uSlide.xyz; vec3 up=uUp.xyz,rt=uRight.xyz; 
  float str=uSlide.w; vec2 sv=vec2(dot(vel,rt),dot(vel,up)); float sl=length(sv)*str; vec2 dr=sl>1e-4?sv/length(sv):vec2(0.,1.); vec3 ay=rt*dr.x+up*dr.y, ax=rt*dr.y-up*dr.x; float an=uCam.z*(iR.w-.5)*5.+iR.x*30.; vec2 a=uHero>.5?vec2(aP.x*cos(an)-aP.y*sin(an),aP.x*sin(an)+aP.y*cos(an)):aP;
  vec3 p=q+ax*a.x*s+ay*a.y*(s+sl*.5); vQ=aP; vK=floor(iR.x*16.); vec4 T=torch(q); float hh=max(0.,q.y+uBox.y*.30); vec3 c=uAmbUp.rgb*.95+uKeyCol.rgb*(.22+.75*pow(sat(dot(normalize(q),uKeyDir.xyz)),6.))+uFlame.rgb*T.w*.9/(1.+hh*hh*.10); 
  float f=smoothstep(.7,2.2,dist)*(1.-smoothstep(uBox.z*.45,uBox.z*.75,dist)); vC=vec4(c,f*(uHero>.5?.85:.9)*min(1.,s/(s+sl*.22))); gl_Position=uVP*vec4(p,1.);}`,
  fs: HEAD + `in vec2 vQ; in vec4 vC; flat in float vK; uniform float uHero; uniform sampler2D uCrys; out vec4 o; void main(){float a; if(uHero>.5){vec2 k=vec2(mod(vK,4.),floor(vK/4.)); a=texture(uCrys,(k+vQ*.48+.5)*.25).r;}else{float d=sat(1.-dot(vQ,vQ)); a=d*d;} a*=vC.a; if(a<.004) discard; o=vec4(vC.rgb*a,a);}` };
export const puff = { vs: HEAD + LIGHT + `layout(location=0) in vec2 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out vec2 vQ; out vec3 vL0; out vec3 vL1; out vec3 vL2; out float vA; flat out float vK; out float vG; void main(){ // pos+taille | rotation, opacité, case, sol
  float c=cos(iB.x),s=sin(iB.x); vec2 r=vec2(aP.x*c-aP.y*s,aP.x*s+aP.y*c); vec3 p=iA.xyz+(uRight.xyz*r.x+uUp.xyz*r.y)*iA.w; vQ=aP; vA=iB.y; float br=iB.z>=10.?1.75:1.; vK=mod(iB.z,10.); vG=(p.y-iB.w)/max(.35,iA.w*.75); vec4 T=torch(iA.xyz); 
  vec3 X=uRight.xyz*c+uUp.xyz*s, Y=-uRight.xyz*s+uUp.xyz*c; vec3 Lt=T.xyz/max(length(T.xyz),1e-3); vec3 K=uKeyDir.xyz; vec3 tc=uFlame.rgb*T.w/(1.+T.w*1.5)*.95;
  vL0=(uAmbUp.rgb*.9+uKeyCol.rgb*.18)*br+tc*.20; vL1=uKeyCol.rgb*.85*br; vL2=tc; vA*=smoothstep(2.5,6.5,length(iA.xyz)); gl_Position=uVP*vec4(p,1.); }`,
  fs: HEAD + `in vec2 vQ; in vec3 vL0; in vec3 vL1; in vec3 vL2; in float vA; flat in float vK; in float vG; uniform sampler2D uPuff; out vec4 o; void main(){vec2 k=vec2(mod(vK,2.),floor(vK/2.)); vec4 t=texture(uPuff,(k+clamp(vec2(vQ.x,-vQ.y)*.5+.5,.01,.99))*.5); float a=t.a*vA*smoothstep(-.1,1.,vG); if(a<.004) discard; vec3 c=vL0*(.55+.45*t.z)+vL1*t.x*.9+vL2*(t.y*.7+.3); o=vec4(c*a,a);}` };
export const scarf = { vs: HEAD + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; out vec3 vP; out vec3 vN; out vec2 vU; out vec3 vC; void main(){vP=aP.xyz; vN=aN.xyz; vU=vec2(aP.w,aN.w); vC=aC.rgb; gl_Position=uVP*vec4(aP.xyz,1.);}`,
  fs: HEAD + LIGHT + `in vec3 vP; in vec3 vN; in vec2 vU; in vec3 vC; uniform sampler2DArray uMat; out vec4 o; void main(){vec3 N=normalize(vN); vec3 V=normalize(-vP); if(dot(N,V)<0.) N=-N; vec4 t=texture(uMat,vec3(vU.x*1.,vU.y*3.1,4.)); float st=step(.5,fract(vU.y*2.6)); vec3 alb=vC*(.6+.5*t.w)*mix(1.,.62,st*.6); float sh=shadow(vP+uKeyDir.xyz*.1,1.2); vec3 c=alb*(mix(uAmbDn.rgb,uAmbUp.rgb,N.y*.5+.5)+uKeyCol.rgb*sat(dot(N,uKeyDir.xyz)*.7+.3)*sh); vec4 T=torch(vP); c+=alb*uFlame.rgb*(sat(dot(N,T.xyz))*.6+T.w*.25); o=vec4(fogged(c,vP),1.);}` };
// Crevasse : l'épaisseur est calculée dans le pixel, sans creuser le terrain
export const crevasse = { vs: HEAD + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; uniform vec3 uOff; out vec3 vP; out vec4 vQ; void main(){vec3 p=aP.xyz+uOff; vP=p; vQ=aQ; gl_Position=uVP*vec4(p,1.); gl_Position.z-=.0006*gl_Position.w;}`,
  fs: HEAD + LIGHT + `in vec3 vP; in vec4 vQ; uniform sampler2D uIce; uniform sampler2D uSnowA; uniform float uWater; out vec4 o; // vQ : u le long, v en travers (-1..1), demi-largeur, longueur
void main(){vec3 D=normalize(vP); float hw=max(vQ.z,.02), z=vQ.y*hw; float n=texture(uSnowA,vec2(vQ.x*vQ.w*.3,vQ.y*.2)).w-.5; float lip=1.-abs(vQ.y)+n*.35; if(lip<.0) discard; vec4 T=torch(vP);
  if(uWater>.5){ float r=length(vQ.xy); float rim=smoothstep(.80,.92,r+n*.18); vec3 N=normalize(vec3((texture(uIce,vP.xz*.11+uCam.z*.01).w-.5)*.12,1.,(texture(uIce,vP.zx*.13-uCam.z*.012).w-.5)*.12)); vec3 R=reflect(D,N); vec3 c=vec3(.002,.010,.018)+textureLod(uSky,dirUV(vec3(R.x,abs(R.y),R.z)),0.).rgb*(.05+.8*pow(1.-sat(-dot(D,N)),4.)); c+=uFlame.rgb*T.w*.05; vec3 ic=vec3(.42,.70,.82)*(uAmbUp.rgb+uKeyCol.rgb*.3+uFlame.rgb*T.w*.8); c=mix(c,ic,rim); o=vec4(fogged(c,vP),1.); if(r>1.02+n*.2) discard; return; }
  float dz=abs(D.z)<1e-3?1e-3:D.z; float w=dz>0.?1.:-1.; float t=(w*hw-z)/dz; float dep=-D.y*t; float bot=9.; bool fl=dep>bot; dep=min(dep,bot); vec2 q=vec2(vQ.x*vQ.w+D.x*t,dep);
  float str=texture(uIce,vec2(q.x*.10,q.y*.34)).b*.7+texture(uIce,vec2(q.x*.05,q.y*.85)).g*.8+texture(uIce,vec2(q.x*.22,q.y*.16)).r*.35; float k=exp(-dep*.40); vec3 ice=mix(vec3(.012,.060,.13),vec3(.16,.56,.82),k)*(.45+str*1.05); vec3 L=uAmbUp.rgb*(.55+2.6*k)+uKeyCol.rgb*(.62*k)+uFlame.rgb*T.w*1.5*exp(-dep*.7); vec3 c=ice*L; if(w>0.) c*=.6;
  vec3 sn=vec3(.90,.94,1.)*(uAmbUp.rgb*1.15+uKeyCol.rgb*.42+uFlame.rgb*max(0.,T.y)); c=mix(sn,c,smoothstep(.05,.13,lip)); o=vec4(fogged(c,vP),1.);}` };

// ---------- Image finale
export const down = { vs: VQ, fs: HEAD + `in vec2 vUv; uniform sampler2D uT; uniform float uFirst; out vec4 o; void main(){vec2 e=1./vec2(textureSize(uT,0)); vec3 c=vec3(0.); float w=0.; vec2 P[5]=vec2[5](vec2(0.),vec2(-1.,-1.),vec2(1.,-1.),vec2(-1.,1.),vec2(1.,1.)); for(int i=0;i<5;i++){vec3 s=texture(uT,vUv+P[i]*e).rgb; float k=i==0?4.:1.; if(uFirst>.5){s=min(s,vec3(24.)); float l=max(s.r,max(s.g,s.b)); s*=smoothstep(.55,1.6,l); k/=1.+l*.35;} c+=s*k; w+=k;} o=vec4(c/w,1.);}` };
export const upsm = { vs: VQ, fs: HEAD + `in vec2 vUv; uniform sampler2D uT; uniform float uK; out vec4 o; void main(){vec2 e=1./vec2(textureSize(uT,0)); vec3 c=texture(uT,vUv+vec2(-2.,0.)*e).rgb+texture(uT,vUv+vec2(2.,0.)*e).rgb+texture(uT,vUv+vec2(0.,2.)*e).rgb+texture(uT,vUv+vec2(0.,-2.)*e).rgb+2.*(texture(uT,vUv+vec2(-1.,1.)*e).rgb+texture(uT,vUv+vec2(1.,1.)*e).rgb+texture(uT,vUv+vec2(1.,-1.)*e).rgb+texture(uT,vUv+vec2(-1.,-1.)*e).rgb); o=vec4(c/12.*uK,1.);}` };
export const final = { vs: VQ, fs: HEAD + `in vec2 vUv; uniform sampler2D uT; uniform sampler2D uBloom; uniform sampler2D uFrost; uniform vec4 uGrade; uniform vec4 uFx; uniform vec3 uTint; uniform vec3 uFrostC; out vec4 o; // exposition, saturation, vignette, halo | givre, vitesse, fondu, chaleur
vec3 aces(vec3 x){x*=.62; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=vUv; float fr=0.; vec2 fg=vec2(0.); if(uFx.x>.003){vec2 e=vec2(1.)/vec2(textureSize(uFrost,0)); float f0=texture(uFrost,vec2(u.x,1.-u.y)).r; float th=1.-uFx.x*.85; fr=smoothstep(th,th+.25,f0+.0); fg=vec2(texture(uFrost,vec2(u.x+e.x*2.,1.-u.y)).r-f0,texture(uFrost,vec2(u.x,1.-u.y+e.y*2.)).r-f0); u+=fg*fr*.05;}
  uvec2 r0=pcg(uvec2(gl_FragCoord.xy)+uint(uCam.z*60.)*7919u); vec3 c=texture(uT,u).rgb;
  if(uFx.y>.01){vec2 d=(u-vec2(.5,.60)); float k=smoothstep(.22,.85,length(d*vec2(1.25,1.))); if(k>.001){d*=uFx.y*.034*k; float j=float(r0.y&255u)/255.; vec3 a=c; for(int i=0;i<5;i++) a+=texture(uT,u-d*(float(i)+j)*.25).rgb; c=a/6.;}}
  vec3 b=texture(uBloom,u).rgb; c+=b*uGrade.w; c=mix(c,c*1.06+uFlame.rgb*.012,uFx.w); vec2 q=vUv-.5; float v=1.-uGrade.z*smoothstep(.12,.95,dot(q,q)*2.1); c*=v*uGrade.x;
  float l=dot(c,vec3(.25,.6,.15)); c=mix(vec3(l),c,uGrade.y); c*=uTint; if(fr>0.){vec3 fc=uFrostC*(.42+.9*sat(.5+(fg.x-fg.y)*3.5)); c=mix(c,fc*uGrade.x,fr*.62);} c=aces(c); c=pow(c,vec3(1./2.2)); 
  c+=(float(r0.x&1023u)/1023.-.5)*(1.8/255.+.010*(1.-l)); o=vec4(mix(c,vec3(.012,.020,.045),uFx.z),1.);}` };
export { HEAD, LIGHT, VQ };
