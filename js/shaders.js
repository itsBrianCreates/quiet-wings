// Every material in the painting. They share one light, one shadow map, one sky, and the same air:
// the further off a thing is, the more it dissolves into the wash of the sky behind it.
import * as THREE from 'three';

export const LN = 8, RN = 12; // lamps that can shine at once, rings on the pond
const v3 = (...a) => ({ value: new THREE.Vector3(...a) });
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uDusk: { value: 0 }, uFog: { value: 1 / 140 },
  uPlain: { value: 0 }, // 1 while drawing the little pictures on the building shelf: no shadows, no air
  uSun: { value: new THREE.Vector3(-.52, .62, .46).normalize() },
  uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() },
  uNoise: { value: null }, uBrush: { value: null },
  uClear: { value: 0 }, // 1 while building: grass between the eye and the house stays below the view
  uPart: { value: new THREE.Vector4(0, -999, 0, 2.5) }, // what the grass must not hide, and how wide it opens there
  uPage: { value: new THREE.Vector2(0, 0) }, // the fairy above the sheet: 1 while she is drawn there, and how far she is out of every shadow
  uFly: v3(0, -999, 0), uEye: v3(), // the fairy, and the eye that follows her
  uLitM: v3(1.2, 1.1, .9), uLitA: v3(), uDkA: v3(.3, .3, .4), uDkB: v3(.5, .5, .65),
  uSkyT: v3(), uSkyM: v3(), uSkyL: v3(), uSunC: v3(), uFarC: v3(),
  uLamp: { value: Array.from({ length: LN }, () => new THREE.Vector4()) }, uLampC: { value: Array.from({ length: LN }, () => new THREE.Vector3()) },
  uRip: { value: Array.from({ length: RN }, () => new THREE.Vector4(0, 0, -99, 0)) },
};

const COMMON = /* glsl */`
precision highp float; precision highp int;
uniform float uTime, uWind, uDusk, uFog, uPlain; uniform vec3 uSun, uFly, uEye, uLitM, uLitA, uDkA, uDkB, uSkyT, uSkyM, uSkyL, uSunC, uFarC;
uniform float uClear; uniform vec2 uPage; uniform vec4 uPart, uLamp[${LN}]; uniform vec3 uLampC[${LN}];
uniform highp sampler2D uShadow; uniform sampler2D uNoise, uBrush; uniform mat4 uShadowMat;

vec3 skyCol(vec3 d){
  vec3 c = mix(uSkyL, uSkyM, smoothstep(-.02,.30,d.y)); c = mix(c, uSkyT, smoothstep(.22,.95,d.y));
  float s = max(dot(d,uSun),0.); return mix(c, uSunC, pow(s,5.)*.42+pow(s,40.)*.30);
}
// the air between here and there
vec3 air(vec3 c, vec3 p){
  if(uPlain>.5) return c;
  vec3 v = p-uEye; float d = length(v), f = 1.-exp(-pow(d*uFog,1.4)); v/=d; v.y = max(v.y,0.)*.8+.03;
  return mix(c, skyCol(normalize(v)), min(f,.97));
}
float brushAt(vec3 p){ return mix(.50,1.,smoothstep(6.,80.,distance(p,uEye))); } // broad washes far away, finer marks near by
const vec2 PD[5] = vec2[5](vec2(-.33,.75),vec2(.74,.41),vec2(.55,-.68),vec2(-.72,-.42),vec2(.03,-.02));
float shadowAt(vec3 wp, float r){
#ifdef SHADOW
  return 1.;
#else
  if(uPlain>.5) return 1.;
  vec4 c = uShadowMat*vec4(wp,1.); vec3 s = c.xyz*.5+.5; float k = 1.;
  if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.){ k=0.; for(int i=0;i<5;i++) k += step(s.z-.0010, textureLod(uShadow, s.xy+PD[i]*r, 0.).r); k/=5.; }
#ifndef FAIRY
  vec3 v = uFly-wp; float t = dot(v,uSun); // her own shadow, thrown by the sun, and a fainter one straight below her so you can tell how high she is
  if(t>.3) k *= 1.-.60*smoothstep(.62+.02*t,.12,length(v-uSun*t))*exp(-t*.035);
  if(v.y>.2) k *= 1.-.42*exp(-dot(v.xz,v.xz)/(.35+.05*v.y))*exp(-v.y*.045);
#endif
  return k;
#endif
}
// warm light, blue-violet shade: the whole palette hangs on this one move
vec3 paint(vec3 alb, vec3 N, float sh){
  float lit = smoothstep(-.10,.80,dot(N,uSun))*sh;
  return mix(alb*mix(uDkA,uDkB,.5+.5*N.y), alb*uLitM+uLitA, lit);
}
vec3 lamps(vec3 alb, vec3 p, vec3 N){
  vec3 s = vec3(0.); if(uPlain>.5) return s;
  for(int i=0;i<${LN};i++){ vec4 l=uLamp[i]; if(l.w<=0.) continue; vec3 v=l.xyz-p; float d2=dot(v,v); s += uLampC[i]*l.w/(1.+d2*.085)*(.35+.65*max(dot(N,v)/sqrt(d2+.01),0.)); }
  return (alb+.04)*s;
}
// a leaf or a petal: lit from the front, or glowing with the sun behind it
vec3 leafy(vec3 alb, vec3 N, vec3 p, float sh, float thru){
  if(dot(N,uEye-p)<0.) N=-N;
  vec3 c = paint(alb,N,sh); c += alb*mix(vec3(1.02,.98,.42),vec3(.16,.2,.26),uDusk)*smoothstep(0.,.9,-dot(N,uSun))*sh*thru;
  return c+lamps(alb,p,N);
}
vec3 sway(vec3 p, float h){
  float a = sin(uTime*.62+p.x*.045+p.z*.030)+.45*sin(uTime*1.47+p.z*.07-p.x*.02+1.3);
  return vec3(a,-.010*h*a*a,a*.55)*h*h*.0019*uWind;
}
// everything soft leans out of the way of the fairy, and out from between you and her
vec3 part(vec3 p, float k){
  vec3 a=uEye, b=uPart.xyz, ab=b-a; float t=clamp(dot(p-a,ab)/max(dot(ab,ab),.01),0.,1.); vec3 v=p-(a+ab*t); float d=length(v), r=mix(1.7,uPart.w,t);
  vec2 o=v.xz/max(length(v.xz),.05); return vec3(o.x,-.15,o.y)*smoothstep(r,.0,d)*r*k;
}
`;

