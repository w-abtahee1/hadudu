// Time of day, and the camera-style finish: contact shadows, glow, sun rays, depth blur and colour.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = (r, g, b) => new THREE.Color(r, g, b), hex = h => new THREE.Color(h);

export const LOOKS = {
  golden: { dir: V(.50, .60, .84), sun: '#ffa95a', sunI: 6.6, hemi: ['#a9bfe6', '#b57a48'], hemiI: 1.10, bounce: .75, fog: '#eab274', fogD: .0095,
    sky: [C(1, .50, .18), C(.98, .62, .32), C(.62, .58, .53), C(.18, .34, .53)], cloud: [1, .80, .60], cloudA: .62, glow: 1, stars: 0, tint: C(1, 1, 1), env: .40,
    exp: 1.0, sat: 1.12, con: .30, lo: [.020, .000, .024], hi: [1.03, 1.0, .95], rays: .62, bloom: .55, vig: .42, motes: .7 },
  day: { dir: V(.62, 1.02, .62), sun: '#fff0d2', sunI: 5.4, hemi: ['#a6cdf7', '#b08c5e'], hemiI: 1.75, bounce: .55, fog: '#cfe2ec', fogD: .0045,
    sky: [C(.74, .86, .94), C(.50, .73, .93), C(.20, .46, .82), C(.06, .22, .56)], cloud: [1, 1, 1], cloudA: .95, glow: .35, stars: 0, tint: C(.80, 1.02, .82), env: .55,
    exp: .92, sat: 1.16, con: .26, lo: [.0, .004, .012], hi: [1.01, 1.0, .985], rays: .10, bloom: .28, vig: .24, motes: .15 },
  mist: { dir: V(.50, .56, .86), sun: '#ffdcae', sunI: 3.5, hemi: ['#d8e2ea', '#a3937c'], hemiI: 1.75, bounce: .5, fog: '#e2dccd', fogD: .030,
    sky: [C(.93, .86, .74), C(.88, .85, .79), C(.74, .78, .79), C(.55, .64, .71)], cloud: [1, .97, .92], cloudA: .4, glow: .55, stars: 0, tint: C(.84, .92, .90), env: .5,
    exp: .98, sat: .92, con: .22, lo: [.006, .010, .022], hi: [1.02, 1.0, .97], rays: .70, bloom: .60, vig: .34, motes: .5 },
  monsoon: { dir: V(.30, 1.0, .45), sun: '#c9d6e0', sunI: 1.9, hemi: ['#b4c4d2', '#4a4038'], hemiI: 1.55, bounce: .45, fog: '#97a2a8', fogD: .026, wet: 1, over: 1,
    sky: [C(.60, .62, .62), C(.50, .53, .55), C(.34, .37, .41), C(.24, .27, .31)], cloud: [.45, .48, .52], cloudA: .2, glow: 0, stars: 0, tint: C(.50, .60, .56), env: .62,
    exp: 1.02, sat: 1.10, con: .34, lo: [.000, .008, .016], hi: [1.0, 1.01, 1.0], rays: 0, bloom: .42, vig: .42, motes: 0 },
  night: { dir: V(.35, .9, .3), sun: '#8fb0ff', sunI: .55, hemi: ['#33508c', '#3a2416'], hemiI: .62, bounce: .10, fog: '#0d1a38', fogD: .012,
    sky: [C(.060, .095, .20), C(.034, .060, .155), C(.014, .028, .085), C(.004, .009, .035)], cloud: [.16, .20, .34], cloudA: .5, glow: 0, stars: 1, tint: C(.17, .24, .40), env: .16, lamps: 1,
    exp: 1.12, sat: 1.12, con: .30, lo: [.004, .006, .030], hi: [1.04, 1.0, .93], rays: 0, bloom: .95, vig: .55, motes: .6 } };

