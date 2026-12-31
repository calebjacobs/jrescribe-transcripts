/* The village: 301 houses, one per person in Denver's count. 38 go dark, and from above they spell 38.
   Uses the global THREE from vendor/. Exposes window.Town = {start}. */
(function () {
'use strict';
const T = window.THREE, S = 1.5;                       // S = distance between house centres
const G3 = ['.###.', '#...#', '....#', '....#', '.###.', '....#', '....#', '#...#', '.###.'];
const G8 = ['.###.', '#...#', '#...#', '#...#', '.###.', '#...#', '#...#', '#...#', '.###.'];

// ---------- layout: the 301 grid cells nearest the middle, minus a lane up to the red house ----------
const HERO = { x: 3.5, z: 4 };
const dead = new Set();
G3.forEach((r, j) => [...r].forEach((c, i) => c === '#' && dead.add((i - 5.5) + ',' + (j - 4))));
G8.forEach((r, j) => [...r].forEach((c, i) => c === '#' && dead.add((i + 1.5) + ',' + (j - 4))));
const cells = [];
for (let z = -11; z <= 11; z++) for (let x = -11.5; x <= 11.5; x++) {
  if (x === HERO.x && z > HERO.z) continue;
  cells.push({ x, z, d: Math.hypot(x, z), dead: dead.has(x + ',' + z), hero: x === HERO.x && z === HERO.z });
}
cells.sort((a, b) => a.d - b.d || a.z - b.z || a.x - b.x);
cells.length = 301;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- geometry helpers: everything about one house merges into one mesh, tagged by part ----------
const WALL = 0, SNOW = 1, GLASS = 2, DOOR = 3, TRIM = 4, BRICK = 5, EAVE = 6, LAMP = 7;
function bag() {
  const P = [], N = [], K = [], U = [];
  return {
    add(g, part, m) {
      if (g.index) g = g.toNonIndexed();
      if (m) g.applyMatrix4(m);
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
        K.push(part); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      }
      return this;
    },
    done() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3));
      g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3));
      g.setAttribute('part', new T.BufferAttribute(new Float32Array(K), 1));
      g.setAttribute('wuv', new T.BufferAttribute(new Float32Array(U), 2));
      return g;
    }
  };
}
const at = (x, y, z, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, rz)), new T.Vector3(1, 1, 1));
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
function slab(pts, depth, bevel, seg) {                  // extruded outline, centred on z
  const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1])); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, bevelOffset: -bevel });
  g.translate(0, 0, -(depth - bevel * 2) / 2); return g;
}
function house({ w, d, h, rise, sideOn }) {
  const b = bag(), hw = w / 2, turn = sideOn ? Math.PI / 2 : 0, L = sideOn ? w : d, half = sideOn ? d / 2 : hw;
  const R = m => (sideOn ? new T.Matrix4().makeRotationY(turn).multiply(m || new T.Matrix4()) : m);
  const k = rise / half, o = .1, yo = h - o * k;         // slope and overhang
  b.add(slab([[-half, 0], [half, 0], [half, h], [0, h + rise], [-half, h]], L, 0, 1), WALL, R());
  const chev = (a, t, e) => [[-half - o + e, yo + a + e * k], [0, h + rise + a], [half + o - e, yo + a + e * k], [half + o - e, yo + a + t + e * k], [0, h + rise + a + t * 1.12], [-half - o + e, yo + a + t + e * k]];
  b.add(slab(chev(.004, .035, 0), L + .16, 0, 1), EAVE, R());
  b.add(slab(chev(.036, .1, .012), L + .15, .034, 2), SNOW, R());
  const win = (x, y, z, ry, ww, hh) => {
    const m = at(x, y, z, ry), put = (g, part, q) => b.add(g, part, m.clone().multiply(q));
    put(new T.PlaneGeometry(ww, hh), GLASS, at(0, 0, .012));
    const t = .022;
    put(box(ww + t * 2, t, .04), TRIM, at(0, hh / 2 + t / 2, .012)); put(box(t, hh, .04), TRIM, at(-ww / 2 - t / 2, 0, .012)); put(box(t, hh, .04), TRIM, at(ww / 2 + t / 2, 0, .012));
    put(box(ww + t * 4, t * 1.4, .07), SNOW, at(0, -hh / 2 - t * .4, .025));
  };
  const f = d / 2, dx = sideOn ? -.02 : 0;
  win(-w * .29 + dx * 0, h * .52, f, 0, .17, .2); win(w * .29, h * .52, f, 0, .17, .2);
  if (!sideOn) win(0, h + rise * .3, f, 0, .13, .14);
  win(hw, h * .52, -d * .2, Math.PI / 2, .16, .2); win(hw, h * .52, d * .2, Math.PI / 2, .16, .2);
  win(-hw, h * .52, -d * .2, -Math.PI / 2, .16, .2); win(-hw, h * .52, d * .2, -Math.PI / 2, .16, .2);
  win(-w * .22, h * .52, -f, Math.PI, .17, .2); win(w * .22, h * .52, -f, Math.PI, .17, .2);
  b.add(new T.PlaneGeometry(.18, .34), DOOR, at(0, .2, f + .012));                          // door, frame, step, lamp
  b.add(box(.03, .38, .05), TRIM, at(-.105, .2, f + .01)); b.add(box(.03, .38, .05), TRIM, at(.105, .2, f + .01));
  b.add(box(.3, .035, .1), SNOW, at(0, .405, f + .03)); b.add(box(.3, .035, .16), SNOW, at(0, .017, f + .08));
  b.add(new T.SphereGeometry(.018, 8, 6), LAMP, at(.15, .36, f + .04));
  const cx = half * .5, cz = -L * .22, cy = h + rise * .5;                                   // chimney
  b.add(box(.13, rise * 1.25, .13), BRICK, R(at(cx, cy + rise * .32, cz))); b.add(box(.17, .05, .17), SNOW, R(at(cx, cy + rise * .96, cz)));
  for (const sx of [-1, 1]) {                                                                // roof windows, so light shows from above
    const px = sx * half * .56, py = h + rise * .44 + .15, a = -sx * Math.atan(k), zz = sx > 0 ? L * .2 : -L * .02;
    b.add(box(.2, .03, .24), TRIM, R(at(px, py, zz, 0, a)));
    const g = new T.PlaneGeometry(.16, .2); g.rotateX(-Math.PI / 2); g.translate(0, .017, 0); b.add(g, GLASS, R(at(px, py, zz, 0, a)));
  }
  const v = new T.Vector3(cx, cy + rise, cz); if (sideOn) v.applyMatrix4(new T.Matrix4().makeRotationY(turn));
  const g = b.done(); g.userData.chimney = v; return g;
}

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17;}
vec3 warm(float a){return mix(vec3(1.,.36,.08),vec3(1.,.68,.32),clamp(a*.85,0.,1.))*a;}`;
const LM = 13 * S;                                       // half-width of the baked light map

function start(canvas, opts) {
  const calm = !!opts.calm;
  const gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.keep });
  gl.toneMapping = T.NoToneMapping; gl.outputColorSpace = T.LinearSRGBColorSpace;
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, .2, 400);
  scene.fog = new T.FogExp2(0x0b1230, .02);
  const moon = new T.DirectionalLight(0x8fb0ff, 1.5); moon.position.set(-17, 20, -13); moon.castShadow = true;
  Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
  moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -.0006; moon.shadow.normalBias = .03; moon.shadow.radius = 3;
  const sky = new T.HemisphereLight(0x3a4f96, 0x10132a, .85);
  scene.add(moon, moon.target, sky);

  // ---------- who is lit: one texel per grid cell ----------
  const GW = 24, GH = 23, gd = new Uint8Array(GW * GH * 4), gridTex = new T.DataTexture(gd, GW, GH);
  gridTex.minFilter = gridTex.magFilter = T.NearestFilter;
  const lit = new Float32Array(301).fill(1), want = new Float32Array(301).fill(1), when = new Float32Array(301).fill(-1), fade = new Float32Array(301);
  cells.forEach((c, i) => {
    c.i = i; c.r = rnd(); c.gi = ((c.z + 11) * GW + (c.x + 11.5)) * 4;
    c.yaw = c.hero ? 0 : c.z > HERO.z && c.x === HERO.x - 1 ? 1 : c.z > HERO.z && c.x === HERO.x + 1 ? 3 : c.r < .16 ? 1 : c.r > .86 ? 3 : 0;
    gd[c.gi + 1] = 255; gd[c.gi + 2] = c.yaw * 60; gd[c.gi + 3] = c.r * 255;
  });
  const light = new T.WebGLRenderTarget(768, 768, { type: T.HalfFloatType, depthBuffer: false });
  const U = { uGrid: { value: gridTex }, uLight: { value: light.texture }, uT: { value: 0 }, uMoon: { value: 1 } };

  // ---------- full-screen passes ----------
  const tri = new T.BufferGeometry(); tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(tri); quad.frustumCulled = false;
  const fs = (frag, uniforms, blend) => new T.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, blending: blend || T.NoBlending, vertexShader: 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 vUv;' + frag });
  const pass = (m, to) => { quad.material = m; gl.setRenderTarget(to); gl.render(quad, flat); };
  const bake = fs(`uniform sampler2D uGrid;
    float g(float x,float s){x/=s;return exp(-x*x);}
    void main(){vec2 p=(vUv-.5)*${(2 * LM).toFixed(2)},c0=floor(p/${S.toFixed(2)}+vec2(12.,11.5));float a=0.,occ=0.,wl=0.,ws=0.;
      for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 c=c0+vec2(i,j);if(c.x<0.||c.y<0.||c.x>${GW - 1}.||c.y>${GH - 1}.)continue;
        vec4 k=texelFetch(uGrid,ivec2(c),0);if(k.g<.5)continue;
        vec2 q=p-(c-vec2(11.5,11.))*${S.toFixed(2)};float y=floor(k.b*4.25+.5);if(y>.5)q=y<1.5?vec2(-q.y,q.x):vec2(q.y,-q.x);
        vec2 b=abs(q)-vec2(.44,.38);float d=length(max(b,0.)),l=k.r*2.;
        float f=max(q.y-.36,0.),s=max(abs(q.x)-.42,0.),r=max(-q.y-.36,0.);
        float beam=q.y>.3?(g(q.x-.27*(1.+f*.6),.12+f*.32)+g(q.x+.27*(1.+f*.6),.12+f*.32)+.8*g(q.x,.1+f*.4))*exp(-f*2.1):0.;
        beam+=abs(q.x)>.4?.8*(g(q.y-.16,.12+s*.4)+g(q.y+.16,.12+s*.4))*exp(-s*2.6):0.;
        beam+=q.y<-.3?.6*(g(q.x-.2,.12+r*.4)+g(q.x+.2,.12+r*.4))*exp(-r*2.8):0.;
        a+=l*(beam*.95+.42*exp(-d*3.1));float gw=exp(-dot(q,q)*2.1);wl+=gw*min(l,1.);ws+=gw;occ=max(occ,exp(-d*7.));}
      a*=mix(.03,1.,smoothstep(.38,.92,wl/max(ws,1e-4)));gl_FragColor=vec4(a,occ,0.,1.);}`, { uGrid: U.uGrid });

  // ---------- houses ----------
  const kinds = [house({ w: .86, d: .8, h: .5, rise: .4, sideOn: false }), house({ w: .94, d: .74, h: .48, rise: .36, sideOn: true })];
  const paint = [0xa9b4c4, 0xd9cbb0, 0x6f8797, 0x8c9a83, 0xb88b5e, 0xc9c4ba, 0x7d6d86, 0x94634f].map(c => new T.Color(c)), RED = new T.Color(0xa81a12);
  const houseMat = new T.MeshStandardMaterial({ roughness: .82, metalness: 0 });
  houseMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float part;attribute vec2 wuv;attribute vec3 aCol;attribute vec3 aCell;
      flat varying float vPart;varying vec2 vW;varying vec3 vL;flat varying vec3 vCol;flat varying vec3 vCell;varying vec3 vP;varying vec3 vWn;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vPart=part;vW=wuv;vL=position;vCol=aCol;vCell=aCell;vP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;vWn=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uGrid,uLight;uniform float uT,uMoon;
      flat varying float vPart;varying vec2 vW;varying vec3 vL;flat varying vec3 vCol;flat varying vec3 vCell;varying vec3 vP;varying vec3 vWn;${NOISE}`)
      .replace('#include <color_fragment>', `
      float lev=texelFetch(uGrid,ivec2(vCell.xy),0).r*2.;int pt=int(vPart+.5);vec3 al=vec3(.8);
      if(pt==0){float y=fract(vL.y*17.);al=vCol*(.86+.14*vn(vP.xy*9.+vP.z*7.))*mix(.62,1.,smoothstep(0.,.22,y));al=mix(al,vec3(.8,.86,1.),(1.-smoothstep(.02,.075,vL.y+.05*vn(vP.xz*4.)))*.85);}
      else if(pt==1)al=vec3(.86,.91,1.)*(.93+.1*vn(vP.xz*8.));
      else if(pt==2)al=vec3(.03,.04,.07);
      else if(pt==3){vec2 q=abs(fract(vW*vec2(2.,3.))-.5);al=mix(vec3(.2,.07,.035),vCol*.32,.35)*mix(.55,1.,step(.12,.5-max(q.x,q.y)));}
      else if(pt==4)al=vec3(.78,.76,.72);
      else if(pt==5){vec2 q=vec2(vL.x+vL.z,vL.y)*vec2(14.,26.);q.x+=.5*floor(mod(q.y,2.));al=mix(vec3(.16,.13,.12),vec3(.4,.15,.1),step(.12,fract(q.x))*step(.18,fract(q.y)));}
      else if(pt==6)al=vec3(.09,.075,.07);
      diffuseColor.rgb=al;`)
      .replace('#include <emissivemap_fragment>', `
      vec2 lu=(vP.xz+vWn.xz*.34)/${(2 * LM).toFixed(2)}+.5;float spill=texture2D(uLight,lu).r;
      float face=mix(.5,1.,clamp(1.-abs(vWn.y),0.,1.));if(vWn.y>.3)spill*=.34;
      totalEmissiveRadiance+=al*warm(spill)*face*exp(-max(vP.y,0.)*1.15)*.95;
      if(pt==1||pt==0||pt==4||pt==6||pt==3){float lamp=exp(-length(vL-vec3(.15,.36,.46))*7.);totalEmissiveRadiance+=al*vec3(1.,.55,.2)*lamp*lev*2.6;}
      if(pt==1)totalEmissiveRadiance+=al*vec3(1.,.42,.13)*lev*.055*smoothstep(-.2,.8,vWn.y);
      if(pt==2){vec2 q=vW;float up=smoothstep(.0,1.,q.y);float cur=smoothstep(.0,.2,min(q.x,1.-q.x)-.05*sin(q.y*9.+vCell.z*40.));
        float bar=smoothstep(.02,.045,abs(q.x-.5))*smoothstep(.02,.04,abs(q.y-.55));
        float hot=exp(-length((q-vec2(.5+.25*sin(vCell.z*31.),.62))*vec2(1.,1.3))*2.2);
        vec3 w=mix(vec3(1.,.4,.1),vec3(1.,.74,.38),hot)*(.5+1.7*hot)*mix(.5,1.,cur);
        w*=.8+.4*fract(vCell.z*17.3);
        totalEmissiveRadiance+=w*(.14+.86*bar)*lev*2.5;}
      if(pt==7)totalEmissiveRadiance+=vec3(1.,.66,.3)*lev*9.;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(pt==2)roughnessFactor=.12;')
      .replace('#include <normal_fragment_maps>', `
      if(pt==1){vec2 u=vP.xz*3.1+vCell.z*50.;float e0=.12,n0=fbm(u);vec3 dn=vec3(n0-fbm(u+vec2(e0,0.)),0.,n0-fbm(u+vec2(0.,e0)));normal=normalize(normal+(viewMatrix*vec4(dn*1.5,0.)).xyz);}`)
      .replace('#include <opaque_fragment>', `
      if(pt==1){vec3 g3=floor(vP*78.),gf=fract(vP*78.)-.5;float tw=pow(h21(g3.xz+g3.y*17.3),90.)*(1.-smoothstep(.12,.5,length(gf)))*exp(-length(vViewPosition)*.12)*(1.-smoothstep(.5,1.3,length(fwidth(vP*78.))*.6));outgoingLight+=vec3(.7,.8,1.)*tw*1.6;}
      #include <opaque_fragment>`);
  };
  const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v3 = new T.Vector3(), sc = new T.Vector3();
  const smoke = [];
  [0, 1].forEach(k => {
    const list = cells.filter(c => (c.kind = c.hero || (c.r * 7.3) % 1 < .55 ? 0 : 1) === k), g = kinds[k];
    const mesh = new T.InstancedMesh(g, houseMat, list.length), col = new Float32Array(list.length * 3), cell = new Float32Array(list.length * 3);
    list.forEach((c, i) => {
      const u = (c.r * 13.7) % 1, s = c.hero ? 1.07 : .92 + .13 * u;
      e.set(0, [0, Math.PI / 2, Math.PI, -Math.PI / 2][c.yaw] + (c.hero ? 0 : (u - .5) * .16), 0); q.setFromEuler(e);
      M.compose(v3.set(c.x * S, 0, c.z * S), q, sc.set(s, s * (c.hero ? 1.05 : .9 + .3 * ((c.r * 5.1) % 1)), s)); mesh.setMatrixAt(i, M);
      (c.hero ? RED : paint[Math.floor(((c.r * 29.3) % 1) * paint.length)]).toArray(col, i * 3);
      cell.set([c.x + 11.5, c.z + 11, c.r], i * 3);
      smoke.push({ c, p: g.userData.chimney.clone().applyMatrix4(M) });
    });
    g.setAttribute('aCol', new T.InstancedBufferAttribute(col, 3)); g.setAttribute('aCell', new T.InstancedBufferAttribute(cell, 3));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  });

  // ---------- snow on the ground ----------
  const groundMat = new T.MeshStandardMaterial({ roughness: .95, color: 0xdde7ff });
  groundMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uGrid,uLight;uniform float uT;varying vec3 vP;${NOISE}
      float hgt(vec2 p){return fbm(p*1.1)*.5+fbm(p*4.6)*.13;}`)
      .replace('#include <normal_fragment_maps>', `
      vec2 pp=vP.xz;float e0=.03,h0=hgt(pp);vec3 nw=normalize(vec3(h0-hgt(pp+vec2(e0,0.)),e0*2.4,h0-hgt(pp+vec2(0.,e0))));
      float lane=1.-smoothstep(.12,.5,abs(pp.x-${(HERO.x * S).toFixed(2)}+.12*sin(pp.y*.9)));lane*=step(${(HERO.z * S + .4).toFixed(2)},pp.y);
      normal=normalize((viewMatrix*vec4(nw,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `
      vec2 lu=vP.xz/${(2 * LM).toFixed(2)}+.5;vec2 lm=vec2(0.);if(lu.x>0.&&lu.y>0.&&lu.x<1.&&lu.y<1.)lm=texture2D(uLight,lu).rg;
      diffuseColor.rgb*=1.-.62*lm.g;diffuseColor.rgb*=1.-.22*lane;
      float near=exp(-length(vViewPosition)*.09);
      float tw=pow(h21(floor(vP.xz*95.)),46.)*near*(.6+.4*sin(uT*2.+h21(floor(vP.xz*95.)+3.)*40.));vec2 fw=fwidth(vP.xz*95.);tw*=(1.-smoothstep(.5,1.3,fw.x))*(1.-smoothstep(2.5,6.,fw.y));
      float rough=.8+.4*fbm(vP.xz*3.3);
      totalEmissiveRadiance+=vec3(.9,.92,1.)*warm(lm.r*rough)*.8*(1.-.4*lm.g)+warm(lm.r)*tw*7.+vec3(.6,.75,1.)*tw*.5;`);
  };
  const ground = new T.Mesh(new T.PlaneGeometry(400, 400), groundMat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // ---------- pine forest around the clearing ----------
  {
    const b = bag(); [[.6, .62, .5], [.51, .58, .8], [.41, .54, 1.1], [.3, .48, 1.4], [.18, .44, 1.68]].forEach(([r, h, y]) => b.add(new T.ConeGeometry(r, h, 11, 3, true), 0, at(0, y, 0, y * 3)));
    b.add(new T.CylinderGeometry(.07, .09, .4, 6), 1, at(0, .15, 0));
    const g = b.done(), n = 1500, mat = new T.MeshStandardMaterial({ roughness: 1, side: T.DoubleSide });
    mat.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part;varying vec3 vL,vWn,vP;varying float vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;vK=part;vWn=normalize(mat3(instanceMatrix)*normal);vP=(instanceMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vWn,vP;varying float vK;' + NOISE)
        .replace('#include <color_fragment>', `float n=vn(vP.xz*5.+vP.y*3.);float tier=fract((vL.y-.19)/.3);float sn=smoothstep(.35,.75,(1.-tier)*.55+n*.45)*smoothstep(.02,.16,length(vL.xz));diffuseColor.rgb=vK>.5?vec3(.05,.035,.03):mix(vec3(.018,.045,.05),vec3(.5,.57,.72),sn*.85);`);
    };
    const mesh = new T.InstancedMesh(g, mat, n); let i = 0;
    while (i < n) {
      const a = rnd() * 6.2832, r = 17.6 + Math.pow(rnd(), 1.5) * 52, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x - HERO.x * S) < 2.2 + (z > 0 ? Math.max(0, z - 20) * .08 : 0) && z > 0) continue;
      const s = 1.15 + rnd() * 1.7; q.setFromEuler(e.set(0, rnd() * 6, 0)); M.compose(v3.set(x, 0, z), q, sc.set(s, s * (.95 + rnd() * .5), s)); mesh.setMatrixAt(i++, M);
    }
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  }

  // ---------- sky ----------
  scene.add(new T.Mesh(new T.SphereGeometry(300, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;${NOISE}void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec3 c=mix(vec3(.030,.044,.115),vec3(.004,.006,.02),smoothstep(0.,.42,y));
      vec2 p=vec2(atan(n.x,-n.z),n.y)*95.;vec2 i=floor(p);float s=h21(i);vec2 o=fract(p)-.5-.35*(vec2(h21(i+9.),h21(i+4.))-.5);c+=step(.93,s)*exp(-dot(o,o)*70.)*vec3(.7,.8,1.)*(.12+.8*fract(s*91.))*smoothstep(.04,.3,y);gl_FragColor=vec4(c,1.);}`
  })));

  // ---------- chimney smoke and falling snow ----------
  const PUFFS = 6, sp = new Float32Array(301 * PUFFS * 3), sa = new Float32Array(301 * PUFFS * 4);
  smoke.forEach((o, i) => { for (let k = 0; k < PUFFS; k++) { const j = i * PUFFS + k; sp.set([o.p.x, o.p.y, o.p.z], j * 3); sa.set([o.c.x + 11.5, o.c.z + 11, k / PUFFS + o.c.r, o.c.r], j * 4); } });
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('a', new T.BufferAttribute(sa, 4));
  const px = { value: 800 };
  const smokeMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...U, px },
    vertexShader: `attribute vec4 a;uniform sampler2D uGrid;uniform float uT,px;varying float v;varying float vr;void main(){float t=fract(uT*.085+a.z);float l=texelFetch(uGrid,ivec2(a.xy),0).r*2.;
      vec3 p=position+vec3(.55*t*t+.07*sin(uT*.7+a.w*40.+t*5.),t*1.35,-.18*t);v=clamp(l,0.,1.)*smoothstep(0.,.12,t)*pow(1.-t,1.6);vr=t;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(px*(.09+.42*t)/-m.z,220.);v*=smoothstep(60.,18.,-m.z);}`,
    fragmentShader: 'varying float v,vr;void main(){vec2 q=gl_PointCoord-.5;float d=1.-smoothstep(.0,.5,length(q));gl_FragColor=vec4(mix(vec3(.42,.3,.24),vec3(.17,.2,.32),smoothstep(0.,.4,vr)),d*d*v*.32);}'
  });
  const sm = new T.Points(sg, smokeMat); sm.frustumCulled = false; scene.add(sm);
  const NF = 1700, fp = new Float32Array(NF * 3); for (let i = 0; i < NF * 3; i++) fp[i] = rnd();
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.BufferAttribute(fp, 3));
  const flakeMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: U.uT, px, c: { value: new T.Vector3() }, B: { value: 14 } },
    vertexShader: `uniform float uT,px,B;uniform vec3 c;varying float v;void main(){vec3 p=position;p.y-=uT*(.035+.03*fract(p.x*37.));p.x+=.03*sin(uT*.5+p.z*30.)+uT*.008;p=fract(p-c/B)*B-B*.5+c;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=clamp(px*.02*B/14./d,1.,16.);v=smoothstep(.5,1.6,d)*(1.-smoothstep(B*.3,B*.5,d))*step(0.,p.y);}`,
    fragmentShader: 'varying float v;void main(){float d=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(vec3(.75,.82,1.),d*v*.55);}'
  });
  const flakes = new T.Points(fg, flakeMat); flakes.frustumCulled = false; flakes.visible = !calm; scene.add(flakes);

  // ---------- lens: depth of field, bloom, film ----------
  let rt, half, half2, mips = [];
  const L = { a: { value: null }, z: { value: null }, b: { value: null }, m: { value: null }, tx: { value: new T.Vector2() }, foc: { value: 6 }, ap: { value: .02 }, nf: { value: new T.Vector2(.2, 400) }, asp: { value: 1 }, t: U.uT, dim: { value: 0 }, exp: { value: 1 }, k: { value: 1 } };
  const COC = `uniform sampler2D a,z,b,m;uniform vec2 tx,nf;uniform float foc,ap,asp,t,dim,exp1,k;
    float dist(vec2 u){float d=texture2D(z,u).x*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-d*(nf.y-nf.x));}
    float coc(vec2 u){float d=dist(u);return clamp(ap*(d-foc)/d,-.02,.02);}`;
  const mk = (f, bl) => fs(COC + f, { a: L.a, z: L.z, b: L.b, m: L.m, tx: L.tx, nf: L.nf, foc: L.foc, ap: L.ap, asp: L.asp, t: L.t, dim: L.dim, exp1: L.exp, k: L.k }, bl);
  const mDown = mk('void main(){vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec2 o=(vec2(i&1,i>>1)-.5)*tx;vec3 s=min(texture2D(a,vUv+o).rgb,vec3(24.));float q=1./(1.+max(s.r,s.g)*.25);c+=s*q;w+=q;}gl_FragColor=vec4(c/w,coc(vUv));}');
  const mBokeh = mk(`void main(){vec4 c=texture2D(a,vUv);float C=abs(c.a);vec3 s=c.rgb;float w=1.,near=max(-c.a,0.);const float N=44.;
    float r0=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    if(ap>.0001)for(float i=1.;i<=N;i++){float r=sqrt(i/N)*.02,g=i*2.39996+r0*.35;vec4 q=texture2D(a,vUv+vec2(cos(g)/asp,sin(g))*r);
      float qc=q.a>0.?min(q.a,max(C*1.6,.0006)):-q.a;float v=smoothstep(r-.0022,r+.0012,qc);s+=q.rgb*v;w+=v;near=max(near,q.a<0.?-q.a*smoothstep(r-.003,r+.001,-q.a):0.);}
    gl_FragColor=vec4(s/w,near);}`);
  const mBright = mk('void main(){vec3 c=texture2D(a,vUv).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.55,2.2,l),1.);}');
  const mHalf = mk('void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++)c+=texture2D(a,vUv+(vec2(i&1,i>>1)-.5)*2.*tx).rgb;gl_FragColor=vec4(c*.25,1.);}');
  const mUp = mk('void main(){vec3 c=texture2D(a,vUv).rgb*4.;for(int i=-1;i<=1;i+=2){c+=2.*texture2D(a,vUv+vec2(i,0)*tx).rgb+2.*texture2D(a,vUv+vec2(0,i)*tx).rgb;c+=texture2D(a,vUv+vec2(i,i)*tx).rgb+texture2D(a,vUv+vec2(i,-i)*tx).rgb;}gl_FragColor=vec4(c/16.*.8,1.);}', T.AdditiveBlending);
  const mOut = mk(`${NOISE}
    vec3 film(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){vec4 q=texture2D(b,vUv);float C=max(abs(coc(vUv)),q.a);vec3 c=mix(texture2D(a,vUv).rgb,q.rgb,smoothstep(.0007,.0028,C)*k);
      c+=texture2D(m,vUv).rgb*.17;vec2 e=vUv-.5;c*=1.-dot(e,e)*.75;c*=exp1;
      c=film(c);float g=dot(c,vec3(.3,.59,.11));c=mix(vec3(g),c,1.12);c=mix(c,c*vec3(.92,.97,1.1),(1.-smoothstep(0.,.35,g))*.6);
      c=mix(c,vec3(.010,.013,.03),dim);c=pow(max(c,0.),vec3(1./2.2));
      c+=(h21(gl_FragCoord.xy+fract(t)*61.)-.5)*.028;gl_FragColor=vec4(c,1.);}`);

  const mMix = fs('uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=vec4(mix(texture2D(a,vUv).rgb,texture2D(b,vUv).rgb,k),1.);}', { a: L.a, b: L.b, k: L.k });
  let fresh, trail = [], ti = 0, streak = 0, wasBlur = false;
  let W = 1, H = 1, quality = 1, vw = 0, vh = 0;
  function size() {
    vw = canvas.clientWidth || innerWidth; vh = canvas.clientHeight || innerHeight;
    let d = Math.min(window.devicePixelRatio || 1, 2) * quality; d = Math.min(d, Math.sqrt(2.6e6 / (vw * vh))); if (opts.dpr) d = opts.dpr;
    W = Math.max(2, Math.round(vw * d)); H = Math.max(2, Math.round(vh * d)); gl.setSize(W, H, false);
    [rt, half, half2, fresh, ...trail, ...mips].forEach(r => { if (r) { r.depthTexture && r.depthTexture.dispose(); r.dispose(); } });
    const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false };
    rt = new T.WebGLRenderTarget(W, H, { ...o, depthBuffer: true, samples: opts.samples ?? (d > 1.6 ? 2 : 4) }); rt.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType);
    const flat8 = { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }; fresh = new T.WebGLRenderTarget(W, H, flat8); trail = [0, 1].map(() => new T.WebGLRenderTarget(W, H, flat8)); wasBlur = false;
    const hw = W >> 1 || 1, hh = H >> 1 || 1; half = new T.WebGLRenderTarget(hw, hh, o); half2 = new T.WebGLRenderTarget(hw, hh, o); mips = [];
    for (let i = 0, a = hw, b = hh; i < 6 && b > 6 && a > 6; i++) { mips.push(new T.WebGLRenderTarget(a, b, o)); a >>= 1; b >>= 1; }
    px.value = H; tall = vw / vh < .85; shotKeys = keys();
  }

  // ---------- camera shots ----------
  let tall = false, shotKeys;
  const hx = HERO.x * S, hz = HERO.z * S;
  function keys() {
    const a = vw / vh, fit = (r, fov, share) => r / Math.tan(fov * Math.PI / 360) / Math.min(a * share, 1);
    const K = (t, yaw, pitch, dist, fov, ap, fog, ox, oy, foc, ex) => ({ v: [t[0], t[1], t[2], yaw, pitch, Math.log(dist), fov, ap, fog, ox, oy, foc || 1, ex || 1] });
    return {
      ask: tall ? K([hx, .62, hz], 0, .19, 7.4, 34, .11, .024, 0, -.50) : K([hx, .62, hz], .02, .105, 6.6, 31, .11, .024, .44, -.40),
      lock: tall ? K([hx, .56, hz], 0, .16, 5.6, 34, .10, .024, 0, -.50) : K([hx, .56, hz], .02, .10, 5.1, 31, .10, .024, .46, -.34),
      over: tall ? K([0, 0, .5], 0, 1.24, fit(13.6, 36, 1), 36, 0, .0022, 0, -.29, 1, 1.25) : K([0, 0, .4], 0, 1.16, fit(15.4, 34, .62), 34, 0, .0022, .33, -.02, 1, 1.25),
      near: tall ? K([hx, .5, hz], -.42, .36, 7.2, 34, .1, .02, .0, .40) : K([hx, .5, hz], -.5, .30, 6.4, 31, .1, .02, .38, -.05),
      wide: tall ? K([hx - 1, .3, hz - 2], .5, .42, 17, 36, .06, .014, 0, .30) : K([hx - 2, .3, hz - 2], .55, .36, 16, 34, .06, .014, .3, -.02),
      far: K([0, .5, 2], -.25, .3, 36, 34, .02, .011, tall ? 0 : .1, tall ? .1 : 0),
    };
  }
  const ease = x => .5 - .5 * Math.cos(Math.PI * Math.max(0, x)), mixK = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  let cur = null, tween = null, shot = 'ask', path = null, pathP = 0, now = 0, dim = 0, dimTo = 0;
  function goal() {
    if (path) { const n = path.length - 1, p = Math.max(0, Math.min(n, pathP)), i = Math.min(n - 1, Math.floor(p)), f = p - i; return n < 1 ? shotKeys[path[0]].v : mixK(shotKeys[path[i]].v, shotKeys[path[i + 1]].v, f * f * (3 - 2 * f)); }
    return shotKeys[shot].v;
  }
  function moveCam(dt) {
    const g = goal();
    if (!cur) cur = g.slice();
    streak = 0;
    if (tween) { tween.t += dt; const k = Math.min(1, tween.t / tween.d); if (tween.d > 3 && k > 0) streak = Math.exp(-dt / .07) * Math.min(1, 1.6 * Math.sin(Math.PI * k));   // motion blur on long moves, so the rows of windows glide instead of strobing
      cur = mixK(tween.from, g, ease(k)); if (k >= 1) tween = null; }
    else cur = mixK(cur, g, calm ? 1 : 1 - Math.exp(-dt * 4.5));
    const [tx, ty, tz, yaw, pitch, ld, fov, ap, fog, ox, oy, foc, ex] = cur, d = Math.exp(ld), sway = calm ? 0 : 1;
    const y = yaw + sway * .022 * Math.sin(now * .23), p = pitch + sway * .006 * Math.sin(now * .31);
    cam.position.set(tx + Math.sin(y) * Math.cos(p) * d, ty + Math.sin(p) * d, tz + Math.cos(y) * Math.cos(p) * d);
    cam.up.set(0, 1, 0); cam.lookAt(tx, ty, tz); cam.fov = fov; cam.aspect = vw / vh; cam.near = Math.max(.2, d * .03); cam.far = 420; cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = -ox; cam.projectionMatrix.elements[9] = -oy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    scene.fog.density = fog; L.foc.value = d * foc; L.ap.value = ap * .16; L.nf.value.set(cam.near, cam.far); L.exp.value = ex;
    flakeMat.uniforms.c.value.copy(cam.position).addScaledVector(v3.set(tx, ty, tz).sub(cam.position).normalize(), 6);
    const high = Math.max(0, Math.min(1, (d - 14) / 25)); moon.intensity = 1.5 - 1.08 * high; sky.intensity = .85 - .5 * high;
  }

  // ---------- lights: knocking and going out ----------
  let wave = -1, dirty = true;
  function lights(dt) {
    let any = dirty; dirty = false;
    if (wave >= 0) { wave += dt; if (wave > 4.2) wave = -1; any = true; }
    for (const c of cells) {
      const i = c.i; let l = lit[i];
      if (when[i] >= 0) {
        when[i] -= dt; any = true;
        if (when[i] < 0) { want[i] = 0; fade[i] = calm ? 0 : .001; when[i] = -1; }
      }
      if (fade[i] > 0) { fade[i] += dt / 1.1; const k = Math.min(1, fade[i]); l = 1 - k * k * (3 - 2 * k); if (k === 1) fade[i] = 0; any = true; }   // one smooth dim, never a flicker
      else if (Math.abs(want[i] - l) > .003) { l += (want[i] - l) * Math.min(1, dt * 6); any = true; } else l = want[i];
      lit[i] = l;
      let out = l;
      if (wave >= 0) { const d = Math.hypot(c.x - HERO.x, c.z - HERO.z - 1) * .17, u = wave - d; if (u > 0 && u < .9) out *= 1 + .5 * Math.sin(u / .9 * Math.PI) ** 2; }
      gd[c.gi] = Math.min(255, out * 127.5);
    }
    if (any) { gridTex.needsUpdate = true; pass(bake, light); }
  }

  function draw() {
    gl.setRenderTarget(rt); gl.render(scene, cam);
    L.z.value = rt.depthTexture; L.asp.value = W / H; L.dim.value = dim;
    L.a.value = rt.texture; L.tx.value.set(1 / W, 1 / H); pass(mDown, half);
    L.a.value = half.texture; pass(mBokeh, half2);
    L.a.value = half2.texture; pass(mBright, mips[0]);
    for (let i = 1; i < mips.length; i++) { L.a.value = mips[i - 1].texture; L.tx.value.set(.5 / mips[i - 1].width, .5 / mips[i - 1].height); pass(mHalf, mips[i]); }
    gl.autoClear = false;
    for (let i = mips.length - 1; i > 0; i--) { L.a.value = mips[i].texture; L.tx.value.set(1 / mips[i].width, 1 / mips[i].height); pass(mUp, mips[i - 1]); }
    gl.autoClear = true;
    L.a.value = rt.texture; L.b.value = half2.texture; L.m.value = mips[0].texture; L.k.value = 1;
    if (streak < .02) { wasBlur = false; pass(mOut, null); return; }
    pass(mOut, fresh); L.a.value = fresh.texture; L.b.value = trail[ti].texture; L.k.value = wasBlur ? streak : 0; pass(mMix, trail[1 - ti]); ti = 1 - ti; wasBlur = true;
    L.a.value = L.b.value = trail[ti].texture; L.k.value = 0; pass(mMix, null); L.k.value = 1;
  }
  let idle = false, stale = false, last = 0, slow = 0, count = 0, dead_ = false;
  function frame(dt) { now += dt; U.uT.value = calm ? 3 : now; dim += (dimTo - dim) * (calm ? 1 : Math.min(1, dt * 4)); moveCam(dt); lights(dt); draw(); }
  function loop(ts) {
    if (dead_) return; requestAnimationFrame(loop); if (document.hidden || idle) { last = 0; return; }
    const raw = last ? (ts - last) / 1000 : .016; last = ts; if (stale) { stale = false; size(); } frame(Math.min(raw, .12));
    if (raw < .3 && ++count > 20) { slow += raw; if (count === 65) { if (slow / 45 > .026 && quality > .45) { if (tween || when.some(t => t >= 0) || fade.some(t => t > 0)) { slow = 0; count = 21; return; } quality *= .78; stale = true; } slow = 0; count = 21; } }
  }

  size(); gl.shadowMap.needsUpdate = true; frame(.001);
  addEventListener('resize', () => { if (canvas.clientWidth === vw && canvas.clientHeight === vh) return; if (opts.manual) { size(); frame(.001); } else stale = true; });
  canvas.addEventListener('webglcontextlost', ev => { ev.preventDefault(); dead_ = true; opts.lost && opts.lost(); });
  if (!opts.manual) requestAnimationFrame(loop);

  return {
    houses: cells.length, dead: cells.filter(c => c.dead).length, frame,
    shot(name, seconds) { path = null; shot = name; if (cur && seconds && !calm) tween = { from: cur.slice(), t: 0, d: seconds }; else { tween = null; cur = null; } },
    path(list, p, seconds, wait = 0) { if (seconds && !calm && cur) tween = { from: cur.slice(), t: -wait, d: seconds }; path = list; pathP = p; },
    at(p) { pathP = p; },
    dim(v) { dimTo = v; },
    pause(v) { idle = v; },
    knock() { wave = 0; },
    out(first, over) {                                  // the red house first, then the other 37, faster and faster
      const rest = cells.filter(c => c.dead && !c.hero).sort((a, b) => (a.r * 91 % 1) - (b.r * 91 % 1));
      if (calm || over === 0) { cells.forEach(c => { if (c.dead) { want[c.i] = lit[c.i] = 0; when[c.i] = -1; } }); dirty = true; return; }
      when[cells.find(c => c.hero).i] = .35; rest.forEach((c, i) => { when[c.i] = first + over * Math.pow((i + 1) / rest.length, .62); });
    },
    relight() { want.fill(1); when.fill(-1); fade.fill(0); dirty = true; },
    darkNow: () => cells.filter(c => lit[c.i] < .05).length
  };
}
window.Town = { start, cells };
})();