const mat = (vs, fs, o = {}) => {
  const { uniforms, defines, ...rest } = o;
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...(uniforms || {}) }, defines: defines || {}, vertexShader: COMMON + vs, fragmentShader: COMMON + fs, side: THREE.DoubleSide, ...rest });
};

// ------------------------------------------------------------------ solid things: bark, stone, toadstools, doors, the fairy
// aK: along, around, kind, glow (below zero: moss)
// kinds: 0 plain, 1 bark, 2 cap, 3 planks, 4 light, 5 gills, 6 glazed, 7 stem (sways), 8 woven, 9 straw, 10 skin
const SOLID_VS = /* glsl */`
attribute vec3 aCol; attribute vec4 aK; varying vec3 vN, vW, vC, vL; varying vec4 vK;
void main(){
#ifdef USE_INSTANCING
  mat4 X=modelMatrix*instanceMatrix;
#else
  mat4 X=modelMatrix;
#endif
  vec4 w=X*vec4(position,1.); vL=position; vN=mat3(X)*normal; vC=aCol; vK=aK;
  if(aK.z>6.5&&aK.z<7.5) w.xyz+=sway(w.xyz,aK.x);
  vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;
const SOLID_FS = /* glsl */`
varying vec3 vN, vW, vC, vL; varying vec4 vK; uniform float uTex, uFine;
void main(){
#ifdef SHADOW
  gl_FragColor=vec4(1.);
#else
  vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(uEye-vW), b=abs(N); b/=b.x+b.y+b.z;
  vec4 nz = texture2D(uNoise,vL.zy*uTex)*b.x+texture2D(uNoise,vL.xz*uTex)*b.y+texture2D(uNoise,vL.xy*uTex)*b.z;
  if(vK.z>6.5&&vK.z<7.5&&uPlain<.5){ vec3 ab=uPart.xyz-uEye, q=vW-uEye; float s=clamp(dot(q,ab)/max(dot(ab,ab),.01),0.,1.); if(nz.a*.7+nz.g*.3<smoothstep(1.9,.7,length(q-ab*s))*step(s,.93)) discard; } // a stem dissolves rather than stand between you and her
  float k=vK.z, glow=max(vK.w,0.), moss=max(-vK.w,0.), rough=.45, shine=0.; vec3 alb=vC;
  if(k<.5||k>6.5&&k<7.5) alb*=.82+.38*(nz.b*.55+nz.a*.45);
  else if(k>9.5){ alb*=.90+.21*(nz.b*.55+nz.a*.45); rough=.16; }
  else if(k<1.5){
    vec4 s=texture2D(uNoise,vec2(vK.x*.013+nz.r*.06,vK.y)), s2=texture2D(uNoise,vec2(vK.x*.030+.3,vK.y*2.+nz.r*.10));
    float f=clamp(s.b*.62+s2.b*.42-.03,0.,1.);
    alb=mix(vC*vec3(.34,.27,.33),vC,smoothstep(.30,.50,f)); alb=mix(alb,vC*1.42+vec3(.07,.045,.02),smoothstep(.55,.74,f)); alb=mix(alb,vec3(.50,.50,.58)*(.6+.6*vC.r),smoothstep(.56,.78,nz.r)*.34);
    N=normalize(N+(vec3(s.b,s2.r,s2.b)-.5)*.75); rough=.2;
  } else if(k<2.5){ float s=texture2D(uNoise,vec2(vK.x*.35,vK.y)).b; alb*=.84+.32*(s*.5+nz.a*.5); alb=mix(alb,alb*vec3(1.10,.92,.80)+.03,smoothstep(.5,.75,nz.r)*.5); shine=.26; rough=.25; }
  else if(k<3.5){ float s=texture2D(uNoise,vec2(vK.x*.30,vK.y*.42)).b, l=abs(fract(vK.y/.40)-.5)*2.; alb*=.76+.48*s; alb*=1.-.55*smoothstep(.84,.97,l); }
  else if(k<4.5){ float s=nz.a; vec3 c=vC*(.80+.34*s)*mix(.86,1.16,uDusk); gl_FragColor=vec4(air(c,vW),uFine); return; }
  else if(k<5.5){ float s=abs(fract(vK.y)-.5)*2.; alb*=mix(.60,1.08,smoothstep(.15,.75,s)); rough=.1; }
  else if(k<6.5){ alb*=.93+.12*nz.a; shine=.60; rough=.08; }
  else if(k<8.5){ vec2 q=vec2(vK.y,vK.x); float r=step(.5,fract(q.y*.5)), x=abs(fract(q.x+r*.5)-.5)*2., y=abs(fract(q.y)-.5)*2.; alb*=(.52+.62*sqrt(max(0.,1.-x*x))*sqrt(max(0.,1.-y*y*.9)))*(.86+.3*nz.b); }
  else { float s=texture2D(uNoise,vec2(vK.x*.10,vK.y*1.3)).b, r=fract(vK.x); alb*=(.60+.75*s)*mix(.62,1.08,smoothstep(0.,.35,r)); }
  if(moss>0.) alb=mix(alb,mix(vec3(.24,.33,.13),vec3(.56,.60,.22),nz.a),moss*smoothstep(.40,.60,nz.r+N.y*.38-.06));
  N=normalize(N+(vec3(nz.r,nz.a,nz.b)-.5)*rough);
  float sh=shadowAt(vW+N*.35*uFine+(nz.rab-.5)*.35*uFine,.0009);
#ifdef FAIRY
  sh=mix(sh,1.,uPage.y);
#endif
  vec3 c=paint(alb,N,sh);
  if(k>9.5) c=mix(alb*mix(mix(uDkA,uDkB,.5+.5*N.y),uLitM*.94,.80),alb*uLitM+uLitA,smoothstep(-.35,.80,dot(N,uSun))*sh); // light finds its way under a chin, so a face is never lost in its own shade
  c+=lamps(alb,vW,N);
  c+=shine*vec3(1.,.96,.86)*uLitM*.5*pow(max(dot(N,normalize(V+uSun)),0.),22.)*(.3+.7*sh);
  c+=alb*glow*mix(.35,1.25,uDusk);
  c*=1.-.26*smoothstep(.55,1.,1.-abs(dot(N,V)));          // pigment gathers along the edge of a form
#ifdef FAIRY
  c=mix(c,alb*1.02,.24); c+=vec3(.10,.08,.04)*smoothstep(.45,1.,1.-abs(dot(N,V))); // a little light of her own
  gl_FragColor=vec4(c,mix(.02,1.,uPage.x));
#else
  c=air(c,vW); if(uPlain<.5) c=mix(c,skyCol(normalize(vW-uEye)),smoothstep(78.,140.,vW.y+(nz.r-.5)*30.)); // tree tops are lost in the light
  gl_FragColor=vec4(c,brushAt(vW)*uFine);
#endif
#endif
}`;
export const solidMat = (o = {}) => mat(SOLID_VS, SOLID_FS, { uniforms: { uTex: { value: o.tex ?? .055 }, uFine: { value: o.fine ?? 1 } }, defines: o.fairy ? { FAIRY: 1 } : {} });
export const solidShadowMat = () => mat(SOLID_VS, SOLID_FS, { uniforms: { uTex: { value: 1 }, uFine: { value: 1 } }, defines: { SHADOW: 1 } });

// ------------------------------------------------------------------ ground
export const groundMat = () => mat(/* glsl */`
attribute vec4 aW; varying vec3 vN, vW; varying vec4 vA; // how much of each land; height over the pond
void main(){ vN=normal; vW=position; vA=aW; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, /* glsl */`
varying vec3 vN, vW; varying vec4 vA;
vec3 wash(vec3 a, vec3 b, vec3 c, vec4 n, vec4 m){ vec3 x=mix(a,b,smoothstep(.32,.66,n.r)); return mix(x,c,smoothstep(.54,.76,m.a*.6+m.r*.4)*.7); }
void main(){
  vec4 n=texture2D(uNoise,vW.xz*.011), m=texture2D(uNoise,vW.xz*vec2(.041,.033)+.4), f=texture2D(uNoise,vW.xz*.16+.2);
  vec3 w=vA.xyz+(vec3(n.r,m.r,m.a)-.5)*.5; w=max(w,0.); w=w*w*w; w/=w.x+w.y+w.z+1e-4;
  vec3 c=wash(vec3(.43,.36,.20),vec3(.46,.51,.21),vec3(.66,.50,.26),n,m)*w.x+wash(vec3(.20,.25,.27),vec3(.25,.38,.29),vec3(.42,.36,.42),n,m)*w.y+wash(vec3(.34,.43,.17),vec3(.52,.57,.23),vec3(.64,.56,.28),n,m)*w.z;
  c=mix(c,mix(vec3(.50,.43,.29),vec3(.70,.62,.44),m.a),smoothstep(2.6,.6,vA.w+(m.r-.5)*2.4)); // the shore
  c=mix(c,vec3(.20,.27,.24),smoothstep(-.2,-2.5,vA.w));
  c*=.80+.36*(f.b*.5+f.a*.5); vec3 N=normalize(normalize(vN)+(f.rab-.5)*.42);
  float sh=shadowAt(vW+vec3(f.r-.5,.12,f.a-.5)*vec3(1.4,1.,1.4),.0011);
  gl_FragColor=vec4(air(paint(c,N,sh)+lamps(c,vW,N),vW),brushAt(vW));
}`);