const QV = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export class Post {
  constructor(gl, high) {
    this.gl = gl; this.high = high; this.ao = high; this.dof = high; this.levels = high ? 6 : 5; this.focus = 6; this.blur = .3; this.t = 0;
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s = new THREE.Scene().add(this.q); this.c = new THREE.Camera();
    const m = (f, un, o = {}) => new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(un).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false, ...o });
    const D = `float eye(float d){ return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }`;
    this.pre = m(`varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1., (i==0||i==2)?-1.:1.)*px; vec3 s=min(texture2D(t,u+o).rgb,vec3(14.)); c+=s/(1.+dot(s,vec3(.33))); } c*=.25; c=c/(1.-min(dot(c,vec3(.33)),.98)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*max(0.,l-th)/max(l,1e-4),1.); }`, { t: null, px: new THREE.Vector2(), th: 1.0 });
    this.down = m(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,u).rgb*4.; c+=texture2D(t,u+px*vec2(1,1)).rgb+texture2D(t,u+px*vec2(-1,1)).rgb+texture2D(t,u+px*vec2(1,-1)).rgb+texture2D(t,u-px).rgb; gl_FragColor=vec4(c/8.,1.); }`, { t: null, px: new THREE.Vector2() });
    this.up = m(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); c+=texture2D(t,u+px*vec2(-1,0)).rgb*2.+texture2D(t,u+px*vec2(1,0)).rgb*2.+texture2D(t,u+px*vec2(0,1)).rgb*2.+texture2D(t,u+px*vec2(0,-1)).rgb*2.; c+=texture2D(t,u+px*.7).rgb+texture2D(t,u-px*.7).rgb+texture2D(t,u+px*vec2(.7,-.7)).rgb+texture2D(t,u+px*vec2(-.7,.7)).rgb; gl_FragColor=vec4(c/12.*.78,1.); }`, { t: null, px: new THREE.Vector2() }, { blending: THREE.AdditiveBlending, transparent: true });
    this.aoM = m(`varying vec2 u; uniform sampler2D tD; uniform vec2 px, uNF; uniform vec2 uF; ${D}
      vec3 pos(vec2 p){ float z=eye(texture2D(tD,p).x); return vec3((p*2.-1.)*uF*z,-z); }
      void main(){ vec2 u0=(floor(u/px)+.5)*px; float d0=texture2D(tD,u0).x; if(d0>.99999){ gl_FragColor=vec4(1.); return; } vec3 P=pos(u0);
        vec3 r=pos(u0+vec2(px.x,0.))-P, l=P-pos(u0-vec2(px.x,0.)), t=pos(u0+vec2(0.,px.y))-P, b=P-pos(u0-vec2(0.,px.y));
        vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b)); float a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))*6.283, o=0.; float R=.55, sr=min(R/(uF.y*-P.z)*.5,.12);
        for(int i=0;i<14;i++){ float f=(float(i)+.5)/14.; vec2 q=vec2(cos(a),sin(a))*f*sr; q.x*=px.x/px.y; a+=2.39996; vec2 sp=u0+q; if(sp.x<0.||sp.y<0.||sp.x>1.||sp.y>1.) continue; vec3 v=pos(sp)-P; float L=length(v); o+=max(0.,dot(v/max(L,1e-4),N)-.10)*smoothstep(R,R*.25,L); }
        gl_FragColor=vec4(pow(clamp(1.-o/14.*2.3,0.,1.),1.35),0.,0.,1.); }`, { tD: null, px: new THREE.Vector2(), uNF: new THREE.Vector2(), uF: new THREE.Vector2() });
    this.fin = m(`varying vec2 u; uniform sampler2D t, tB, tA, tD; uniform vec2 px, uNF, uSun; uniform float uAO, uDof, uSharp, uFocus, uRay, uBloom, uExp, uSat, uCon, uVig, uT; uniform vec3 uLo, uHi, uRayC; ${D}
      vec3 aces(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*(c/.6); vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      float coc(float z){ return clamp((z-uFocus-1.6)/(uFocus*.9+3.),0.,1.); }
      void main(){ float z=eye(texture2D(tD,u).x); vec3 c=texture2D(t,u).rgb;
        { vec3 n=texture2D(t,u+vec2(0.,px.y)).rgb, s=texture2D(t,u-vec2(0.,px.y)).rgb, e=texture2D(t,u+vec2(px.x,0.)).rgb, w=texture2D(t,u-vec2(px.x,0.)).rgb; vec3 k=c/(1.+c); n/=1.+n; s/=1.+s; e/=1.+e; w/=1.+w; vec3 lo=min(k,min(min(n,s),min(e,w))), hi=max(k,max(max(n,s),max(e,w))); k=clamp(k+(k-(n+s+e+w)*.25)*uSharp, mix(lo,k-.03,.12), mix(hi,k+.03,.12)); c=max(k,0.)/max(1.-k,.02); }
        #ifdef DOF
        float k=coc(z)*uDof; if(k>.02){ float R=k*6.; vec3 s=c; float w=1., a=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))))*2.4; for(int i=0;i<34;i++){ float r=sqrt((float(i)+.5)/34.)*R; vec2 q=u+vec2(cos(a),sin(a))*r*px; a+=2.39996; float kz=coc(eye(texture2D(tD,q).x)); vec3 e=min(texture2D(t,q).rgb,vec3(9.)); float ww=smoothstep(.0,.35,kz+.02)*(1.+dot(e,vec3(.15))); s+=e*ww; w+=ww; } c=s/w; }
        #endif
        #ifdef AO
        float a0=0., w0=0.; for(int i=0;i<4;i++) for(int j=0;j<4;j++){ vec2 q=u+(vec2(float(i),float(j))-1.5)*px*2.; float zz=eye(texture2D(tD,q).x), ww=1./(1.+abs(zz-z)*9.); a0+=texture2D(tA,q).x*ww; w0+=ww; } float ao=mix(1.,a0/w0,uAO*smoothstep(34.,14.,z)); c*=mix(vec3(ao),vec3(1.),.32*(1.-ao)*vec3(1.,.55,.35)); 
        #endif
        if(uRay>.001){ vec2 d=(uSun-u)/float(RAYS)*.92; vec2 p=u; float s=0., f=1., j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583)))); p+=d*j; for(int i=0;i<RAYS;i++){ float o=step(.9999,texture2D(tD,p).x); s+=o*f; f*=.955; p+=d; } s/=float(RAYS); float fall=smoothstep(1.25,.05,length((uSun-u)*vec2(px.y/px.x,1.))); c+=uRayC*s*uRay*fall; }
        c+=texture2D(tB,u).rgb*uBloom; vec2 v=u-.5; c*=1.-uVig*smoothstep(.18,.62,dot(v,v)*1.55);
        c=aces(c*uExp); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=mix(c,c*c*(3.-2.*c),uCon); c=c*uHi+uLo*(1.-l)*(1.-l); c+=(fract(sin(dot(u*vec2(917.,613.)+uT,vec2(12.98,78.23)))*43758.5)-.5)*.014; gl_FragColor=vec4(c,1.); }`,
      { t: null, tB: null, tA: null, tD: null, px: new THREE.Vector2(), uNF: new THREE.Vector2(), uSun: new THREE.Vector2(), uAO: .95, uDof: 0, uSharp: .8, uFocus: 6, uRay: 0, uBloom: .5, uExp: 1, uSat: 1, uCon: 0, uVig: .4, uT: 0, uLo: V(0, 0, 0), uHi: V(1, 1, 1), uRayC: C(1, .7, .4) });
    this.defs();
  }
  defs() { const d = { RAYS: this.high ? 26 : 14 }; if (this.ao) d.AO = 1; if (this.dof) d.DOF = 1; this.fin.defines = d; this.fin.needsUpdate = true; }
  size(w, h) {
    this.w = w; this.h = h; for (const r of [this.rt, this.at, ...(this.b || [])]) r?.dispose(); const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: dt }); this.at = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { depthBuffer: false });
    this.b = Array.from({ length: this.levels }, (_, i) => new THREE.WebGLRenderTarget(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1), { type: THREE.HalfFloatType, depthBuffer: false }));
  }
  pass(m, to) { this.q.material = m; this.gl.setRenderTarget(to); this.gl.render(this.s, this.c); }
  render(scene, cam, L, sunDir) {
    const { gl, rt, b } = this, u = this.fin.uniforms, ac = gl.autoClear; gl.setRenderTarget(rt); gl.clear(); gl.render(scene, cam);
    const sh = gl.shadowMap.autoUpdate; gl.shadowMap.autoUpdate = false; gl.autoClear = false;
    this.pre.uniforms.t.value = rt.texture; this.pre.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.pre, b[0]);
    for (let i = 1; i < b.length; i++) { this.down.uniforms.t.value = b[i - 1].texture; this.down.uniforms.px.value.set(1 / b[i - 1].width, 1 / b[i - 1].height); this.pass(this.down, b[i]); }
    for (let i = b.length - 1; i > 0; i--) { this.up.uniforms.t.value = b[i].texture; this.up.uniforms.px.value.set(1 / b[i].width, 1 / b[i].height); this.pass(this.up, b[i - 1]); }
    const f = Math.tan(cam.fov * Math.PI / 360); if (this.ao) { const a = this.aoM.uniforms; a.tD.value = rt.depthTexture; a.px.value.set(1 / this.w, 1 / this.h); a.uNF.value.set(cam.near, cam.far); a.uF.value.set(f * cam.aspect, f); this.pass(this.aoM, this.at); u.tA.value = this.at.texture; }
    const s = sunDir.clone().multiplyScalar(100).add(cam.position).project(cam), front = sunDir.dot(cam.getWorldDirection(V(0, 0, 0))) > .05;
    u.t.value = rt.texture; u.tB.value = b[0].texture; u.tD.value = rt.depthTexture; u.px.value.set(1 / this.w, 1 / this.h); u.uNF.value.set(cam.near, cam.far); u.uSun.value.set(s.x * .5 + .5, s.y * .5 + .5); u.uRay.value = front ? L.rays : 0; u.uRayC.value.set(L.sun);
    u.uDof.value = this.blur; u.uFocus.value = this.focus; u.uBloom.value = L.bloom * .22; u.uExp.value = L.exp; u.uSat.value = L.sat; u.uCon.value = L.con; u.uVig.value = L.vig; u.uLo.value.set(...L.lo); u.uHi.value.set(...L.hi); u.uT.value = this.t = (this.t + .13) % 7;
    this.pass(this.fin, null); gl.autoClear = ac; gl.shadowMap.autoUpdate = sh;
  }
}
