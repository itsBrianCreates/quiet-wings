// Turns the rendered world into a painting, the same way as Quiet Pines:
//   scene -> structure tensor -> anisotropic Kuwahara (wet brushwork) -> pigment and paper
// The alpha of the scene is the size of the brush: broad for far washes, very fine for the fairy.
import * as THREE from 'three';
import { U } from './shaders.js';

const QUAD_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const quadGeo = new THREE.PlaneGeometry(2, 2), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
class Pass {
  constructor(fs, uniforms) {
    this.m = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false });
    const mesh = new THREE.Mesh(quadGeo, this.m); mesh.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(mesh); this.u = uniforms;
  }
  go(r, target) { r.setRenderTarget(target); r.render(this.s, quadCam); }
}

export class Painter {
  constructor(renderer) {
    this.r = renderer; const v2 = () => ({ value: new THREE.Vector2() });
    this.tensor = new Pass(/* glsl */`uniform sampler2D t; uniform vec2 px; vec3 s(float x,float y){ return texture2D(t,vUv+px*vec2(x,y)).rgb; }
      void main(){ vec3 a=s(-1.,-1.),b=s(0.,-1.),c=s(1.,-1.),d=s(-1.,0.),e=s(1.,0.),f=s(-1.,1.),g=s(0.,1.),h=s(1.,1.); vec3 gx=(c+2.*e+h-a-2.*d-f)*.25, gy=(f+2.*g+h-a-2.*b-c)*.25; gl_FragColor=vec4(dot(gx,gx),dot(gy,gy),dot(gx,gy),1.); }`, { t: { value: null }, px: v2() });
    this.blur = new Pass(/* glsl */`uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=vec4(0.); float w=0.; for(int i=-4;i<=4;i++){ float k=exp(-float(i*i)/9.); c+=texture2D(t,vUv+px*float(i))*k; w+=k; } gl_FragColor=c/w; }`, { t: { value: null }, px: v2() });
    this.kuwa = new Pass(/* glsl */`uniform sampler2D t, ten; uniform vec2 px; uniform float uR;
      void main(){
        vec4 src=texture2D(t,vUv); vec3 g=texture2D(ten,vUv).xyz;
        if(g.x+g.y<.00002||src.a<.08){ gl_FragColor=src; return; }
        float q=sqrt(max(0.,(g.x-g.y)*(g.x-g.y)+4.*g.z*g.z)), l1=.5*(g.x+g.y+q), l2=.5*(g.x+g.y-q);
        vec2 v=vec2(l1-g.x,-g.z); vec2 d=length(v)>0.?normalize(v):vec2(0.,1.);
        float phi=-atan(d.y,d.x), A=(l1+l2>0.)?(l1-l2)/(l1+l2):0.;
        float R=max(1.,uR*mix(.32,1.,clamp(src.a,0.,1.)));
        float a=R*clamp((1.+A),.1,2.), b=R*clamp(1./(1.+A),.1,2.);
        float cp=cos(phi), sp=sin(phi); mat2 SR=mat2(.5/a,0.,0.,.5/b)*mat2(cp,-sp,sp,cp);
        int mx=int(sqrt(a*a*cp*cp+b*b*sp*sp)), my=int(sqrt(a*a*sp*sp+b*b*cp*cp));
        const float ze=.34; float zc=.58, eta=(ze+cos(zc))/(sin(zc)*sin(zc));
        vec4 rA=vec4(0.),gA=vec4(0.),bA=vec4(0.),wA=vec4(0.),qA=vec4(0.),rB=vec4(0.),gB=vec4(0.),bB=vec4(0.),wB=vec4(0.),qB=vec4(0.);
        for(int y=-my;y<=my;y++) for(int x=-mx-((mx+y)&1);x<=mx;x+=2){
          vec2 o=vec2(float(x)+.5,float(y)), w=SR*o; float r2=dot(w,w); if(r2>.25) continue;
          vec3 c=texture2D(t,vUv+o*px).rgb; vec2 e=ze-eta*w*w;
          vec4 a4=max(vec4(0.),vec4(w.y,-w.x,-w.y,w.x)+e.xyxy); a4*=a4;
          w=.70710678*vec2(w.x-w.y,w.x+w.y); e=ze-eta*w*w;
          vec4 b4=max(vec4(0.),vec4(w.y,-w.x,-w.y,w.x)+e.xyxy); b4*=b4;
          float gs=exp(-3.125*r2)/max(dot(a4+b4,vec4(1.)),1e-5), cc=dot(c,c); a4*=gs; b4*=gs;
          rA+=c.r*a4; gA+=c.g*a4; bA+=c.b*a4; wA+=a4; qA+=cc*a4; rB+=c.r*b4; gB+=c.g*b4; bB+=c.b*b4; wB+=b4; qB+=cc*b4;
        }
        vec4 iA=1./max(wA,1e-6), iB=1./max(wB,1e-6); rA*=iA; gA*=iA; bA*=iA; rB*=iB; gB*=iB; bB*=iB;
        vec4 vA=420.*max(qA*iA-rA*rA-gA*gA-bA*bA,0.), vB=420.*max(qB*iB-rB*rB-gB*gB-bB*bB,0.); vA*=vA; vB*=vB;
        vA=step(1e-6,wA)/(1.+vA*vA); vB=step(1e-6,wB)/(1.+vB*vB);
        vec4 o=vec4(dot(rA,vA)+dot(rB,vB),dot(gA,vA)+dot(gB,vB),dot(bA,vA)+dot(bB,vB),dot(vA+vB,vec4(1.)));
        vec3 k=o.w>0.?o.rgb/o.w:src.rgb; gl_FragColor=vec4(mix(k,src.rgb,mix(.30,.08,clamp(src.a,0.,1.))),src.a);
      }`, { t: { value: null }, ten: { value: null }, px: v2(), uR: { value: 4 } });
    this.final = new Pass(/* glsl */`uniform sampler2D t, o, uNoise; uniform vec2 px; uniform float uDpr, uDusk, uVeil, uHome, uOver; uniform vec3 uPaper; uniform vec4 uSpot[3]; uniform float uOpen[3];
      float L(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
      vec3 wash(vec3 c, vec3 soft, vec4 cl, vec4 gr, vec4 g2){
        float edge=clamp((L(soft)-L(c))*2.4,-.35,.55);      // pigment gathers where a wash dries
        c+=(c-soft)*.34;
        float paint=smoothstep(.02,.16,distance(c,vec3(.93,.89,.80))+.12*(1.-L(c)));
        float dens=1.+edge*.50*paint+((cl.r-.5)*.50+(gr.r-.5)*.30)*paint+(g2.g-.5)*.42*mix(.35,1.,paint);
        c=c-(c-c*c)*(dens-1.);
        c+=(g2.g-.5)*.030+(gr.b-.5)*.003;                   // tooth of the paper
        return mix(vec3(L(c)),c,1.10);
      }
      void main(){
        vec2 sp=gl_FragCoord.xy/uDpr;                       // css pixels: the paper keeps its scale and never moves
        vec4 cl=texture2D(uNoise,sp/760.), gr=texture2D(uNoise,sp/300.), g2=texture2D(uNoise,sp/170.+.31);
        vec2 wob=(vec2(gr.a,g2.a)-.5)*px*2.4;               // a hand is never quite steady
        vec3 c=texture2D(t,vUv+wob).rgb, soft=vec3(0.); vec4 f=vec4(0.), fs=f;
        for(int i=0;i<5;i++){ float a=float(i)*1.25664+.3; soft+=texture2D(t,vUv+wob+vec2(cos(a),sin(a))*px*4.5).rgb; } soft/=5.;
        if(uOver>.5){ f=texture2D(o,vUv+wob); for(int i=0;i<5;i++){ float a=float(i)*1.25664+.3; fs+=texture2D(o,vUv+wob+vec2(cos(a),sin(a))*px*4.5); } fs/=5.; } // the fairy, above it all
        c=wash(c*(1.-f.a)+f.rgb,soft*(1.-fs.a)+fs.rgb,cl,gr,g2);
        vec2 q=vUv-.5; c*=1.-(.10+.10*uDusk)*smoothstep(.30,1.,dot(q,q)*1.9);
        if(uHome>.5){ // three pictures on one sheet, each with a ragged, wet edge
          float m=0.; for(int i=0;i<3;i++){ vec4 b=uSpot[i]; vec2 e=(vUv-b.xy)/b.zw; float ins=step(max(abs(e.x),abs(e.y)),1.); vec4 k=texture2D(uNoise,sp/900.+float(i)*.31), k2=texture2D(uNoise,vec2(sp.x/520.,sp.y/210.)+float(i)*.17), k3=texture2D(uNoise,vec2(sp.x/150.,sp.y/90.)); float r=length(e*vec2(1.,.98))+(k.r-.5)*.42+(k2.b-.5)*.36+(k3.a-.5)*.12, o=uOpen[i]; float x=smoothstep(o*.86+.02,o*.86-.09,r)*step(.01,o); if(o>1.02) x=max(x,smoothstep(1.02,1.9,o)); m=max(m,x*ins); }
          vec3 pap=uPaper*(.985+.05*(cl.r-.5)+.06*(g2.g-.5)); if(f.a>0.) pap=mix(pap,wash(pap*(1.-f.a)+f.rgb,pap*(1.-fs.a)+fs.rgb,cl,gr,g2),smoothstep(0.,.3,f.a)); c=mix(pap,c,m); }
        if(uVeil>0.) c=mix(c,uPaper*(.97+.06*g2.g),smoothstep(cl.r*.6+gr.r*.3-.05,cl.r*.6+gr.r*.3+.12,uVeil*1.15-.05)); // the picture bleeds in over bare paper
        gl_FragColor=vec4(c,1.);
      }`, { t: { value: null }, o: { value: null }, uOver: { value: 0 }, uNoise: U.uNoise, px: v2(), uDpr: { value: 1 }, uDusk: U.uDusk, uVeil: { value: 1 }, uPaper: { value: new THREE.Vector3(.949, .914, .839) }, uHome: { value: 0 }, uSpot: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, uOpen: { value: [0, 0, 0] } });
  }
  resize(w, h, dpr, maxPx) {
    this.r.setPixelRatio(dpr); this.r.setSize(w, h, false);
    const s = Math.min(dpr, Math.sqrt(maxPx / (w * h))), W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s));
    [this.A, this.T1, this.T2, this.K, this.O].forEach(t => t?.dispose()); this.O = null;
    const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }, f = { ...o, type: THREE.HalfFloatType };
    this.A = new THREE.WebGLRenderTarget(W, H, { ...o, samples: 4, depthBuffer: true });
    this.hw = W >> 1; this.hh = H >> 1; this.T1 = new THREE.WebGLRenderTarget(this.hw, this.hh, f); this.T2 = new THREE.WebGLRenderTarget(this.hw, this.hh, f); this.K = new THREE.WebGLRenderTarget(W, H, o);
    this.W = W; this.H = H; this.dpr = dpr; this.brush = Math.min(4.4, 2.9 * Math.min(W * 1.25, H) / 1000 + .7);
  }
  // shots: what to paint, usually one picture over the whole sheet; on the first page three, each in its own box [x, y, w, h]
  // over: what flies above the sheet, on a layer of its own that is let go again when nothing does
  render(shots, over) {
    const r = this.r, { A, T1, T2, K, W, H } = this; r.autoClear = false; A.viewport.set(0, 0, W, H); A.scissorTest = false; r.setRenderTarget(A); r.clear(true, true, true);
    shots.forEach((s, i) => { s.wear?.(); if (s.box) { const [x, y, w, h] = s.box, X = Math.max(0, x), Y = Math.max(0, y); A.viewport.set(x, y, w, h); A.scissor.set(X, Y, Math.min(W, x + w) - X, Math.min(H, y + h) - Y); A.scissorTest = true; } r.setRenderTarget(A); if (i) r.clearDepth(); r.render(s.scene, s.cam); });
    A.viewport.set(0, 0, W, H); A.scissorTest = false;
    if (over) { this.O ||= new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, samples: 4, depthBuffer: true }); const c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); over.wear(); r.setRenderTarget(this.O); r.setClearColor(0, 0); r.clear(true, true, true); r.render(over.scene, over.cam); r.setClearColor(c, a); over.off(); } else if (this.O) { this.O.dispose(); this.O = null; }
    this.tensor.u.t.value = A.texture; this.tensor.u.px.value.set(1.2 / W, 1.2 / H); this.tensor.go(r, T1);
    this.blur.u.t.value = T1.texture; this.blur.u.px.value.set(1 / this.hw, 0); this.blur.go(r, T2);
    this.blur.u.t.value = T2.texture; this.blur.u.px.value.set(0, 1 / this.hh); this.blur.go(r, T1);
    const k = this.kuwa.u; k.uR.value = this.brush; k.t.value = A.texture; k.ten.value = T1.texture; k.px.value.set(1 / W, 1 / H); this.kuwa.go(r, K);
    const f = this.final.u; f.t.value = K.texture; f.o.value = this.O?.texture || null; f.uOver.value = over ? 1 : 0; f.px.value.set(1 / W, 1 / H); f.uDpr.value = this.dpr; this.final.go(r, null);
  }
}