// ------------------------------------------------------------------ brush strokes laid on surfaces
export const strokeMat = (far = 400, fine = 1) => mat(/* glsl */`
attribute vec3 iP,iN,iT,iC; attribute vec4 iS, iM; uniform float uFarD; // iS: w,h,brush,seed  iM: billboard, height (sway), glow, -
varying vec2 vUv; varying vec3 vC, vS; varying float vB;
void main(){
  vec3 P=(modelMatrix*vec4(iP,1.)).xyz, N=mat3(modelMatrix)*iN, T=mat3(modelMatrix)*iT; vec2 sz=iS.xy*length(modelMatrix[1].xyz); N=normalize(N); T=normalize(T);
  float dd=distance(P,uEye); sz*=smoothstep(uFarD,uFarD*.75,distance(P.xz,uEye.xz)*(.85+.3*iS.w)); if(uPlain<.5) sz*=mix(.42,1.,smoothstep(5.,42.,dd)); P+=sway(P,iM.y); vec3 W; vS=vec3(position.xy*sz*.9+iS.w*37.,smoothstep(70.,14.,dd));
  if(iM.x>.5){ vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float a=iS.w*6.283; W=P+(cos(a)*r+sin(a)*u)*position.x*sz.x+(-sin(a)*r+cos(a)*u)*position.y*sz.y; }
  else { vec3 B=normalize(cross(N,T)); vec2 q=position.xy*sz; W=P+T*q.x+B*q.y+N*(sz.y*(.05+.10*iS.w)-dot(q,q)*.16/max(sz.x,.02)); }
  float j=fract(iS.w*17.3); vec3 n=normalize(N+(vec3(j,fract(j*7.),fract(j*13.))-.5)*.34);
  vC=paint(iC,n,shadowAt(P+N*.3,.0010))+lamps(iC,P,n)+iC*iM.z*mix(.35,1.25,uDusk); vC=air(vC,P); vB=brushAt(P);
  vUv=(position.xy+.5)*.5*.985+.0037+vec2(mod(iS.z,2.),floor(iS.z*.5))*.5; gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);
}`, /* glsl */`
varying vec2 vUv; varying vec3 vC, vS; varying float vB; uniform float uFine;
void main(){ vec4 b=texture2D(uBrush,vUv), n=texture2D(uNoise,vS.xy*.19); float e=b.r-.5-vS.z*.62*smoothstep(.36,.62,n.r*.55+n.a*.45), a=e/max(fwidth(e),.001)+.5; if(a<.05) discard; gl_FragColor=vec4(vC*(.82+.38*b.g),clamp(a,0.,1.)); }`, { alphaToCoverage: true, uniforms: { uFarD: { value: far }, uFine: { value: fine } } });

// ------------------------------------------------------------------ grass, many times taller than she is
const GRASS_VS = /* glsl */`
attribute vec3 iP,iC; attribute vec4 iA; attribute float iW; uniform float uFarD; varying vec3 vC; varying vec3 vQ; varying float vB;
void main(){
  float t=position.y, x=position.x, h=iA.y; h*=smoothstep(uFarD,uFarD*.78,distance(iP.xz,uEye.xz)*(.9+.2*iA.w));
#ifndef SHADOW
  if(uClear>.001){ vec2 e=uPart.xz-uEye.xz, q=iP.xz-uEye.xz; float l2=max(dot(e,e),.01), k=dot(q,e)/l2, side=abs(q.x*e.y-q.y*e.x)/sqrt(l2), w=mix(6.,14.,clamp(k,0.,1.)), m=smoothstep(w+3.,w,side)*smoothstep(1.02,.9,k)*smoothstep(-8.,-3.,k*sqrt(l2)); float top=max(mix(uEye.y,uPart.y,clamp(k,0.,1.))-iP.y,0.)*.22+.4; h=mix(h,min(h,top),m*uClear); }
#endif
  vec3 d=vec3(cos(iA.x),0.,sin(iA.x)); float gust=sin(uTime*.8+iP.x*.07+iP.z*.05)+.6*sin(uTime*1.7+iP.x*.13+iA.w*6.), b=iA.z+gust*.045*uWind;
  vec3 p=iP+vec3(0.,h*(t-.42*abs(b)*t*t),0.)+d*h*b*t*t*.95, tg=normalize(vec3(0.,1.-.84*abs(b)*t,0.)+d*b*t*1.9);
#ifndef SHADOW
  { // the whole blade leans aside, so it never kinks; one right by your eye lies low
    float dy=clamp(mix(uEye.y,uPart.y,clamp(dot(iP.xz-uEye.xz,uPart.xz-uEye.xz)/max(dot(uPart.xz-uEye.xz,uPart.xz-uEye.xz),.01),0.,1.))-iP.y,h*.25,max(h*.25,h*.9)), u=dy/max(h,.01);
    vec3 o=part(vec3(iP.x+d.x*h*b*u*u*.9,iP.y+dy,iP.z+d.z*h*b*u*u*.9),1.); float e=min(t/max(u,.05),1.7); p+=vec3(o.x,-abs(o.x+o.z)*.12,o.z)*e*min(1.,h*.2); p.y=mix(iP.y+(p.y-iP.y)*.25,p.y,smoothstep(.8,2.6,distance(iP.xz+d.xz*h*b*.3,uEye.xz)));
  }
#endif
  vec3 s=vec3(-d.z,0.,d.x), vd=normalize(uEye-p), sf=cross(tg,vd); s=normalize(mix(s*sign(dot(s,sf)+.001),normalize(sf+1e-4),.45));
  vec3 N=normalize(cross(s,tg)); if(dot(N,vd)<0.) N=-N; float thin=1.; { vec3 ab=uPart.xyz-uEye, q=p-uEye; float k=clamp(dot(q,ab)/max(dot(ab,ab),.01),0.,1.); thin=mix(.10,1.,smoothstep(.5,2.3,length(q-ab*k)+k*.4))*mix(.05,1.,smoothstep(1.2,6.5,length(q))); } p+=s*x*iW*thin*(1.-pow(t,2.2))*(.50+.50*smoothstep(0.,.3,t))*step(.02,h); p-=N*abs(x)*iW*.35*(1.-t); N=normalize(N+s*x*.55);
#ifndef SHADOW
  float sh=shadowAt(p+uSun*.5,.0009); vec3 alb=iC*mix(.62,1.12,smoothstep(0.,.8,t)); alb=mix(alb,vec3(.80,.74,.36),smoothstep(.62,1.,t)*(.25+.4*fract(iA.w*13.)));
  vec3 c=leafy(alb,N,p,sh,1.); c*=mix(.52,1.,smoothstep(0.,.42,t)); vC=air(c,p); vB=brushAt(p);
#endif
  vQ=vec3(x,t,iA.w); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const GRASS_FS = /* glsl */`
varying vec3 vC; varying vec3 vQ; varying float vB;
void main(){
#ifdef SHADOW
  gl_FragColor=vec4(1.);
#else
  float s=texture2D(uNoise,vec2(vQ.y*.5+vQ.z*3.,vQ.x*.10+vQ.z*7.)).b; vec3 c=vC*(.80+.40*s); c*=1.+.20*smoothstep(.16,.02,abs(vQ.x))-.10*smoothstep(.75,1.,abs(vQ.x)); gl_FragColor=vec4(c,vB*.8);
#endif
}`;
export const grassMat = far => mat(GRASS_VS, GRASS_FS, { uniforms: { uFarD: { value: far } } });
export const grassShadowMat = () => mat(GRASS_VS, GRASS_FS, { uniforms: { uFarD: { value: 9999 } }, defines: { SHADOW: 1 } });

// ------------------------------------------------------------------ leaves and petals
// iS: length, half width, curl, shape (0 leaf, 1 petal, 2 blade, 3 lobed)   iM: height (sway), seed, cup, light through
const LEAF_VS = /* glsl */`
attribute vec3 iP,iD,iN,iC,iE; attribute vec4 iS,iM; uniform float uFarD; varying vec3 vC; varying vec4 vQ; varying float vB;
void main(){
  float t=position.y, x=position.x, sc=length(modelMatrix[1].xyz), L=iS.x*sc, w; vec3 P=(modelMatrix*vec4(iP,1.)).xyz; L*=smoothstep(uFarD,uFarD*.8,distance(P.xz,uEye.xz)*(.9+.2*iM.y));
#if !defined(SHADOW)&&!defined(STILL)
  { vec3 ab=uPart.xyz-uEye, q=P+normalize(mat3(modelMatrix)*iD)*L*.5-uEye; float k=clamp(dot(q,ab)/max(dot(ab,ab),.01),0.,1.), r=L*.5; L*=mix(smoothstep(.2,1.6,length(q)-r*.7),smoothstep(mix(1.,5.,k),mix(4.,8.,k),length(q-ab*k)-r*.6),uClear*step(k,.9)); }
#endif
  float W=iS.y*sc*step(.01,L);
  if(iS.w<.5) w=pow(max(sin(3.1416*pow(t,.78)),0.),.85); else if(iS.w<1.5) w=pow(t+.02,.62)*sqrt(max(1.-pow(t,4.),0.))*1.18; else if(iS.w<2.5) w=pow(max(sin(3.1416*pow(t+.01,.55)),0.),.7); else w=pow(max(sin(3.1416*pow(t,.86)),0.),.7)*(.60+.40*pow(abs(cos(t*3.1416*3.6)),.6))+.03;
  vec3 D=normalize(mat3(modelMatrix)*iD), N=normalize(mat3(modelMatrix)*iN); N=normalize(N-D*dot(N,D)); vec3 S=cross(D,N); float cl=iS.z+sin(uTime*1.1+iM.y*40.+P.x*.2)*.05*uWind;
  vec3 p=P+D*L*t*(1.-.22*cl*cl*t)+N*(L*cl*t*t*.5+abs(x)*w*W*iM.z)+S*x*w*W; vec3 n=normalize(N-D*cl*t*.9-S*x*iM.z*.8);
  p+=sway(P,iM.x);
#ifndef SHADOW
#ifndef STILL
  p+=part(p,.55);
#endif
  float sh=shadowAt(p+uSun*.55*min(1.,L*.3),.0009); vec3 alb=mix(iC,iE,smoothstep(.05,.95,t)); vC=air(leafy(alb,n,p,sh,iM.w),p); vB=brushAt(p);
#endif
  vQ=vec4(x,t,iM.y,iS.w); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const LEAF_FS = /* glsl */`
varying vec3 vC; varying vec4 vQ; varying float vB; uniform float uFine;
void main(){
#ifdef SHADOW
  gl_FragColor=vec4(1.);
#else
  float x=abs(vQ.x), leaf=vQ.w<.5||vQ.w>2.5?1.:.35, s=texture2D(uNoise,vec2(vQ.y*.6+vQ.z*5.,vQ.x*.13+vQ.z*9.)).b, v=abs(fract(vQ.y*6.5-x*1.3)-.5)*2.;
  vec3 c=vC*(.80+.40*s); c*=1.+leaf*(.22*smoothstep(.12,.02,x)-.13*smoothstep(.80,.98,v)*smoothstep(1.,.6,x)); c*=1.-.14*smoothstep(.75,1.,x); gl_FragColor=vec4(c,vB*.8*uFine);
#endif
}`;
export const leafMat = (far = 400, fine = 1, still) => mat(LEAF_VS, LEAF_FS, { uniforms: { uFarD: { value: far }, uFine: { value: fine } }, defines: still ? { STILL: 1 } : {} });
export const leafShadowMat = () => mat(LEAF_VS, LEAF_FS, { uniforms: { uFarD: { value: 9999 }, uFine: { value: 1 } }, defines: { SHADOW: 1 } });

// ------------------------------------------------------------------ wings: a thin wash, a few drawn veins
export const wingMat = (a, b, c) => mat(/* glsl */`
attribute vec2 aUv; varying vec2 vU; varying vec3 vN, vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vU=aUv; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`, /* glsl */`
varying vec2 vU; varying vec3 vN, vW; uniform vec3 uA, uB, uC;
void main(){
  vec3 N=normalize(vN), V=normalize(uEye-vW); float f=abs(dot(N,V)), x=vU.x, t=vU.y, n=texture2D(uNoise,vU*vec2(.3,.4)+.2).a, w=(n-.5)*.16;
  float vein=0.; for(int i=0;i<4;i++){ float k=-.66+.44*float(i); vein=max(vein,smoothstep(.055,.012,abs(x-k*sqrt(t)*1.05+w*.5))); } vein*=smoothstep(1.,.75,t);
  float rim=max(smoothstep(.80,.97,abs(x)),smoothstep(.93,.99,t));
  vec3 c=mix(uA,uB,smoothstep(.05,.75,t+w)); c=mix(c,uC,smoothstep(.55,1.,t+(1.-f)*.5+w)); c*=mix(.92,1.12,n)*mix(vec3(1.),vec3(.78,.84,1.),uDusk*.5);
  c+=vec3(.20,.18,.10)*smoothstep(0.,1.,abs(dot(N,uSun))); c=mix(c,uB*.52,max(vein*.55,rim*.60));
  gl_FragColor=vec4(min(c,1.),mix(.46+.22*n,.92,max(vein*.7,rim)));
}`, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: .1, uniforms: { uA: { value: new THREE.Vector3(...a) }, uB: { value: new THREE.Vector3(...b) }, uC: { value: new THREE.Vector3(...c) } }, defines: { FAIRY: 1 } });

// ------------------------------------------------------------------ the pond
const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const waterMat = run => mat(/* glsl */`attribute float aD; attribute vec3 aQ; varying vec3 vW, vQ; varying float vD; void main(){ vW=position; vD=aD; vQ=aQ; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, /* glsl */`
uniform vec4 uRip[${RN}]; varying vec3 vW, vQ; varying float vD;
void main(){
  float t=uTime, dr=.5*sin(vW.x*.05+vW.z*.03+t*.05)+.5*sin(vW.z*.07-vW.x*.02-t*.04); vec2 q=vec2(vW.x*.016+dr*.05,vW.z*.030+dr*.07);
#ifdef STREAM
  q=vec2(vQ.x*.020-t*.045,vQ.y*.036); dr=t*1.2;
#else
  dr=0.;
#endif
  float s1=texture2D(uNoise,q+vec2(t*.004,0.)).b, s2=texture2D(uNoise,q*vec2(1.9,1.7)+vec2(.37-t*.006-dr*.02,.21)).b, s3=texture2D(uNoise,q*vec2(.8,3.1)+vec2(.11+t*.003,.55)).b, big=texture2D(uNoise,vW.xz*.009).r;
  vec3 N=vec3((s1-.5)*.34+(s2-.5)*.2,1.,(s2-.5)*.34); float ring=0.;
  for(int i=0;i<${RN};i++){ vec4 r=uRip[i]; float age=t-r.z; if(r.w<=0.||age>4.5) continue; vec2 dv=vW.xz-r.xy; float d=length(dv), x=d-age*2.4; if(abs(x)>1.6) continue; float a=atan(dv.y,dv.x)/6.28318;
    x+=(texture2D(uNoise,vec2(a*2.+r.z,r.z*.37)).b-.5)*.5*smoothstep(.3,2.,d); float w=(exp(-x*x*22.)+.5*exp(-pow(x+.8,2.)*30.)*step(.6,age))*exp(-age*.95)*r.w, h=texture2D(uNoise,vec2(a*3.+r.z*.7,x*.2)).b; ring=max(ring,smoothstep(.34,.62,w*(.7+.7*h))); }
  N=normalize(N); vec3 V=normalize(uEye-vW), R=reflect(-V,normalize(vec3(N.x*.5,1.,N.z*.5))); R.y=abs(R.y); float fr=pow(1.-max(dot(V,N),0.),2.6);
  vec3 deep=mix(vec3(.035,.20,.22),vec3(.10,.38,.36),smoothstep(.25,.75,big*.6+s1*.4))*mix(1.,.42,uDusk), pale=mix(vec3(.46,.72,.66),vec3(.24,.34,.44),uDusk); deep=mix(vec3(.30,.44,.32)*mix(1.,.5,uDusk),deep,smoothstep(.2,3.2,vD));
  vec3 c=mix(deep,skyCol(R),clamp(fr*.85+.10,0.,.8)); float sh=shadowAt(vW+vec3(s1-.5,0.,s2-.5)*1.5,.0014); c*=mix(vec3(.66,.76,.84),vec3(1.04),sh);
  c=mix(c,pale*mix(.8,1.05,sh),smoothstep(.60,.74,s1*.55+s3*.45)*.42); c*=1.-vec3(.42,.25,.20)*smoothstep(.42,.30,s2*.5+s3*.5)*.55; c=mix(c,vec3(.90,.96,.90)*mix(1.,.55,uDusk),smoothstep(.70,.80,s2*.6+s1*.4)*(.25+.4*sh));
  c=mix(c,vec3(.93,.97,.92)*mix(1.,.65,uDusk),ring*.85); c=mix(c,pale*1.12,smoothstep(.55,.0,vD+(s2-.5)*.8)*.45); c+=lamps(vec3(.3),vW,N); float al=smoothstep(-.05,.35,vD+(s3-.5)*.3)*mix(.72,.97,smoothstep(.2,2.5,vD));
#ifdef STREAM
  float rush=texture2D(uNoise,vec2(vQ.x*.030-t*.17,vQ.y*.07+.4)).b, fo=smoothstep(.66-.50*vQ.z,.84-.44*vQ.z,rush*.62+s3*.38)*smoothstep(.02,.25,vQ.z); c=mix(c,vec3(.95,.97,.93)*mix(1.,.62,uDusk)*mix(.84,1.,sh),fo*.94); al=max(al*smoothstep(-.1,.3,vD),fo*smoothstep(-.6,.1,vD)); al*=smoothstep(22.,31.,length(vW.xz));
#endif
  gl_FragColor=vec4(air(c,vW),al);
}`, { ...over, defines: run ? { STREAM: 1 } : {} });

// ------------------------------------------------------------------ sky, with the hazy shapes of a world far too big to reach
export const skyMat = () => mat(/* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*viewMatrix*vec4(uEye+position*800.,1.); gl_Position=p; }`, /* glsl */`
varying vec3 vD; vec4 N(vec2 p){ return textureLod(uNoise,p,0.); }
void main(){
  vec3 d=normalize(vD), c=skyCol(d); float a=atan(d.z,d.x)/6.28318; vec2 q=d.xz/(max(d.y,0.)+.32);
  float cl=N(q*.10+uTime*.0005).r*.62+N(q*vec2(.10,.23)+.3).b*.38, cm=smoothstep(.50,.72,cl)*smoothstep(.04,.34,d.y); c=mix(c,mix(uSkyL,vec3(1.,.985,.95)*mix(1.,.5,uDusk),.6),cm*.62); c=mix(c,uSkyT*.94,smoothstep(.46,.30,cl)*smoothstep(.1,.5,d.y)*.35);
  for(int i=0;i<3;i++){ float f=float(i), h=.30-.085*f+(N(vec2(a*3.,.13+f*.29)).r-.5)*.34+(N(vec2(a*11.,.4+f*.2)).a-.5)*.09, m=smoothstep(h+.012,h-.02,d.y+(N(vec2(a*40.,d.y*2.)).a-.5)*.03); vec3 k=mix(skyCol(normalize(vec3(d.x,.03,d.z))),uFarC,.10+.10*f+.05*(N(vec2(a*9.,d.y*.8)).b-.5)); c=mix(c,k,m*smoothstep(-.10,.10+.03*f,d.y)); }
  float st=step(.9965,fract(sin(dot(floor(q*55.),vec2(12.99,78.23)))*43758.5)); vec2 g=fract(q*55.)-.5; c+=vec3(.85,.88,.8)*st*smoothstep(.32,.0,length(g))*uDusk*smoothstep(.25,.6,d.y)*(1.-cm);
  gl_FragColor=vec4(c,1.);
}`, { side: THREE.BackSide, depthWrite: false });

// ------------------------------------------------------------------ light: motes in the air, sunbeams, sparkles
const add = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export const moteMat = () => mat(/* glsl */`attribute vec4 iR; uniform vec3 uMote; uniform float uGlowy; varying vec2 vQ; varying vec4 vC;
void main(){ float L=64.; vec3 o=iR.xyz*L+vec3(sin(uTime*.13+iR.w*20.)*4.+uTime*.35,uTime*.22*(iR.w-.35)+sin(uTime*.3+iR.w*50.)*1.5,cos(uTime*.11+iR.w*31.)*4.); vec3 p=uEye+mod(o-uEye,L)-L*.5; float d=distance(p,uEye), big=mix(.05,.10,iR.w)*mix(1.,1.7,uGlowy);
  float bl=mix(.55+.45*sin(uTime*.9+iR.w*60.),pow(.5+.5*sin(uTime*(.7+iR.w)+iR.w*90.),3.),uGlowy); vC=vec4(uMote,bl*smoothstep(1.5,5.,d)*smoothstep(L*.5,L*.3,d)*mix(.55,1.,uGlowy)); vQ=position.xy*2.;
  vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); gl_Position=projectionMatrix*viewMatrix*vec4(p+(r*position.x+u*position.y)*big*4.,1.); }`,
/* glsl */`varying vec2 vQ; varying vec4 vC; void main(){ float d=length(vQ), a=smoothstep(.42,.22,d)+.40*exp(-d*d*4.)*smoothstep(1.,.6,d); gl_FragColor=vec4(vC.rgb,vC.a*a); }`, { ...add, uniforms: { uMote: v3(1, .9, .6), uGlowy: { value: 0 } } });
export const sparkMat = () => mat(/* glsl */`attribute vec4 iP, iC; varying vec2 vQ; varying vec4 vC; void main(){ vQ=position.xy*2.; vC=iC; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float e=distance(iP.xyz,uEye); vC.a*=smoothstep(.8,4.5,e); gl_Position=projectionMatrix*viewMatrix*vec4(iP.xyz+(r*position.x+u*position.y)*iP.w*mix(.35,1.,smoothstep(1.,7.,e)),1.); }`,
/* glsl */`varying vec2 vQ; varying vec4 vC; void main(){ float d=length(vQ), a=smoothstep(.40,.16,d)+.45*exp(-d*d*4.5)*smoothstep(1.,.6,d); gl_FragColor=vec4(vC.rgb,min(1.,a)*vC.a); }`, add);
export const beamMat = () => mat(/* glsl */`attribute vec4 iP; attribute vec2 iB; varying vec2 vQ; varying float vA, vS; uniform float uBeam;
void main(){ vec3 b=iP.xyz, p=b+uSun*position.y*iB.x, s=normalize(cross(uSun,uEye-p)); p+=s*position.x*iP.w*(1.+.6*position.y); vQ=vec2(position.x*2.,position.y); vS=iB.y; vA=uBeam*smoothstep(4.,26.,length(cross(uEye-b,uSun)))*(.7+.3*sin(uTime*.21+iB.y*40.)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); vA*=exp(-distance(p,uEye)*.006); }`,
/* glsl */`varying vec2 vQ; varying float vA, vS; void main(){ float n=textureLod(uNoise,vec2(vQ.y*.10+vS,vQ.x*.12+vS*7.+uTime*.002),0.).b; float a=smoothstep(1.,.25,abs(vQ.x))*smoothstep(.36,.66,n)*smoothstep(0.,.12,vQ.y)*smoothstep(1.,.55,vQ.y); gl_FragColor=vec4(uSunC,a*vA*.20); }`, { ...add, uniforms: { uBeam: { value: 1 } } });
// puffs of chimney smoke, and seeds let go by a dandelion
export const puffMat = () => mat(/* glsl */`attribute float iK; varying vec2 vUv; varying float vA; varying vec3 vC;
void main(){ float t=fract(uTime*.085+iK), s=mix(.35,1.9,t); vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz, p=o+vec3(sin(t*5.+iK*9.)*.5*t+t*t*2.6,t*7.,cos(t*4.+iK*7.)*.4*t+t*t*1.4); vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); float a=iK*30.+t; vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy;
  vUv=(position.xy+.5)*.5*.98+vec2(.005,.505); vA=smoothstep(0.,.12,t)*smoothstep(1.,.35,t)*.62*length(modelMatrix[1].xyz); vC=air(mix(vec3(.93,.92,.90),vec3(.42,.46,.60),uDusk),p); gl_Position=projectionMatrix*viewMatrix*vec4(p+(r*q.x+u*q.y)*s*1.6,1.); }`,
/* glsl */`varying vec2 vUv; varying float vA; varying vec3 vC; void main(){ vec4 b=texture2D(uBrush,vUv); gl_FragColor=vec4(vC*(.86+.28*b.g),b.r*vA); }`, over);
// a soft shade on the ground under an animal
export const shadeMat = () => mat(`varying vec2 vQ; varying float vF; void main(){ vQ=position.xz; vec4 w=modelMatrix*vec4(position,1.); vF=exp(-distance(w.xyz,uEye)*.012); gl_Position=projectionMatrix*viewMatrix*w; gl_Position.z-=.0004*gl_Position.w; }`, `varying vec2 vQ; varying float vF; void main(){ float n=texture2D(uNoise,vQ*.3).a; gl_FragColor=vec4(uDkA*.35,smoothstep(1.,.25,length(vQ)+(n-.5)*.3)*.55*vF); }`, over);
// a sheet of paper with somebody's painting on it: never blurred by the brush, a little darker in the evening
export const sheetMat = map => mat(`varying vec2 vUv; varying vec3 vW, vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`, `uniform sampler2D uMap; varying vec2 vUv; varying vec3 vW, vN; void main(){ vec3 c=texture2D(uMap,vUv).rgb; if(!gl_FrontFacing) c=vec3(.93,.89,.80); c*=mix(vec3(1.),vec3(.80,.80,.90),uDusk)*(.94+.06*shadowAt(vW+normalize(vN)*.2,.0012)); gl_FragColor=vec4(air(c,vW),.02); }`, { uniforms: { uMap: { value: map } } });
// a pot of fairy dust, being stirred
export const potMat = map => mat(`varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`, `uniform sampler2D uMap; uniform float uGlow; varying vec2 vUv; varying vec3 vW; void main(){ vec2 q=vUv*2.-1.; float r=length(q); vec3 c=texture2D(uMap,vUv).rgb; vec4 n=texture2D(uNoise,vUv*.9+uTime*.01); c*=.90+.22*n.b; float s=step(.955,fract(sin(dot(floor(vUv*46.),vec2(12.99,78.23)))*43758.5+uTime*.35)); vec2 g=fract(vUv*46.)-.5; c+=s*smoothstep(.34,.0,length(g))*uGlow*vec3(1.,.96,.86); c*=mix(1.,.62,smoothstep(.82,1.,r)); c+=.10*smoothstep(.10,.0,abs(r-.90))*vec3(1.); gl_FragColor=vec4(air(c*mix(1.02,.98,uDusk),vW),.05); }`, { uniforms: { uMap: { value: map }, uGlow: { value: 0 } } });
// Lifted off her picture and drawn above the sheet, she needs a true edge: there the alpha is how much of her covers the paper, not the size of the brush.
export const lifted = (on, wings, dust) => {
  U.uPage.value.x = on ? 1 : 0; for (const m of wings) { m.blendSrcAlpha = on ? THREE.OneFactor : THREE.ZeroFactor; m.blendDstAlpha = on ? THREE.OneMinusSrcAlphaFactor : THREE.ConstantAlphaFactor; }
  dust.blendDst = on ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; dust.blendSrcAlpha = on ? THREE.OneFactor : THREE.ZeroFactor; dust.blendDstAlpha = on ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor;
};
