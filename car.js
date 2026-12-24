// Машинка: кузов строится по сечениям, стёкла, фары и швы рисует шейдер
import * as T from './three.module.min.js';

const box = document.getElementById('car');
const cv = box.querySelector('canvas');
const still = matchMedia('(prefers-reduced-motion:reduce)').matches;

// плавная кривая через точки [x, y]
const curve = pts => x => {
  const n = pts.length;
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 0; while (x > pts[i + 1][0]) i++;
  const d = k => (pts[k + 1][1] - pts[k][1]) / (pts[k + 1][0] - pts[k][0]);
  const m = k => { if (k === 0) return d(0); if (k === n - 1) return d(n - 2); const a = d(k - 1), b = d(k); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m(i) + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m(i + 1);
};
const FW = 1.27, RW = -1.35;
let S, top, belt, low, wide, R, ARCH; // текущая машина
const CARS = {
  choco: {
    id: 'choco', color: '#5b3220', metal: .45, R: .345, dy: 0, cy: .55, tum: .46, sx: 0, spokes: 7, split: .13, plates: [.45, .62],
    top: [[-2.12, .97], [-2.02, 1.03], [-1.86, 1.2], [-1.66, 1.37], [-1.3, 1.435], [-.4, 1.475], [.1, 1.455], [.36, 1.39], [.7, 1.2], [1.02, 1.015], [1.2, .965], [1.6, .9], [1.95, .81], [2.12, .74]],
    belt: [[-2.12, .9], [-1.5, .955], [-.3, .92], [.9, .885], [1.5, .82], [1.95, .73], [2.12, .67]],
    low: [[-2.12, .3], [-1.8, .23], [-1, .2], [1, .2], [1.8, .21], [2.12, .25]],
    wide: [[-2.12, .8], [-1.7, .875], [-1.2, .9], [0, .885], [1.2, .9], [1.75, .865], [2.12, .78]],
    A: 'vec2(.86,.965),vec2(.40,1.265),vec2(.12,1.335),vec2(-.33,1.345),vec2(-.33,.965)',
    B: 'vec2(-.42,.965),vec2(-.42,1.345),vec2(-1.02,1.32),vec2(-1.34,1.22),vec2(-1.27,1.0)',
    pillar: '1.155', rear: 'vec2(-1.67,1.045)', bar: 'vec2(.90,.940),vec2(-1.27,.972)', plast: 'ink(p.y-.262)',
    face: `vec2 H[5]=vec2[5](vec2(.50,.628),vec2(.53,.700),vec2(.80,.755),vec2(.86,.73),vec2(.76,.632));
float hd=ink(poly(f,H)-.012)*fr;
float hin=ink(min(distance(f,vec2(.61,.672))-.027,distance(f,vec2(.72,.69))-.029))*fr;
float gr=ink(max(abs(p.y-.555)-.052,az-(.40-.5*abs(p.y-.555)))-.012)*fr;
float low=ink(max(abs(p.y-.345)-.045,az-.62)-.014)*fr;
float slat=step(.5,fract(p.y*34.));
float chr=ink(abs(max(abs(p.y-.555)-.052,az-(.40-.5*abs(p.y-.555)))-.018)-.006)*fr;
float fog=ink(distance(f,vec2(.70,.42))-.034)*fr,fogr=ink(abs(distance(f,vec2(.70,.42))-.043)-.007)*fr;`, tail: `vec2 K[5]=vec2[5](vec2(.44,.80),vec2(.44,.885),vec2(.70,.925),vec2(.90,.93),vec2(.90,.80));
float tl=ink(poly(f,K)-.012)*re;
float tin=ink(abs(p.y-.86)-.012)*tl;
float dif=ink(max(p.y-.38,az-.60)-.01)*re;`
  },
  asphalt: {
    id: 'asphalt', color: '#5a626c', metal: .62, R: .37, dy: .1, cy: .62, tum: .37, sx: -.15, spokes: 5, split: .2, plates: [.475, .7], rails: true,
    top: [[-2.12, 1.0], [-2.04, 1.09], [-1.95, 1.28], [-1.82, 1.47], [-1.5, 1.555], [-.5, 1.6], [.1, 1.585], [.34, 1.52], [.7, 1.32], [1.0, 1.145], [1.18, 1.085], [1.6, 1.035], [1.95, .96], [2.12, .89]],
    belt: [[-2.12, .97], [-1.5, 1.04], [-.3, 1.0], [.9, .97], [1.5, .93], [1.95, .86], [2.12, .8]],
    low: [[-2.12, .37], [-1.8, .3], [-1, .26], [1, .26], [1.8, .28], [2.12, .33]],
    wide: [[-2.12, .84], [-1.7, .895], [-1.2, .915], [0, .9], [1.2, .915], [1.75, .885], [2.12, .82]],
    A: 'vec2(.84,1.05),vec2(.40,1.375),vec2(.12,1.45),vec2(-.33,1.462),vec2(-.33,1.05)',
    B: 'vec2(-.42,1.05),vec2(-.42,1.462),vec2(-1.25,1.44),vec2(-1.55,1.33),vec2(-1.47,1.085)',
    pillar: '1.256', rear: 'vec2(-1.80,1.15)', bar: 'vec2(.88,1.024),vec2(-1.47,1.058)', plast: 'max(ink(p.y-.41),ink(dw-ARCH-.055)*step(.6,az))',
    // своё лицо: тонкая полоска света, фары ниже и решётка из сердечек
    face: `float hd=ink(length(max(abs(f-vec2(.71,.665))-vec2(.075,.028),0.))-.022)*fr;
float hin=max(ink(min(distance(f,vec2(.665,.665)),distance(f,vec2(.755,.665)))-.03),0.)*fr;
float drl=ink(seg(f,vec2(.47,.80),vec2(.83,.835))-.012)*fr;
float bx=max(abs(p.y-.665)-.085,az-(.52-.35*abs(p.y-.665)));
float gr=ink(bx-.012)*fr;
float low=ink(max(abs(p.y-.375)-.03,az-.60)-.014)*fr;
vec2 hq=vec2(p.z,p.y-.665)*13.;hq.x+=.5*mod(floor(hq.y),2.);hq=(fract(hq)-vec2(.5,.45))*3.1;
float hv=pow(max(dot(hq,hq)-1.,-1.),3.)-hq.x*hq.x*hq.y*hq.y*hq.y;if(dot(hq,hq)<1.)hv=-pow(1.-dot(hq,hq),3.)-hq.x*hq.x*hq.y*hq.y*hq.y;
float hearts=step(hv,0.)*gr*step(bx,-.012);
float slat=0.;float chr=max(ink(abs(bx-.018)-.006)*fr,hearts);
float fog=drl,fogr=0.;`,
    tail: `vec2 tb=abs(f-vec2(.765,.955))-vec2(.045,.12);float td=length(max(tb,0.))+min(max(tb.x,tb.y),0.);
float tl=ink(td-.025)*re;
float tin=ink(abs(td)-.009)*tl;
float dif=ink(max(p.y-.46,az-.62)-.01)*re;`
  }
};
function use(id) { S = CARS[id]; top = curve(S.top); belt = curve(S.belt); low = curve(S.low); wide = curve(S.wide); R = S.R; ARCH = S.R + .06; }

function bodyGeo() {
  const NX = 300, NS = 150, pos = [], idx = [];
  for (let i = 0; i <= NX; i++) {
    const u = i / NX, x = -2.12 + 4.24 * (.5 - .5 * Math.cos(Math.PI * u));
    const e = Math.min(1, Math.min(x + 2.12, 2.12 - x) / .13);
    const s = Math.pow(1 - Math.pow(1 - e, 2.6), 1 / 2.6);
    const cy = S.cy, yt = top(x), yb = belt(x), yl = low(x), w = wide(x);
    for (let j = 0; j <= NS; j++) {
      const a = -Math.PI / 2 + Math.PI * j / NS; // половина сечения: низ, бок, верх
      const c = Math.abs(Math.cos(a)), q = Math.abs(Math.sin(a));
      let y, z;
      if (a < 0) {
        const n = 5.5; z = w * Math.pow(c, 2 / n); y = yb - (yb - yl) * Math.pow(q, 2 / n);
        const k = (y - yl) / (yb - yl); z *= 1 - .05 * Math.pow(1 - k, 2) - .02 * Math.exp(-Math.pow((k - .42) / .14, 2));
      } else {
        const h = yt - yb, n = 2.3 + 2.3 * Math.min(1, h / .4);
        z = w * Math.pow(c, 2 / n); y = yb + h * Math.pow(q, 2 / n);
        z *= 1 - S.tum * Math.max(0, y - yb - .02);
      }
      y = cy + (y - cy) * (.62 + .38 * s); z *= .86 + .14 * s;
      // рельеф: расширители арок, плечевая линия, подштамповка дверей
      const wd = Math.min(Math.hypot(x - FW, y - R), Math.hypot(x - RW, y - R)), k2 = Math.min(1, z / (w * .9));
      if (k2 > .8 && y < .95 + S.dy) z += .03 * Math.exp(-Math.pow((wd - ARCH - .025) / .055, 2)) + .014 * Math.exp(-Math.pow((y - S.dy - .8 + .02 * x) / .022, 2)) * s - .016 * Math.exp(-Math.pow((y - S.dy - .52) / .07, 2)) * Math.max(0, 1 - Math.pow(Math.abs(x + .05) / .85, 6));
      const end = Math.pow(Math.abs(x) / 2.12, 6);
      const px = x - Math.sign(x) * end * .3 * Math.pow(Math.abs(z) / .85, 2.4);
      pos.push(px, y, z);
    }
  }
  const row = NS + 1;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NS; j++) { const a = i * row + j, b = a + row; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  // торцы
  for (const [i, f] of [[0, 1], [NX, 0]]) {
    const c = pos.length / 3; pos.push(i ? 2.125 : -2.125, .55, 0);
    for (let j = 0; j < NS; j++) { const a = i * row + j; f ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1); }
  }
  // вторая половина зеркально
  const n = pos.length / 3, m = idx.length;
  for (let i = 0; i < n; i++) pos.push(pos[i * 3], pos[i * 3 + 1], -pos[i * 3 + 2]);
  for (let i = 0; i < m; i += 3) idx.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals();
  // на шве посередине нормаль не смотрит вбок
  const N = g.attributes.normal, P = g.attributes.position, v = new T.Vector3();
  for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i)) < 1e-4) { v.set(N.getX(i), N.getY(i), 0).normalize(); N.setXYZ(i, v.x, v.y, 0); }
  return g;
}

// высота кузова над точкой (x, z)
function skin(x, z) {
  const yb = belt(x), h = top(x) - yb, n = 2.3 + 2.3 * Math.min(1, h / .4); let y = yb + h;
  for (let i = 0; i < 12; i++) { const k = Math.min(1, Math.abs(z) / (wide(x) * (1 - S.tum * Math.max(0, y - yb - .02)))); y = yb + h * Math.pow(1 - Math.pow(k, n), 1 / n); }
  return y;
}

function extras() {
  const g = new T.Group(), std = (color, metalness, roughness) => new T.MeshStandardMaterial({ color, metalness, roughness });
  const black = std('#120e11', .1, .5), cream = std('#f0d8cc', 0, .7), dark = std('#2a1a1a', 0, .85);
  const put = (geo, m, x, y, z, ry = 0, rz = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(0, ry, rz); g.add(o); return o; };
  const soft = (l, h, w, q) => { // мягкая подушка
    const a = new T.Shape(), x = l / 2 - q, y = h / 2 - q; a.absarc(x, y, q, 0, Math.PI / 2); a.absarc(-x, y, q, Math.PI / 2, Math.PI); a.absarc(-x, -y, q, Math.PI, Math.PI * 1.5); a.absarc(x, -y, q, Math.PI * 1.5, Math.PI * 2);
    const e = new T.ExtrudeGeometry(a, { depth: w - .06, bevelEnabled: true, bevelSize: .02, bevelThickness: .03, bevelSegments: 4, curveSegments: 8 }); e.translate(0, 0, -(w - .06) / 2); return e;
  };
  // салон
  put(new T.BoxGeometry(2.3, .04, 1.3), dark, -.3, .5, 0);
  for (const z of [.36, -.36]) { put(soft(.46, .13, .46, .05), cream, .02, .68, z); put(soft(.12, .52, .46, .05), cream, -.24, .93, z, 0, .2); put(soft(.085, .12, .24, .035), cream, -.315, 1.262, z, 0, .2); }
  put(soft(.44, .13, 1.2, .05), cream, -.9, .68, 0); put(soft(.12, .46, 1.2, .05), cream, -1.14, .92, 0, 0, .2);
  for (const z of [.38, 0, -.38]) put(soft(.075, .1, .22, .03), cream, -1.2, 1.18, z, 0, .2);
  put(soft(.36, .2, 1.36, .07), dark, .74, .86, 0);
  const st = put(new T.TorusGeometry(.155, .016, 12, 40), std('#ff4f8b', 0, .5), .44, .98, -.36, Math.PI / 2); st.rotation.order = 'YXZ'; st.rotation.x = -.35;
  put(new T.SphereGeometry(.045, 20, 14), dark, .45, .975, -.36);
  put(soft(.03, .055, .2, .012), black, .33, 1.31, 0);
  for (const o of g.children) o.position.y += S.dy; // салон по высоте кузова
  // дворники лежат на стекле
  const rod = (pts, q, m) => g.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(([x, z, d = .012]) => new T.Vector3(x, skin(x, z) + d, z))), 24, q, 8), m));
  for (const z of [.02, -.56]) { rod([[.985, z + .5], [.955, z + .3], [.93, z + .1], [.915, z]], .007, black); rod([[1.03, z + .42], [.99, z + .33], [.955, z + .25, .02]], .009, black); }
  // спойлер со стоп-сигналом
  const N = 40, P = [], I = [];
  for (let i = 0; i <= N; i++) { const z = (i / N - .5) * 1.16, c = 1 - Math.pow(Math.abs(z) / .6, 6) * .5; const ys = skin(-1.5 + S.sx, z);
    P.push(-1.42 + S.sx, ys + .001, z, -1.55 + S.sx, ys + .022 * c, z, -1.78 + S.sx + .06 * z * z, ys - .012, z, -1.785 + S.sx + .06 * z * z, ys - .035, z, -1.55 + S.sx, ys - .05, z); }
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k, b = a + 5; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const sp = new T.BufferGeometry(); sp.setAttribute('position', new T.Float32BufferAttribute(P, 3)); sp.setIndex(I); sp.computeVertexNormals();
  g.add(new T.Mesh(sp, new T.MeshPhysicalMaterial({ color: S.color, metalness: S.metal, roughness: .36, clearcoat: 1, side: T.DoubleSide })));
  put(new T.BoxGeometry(.012, .014, .34), new T.MeshStandardMaterial({ color: '#c0142c', emissive: '#ff1030', emissiveIntensity: .5 }), -1.787 + S.sx, skin(-1.5 + S.sx, 0) - .024, 0);
  // рейлинги
  if (S.rails) { const m = std('#d9dbe0', .85, .28); for (const k of [1, -1]) { const at = x => .6 * k; rod([[.12, at(), .0], [.02, at(), .035], [-.5, at(), .042], [-1.1, at(), .038], [-1.5, at(), .0]], .017, m); } }
  // антенна и выхлоп
  const fin = new T.Shape(); fin.moveTo(-.09, 0); fin.quadraticCurveTo(-.07, .07, -.05, .075); fin.quadraticCurveTo(0, .02, .1, 0); fin.closePath();
  put(new T.ExtrudeGeometry(fin, { depth: .012, bevelEnabled: true, bevelSize: .008, bevelThickness: .012, bevelSegments: 3 }), black, -1.2, top(-1.2) - .004, -.006);
  const ex = put(new T.CylinderGeometry(.036, .036, .16, 28, 1, true), new T.MeshStandardMaterial({ color: '#dcdce0', metalness: 1, roughness: .2, side: T.DoubleSide }), -1.94, .275 + S.dy * .8, .5, 0, Math.PI / 2); ex.name = 'exhaust';
  return g;
}

const lamp = { value: 0 };
function paint() {
  const S0 = S, A0 = ARCH, m = new T.MeshPhysicalMaterial({ color: S.color, metalness: S.metal, roughness: .36, clearcoat: 1, clearcoatRoughness: .04, side: T.DoubleSide, transparent: true });
  m.customProgramCacheKey = () => S0.id;
  m.onBeforeCompile = s => {
    const S = S0, R = S0.R, ARCH = A0, dy = S0.dy.toFixed(3);
    s.uniforms.uLamp = lamp;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vO=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vP;varying vec3 vO;uniform float uLamp;
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float poly(vec2 p,vec2 v[5]){float d=1e9,s=1.;for(int i=0;i<5;i++){vec2 a=v[i],b=v[(i+4)%5];d=min(d,seg(p,a,b));
 bvec3 c=bvec3(p.y>=a.y,p.y<b.y,(b-a).x*(p.y-a.y)>(b-a).y*(p.x-a.x));if(all(c)||all(not(c)))s=-s;}return s*d;}
float ink(float d){float w=max(fwidth(d),.0008);return 1.-smoothstep(-w*.7,w*.7,d);}
float gGlass,gTrim,gHead,gTail,gChr;`)
      .replace('#include <map_fragment>', `
vec3 p=vP;float az=abs(p.z);
float dw=min(distance(p.xy,vec2(${FW},${R})),distance(p.xy,vec2(${RW},${R})));
if(dw<${ARCH.toFixed(3)}&&az>.5)discard;
float side=step(.42,abs(vO.z));
// боковые стёкла
vec2 A[5]=vec2[5](${S.A});
vec2 B[5]=vec2[5](${S.B});
float dg=min(poly(p.xy,A),poly(p.xy,B))-.014;
float sg=ink(dg)*side;
float frame=ink(min(dg-.022,max(abs(p.x+.375)-.05,abs(p.y-${S.pillar})-.19)))*side;
// лобовое и заднее
float zf=mix(.555,.70,smoothstep(.40,1.0,p.x));
float ws=ink(max(max(.40-p.x-.05*az*az,p.x+.16*az*az-1.01),az-zf))*step(.2,vO.y)*step(.9,p.y);
float rg=ink(max(max(p.x-${S.rear}.x,${S.rear}.y-p.y),az-.56))*step(p.x,-1.5);
// перед
float fr=step(1.55,p.x),re=step(p.x,-1.5);
vec2 f=vec2(az,p.y);
${S.face}
// зад
${S.tail}
// швы дверей, капота, багажника
vec2 dq=p.xy-vec2(0.,${dy});
float ln=min(seg(dq,vec2(.80,.95),vec2(.80,.36)),seg(dq,vec2(.80,.36),vec2(-.95,.33)));
ln=min(ln,seg(dq,vec2(-.375,.96),vec2(-.375,.34)));
ln=min(ln,seg(dq,vec2(-1.16,.97),vec2(-.93,.70)));ln=min(ln,seg(dq,vec2(-.93,.70),vec2(-.95,.33)));
float gap=ink(ln-.0045)*step(.6,abs(vO.z));
float hood=ink(abs(az-mix(.60,.70,smoothstep(1.9,1.1,p.x)))-.004)*step(1.08,p.x)*step(p.x,1.93)*step(.5,vO.y);
float hatch=ink(abs(az-.70)-.004)*re*step(p.y,1.0+${dy})*step(.5+${dy}*.6,p.y)*step(az,.72)*step(vO.x,-.4);
hatch=max(hatch,ink(abs(p.y-.49-${dy}*.6)-.004)*re*step(az,.70));
gap=max(gap,max(hood,hatch)*(1.-hd)*(1.-tl));
float plast=${S.plast.replace('ARCH', ARCH.toFixed(3))};
gGlass=max(sg,max(ws,rg));gTrim=max(max(frame,plast),max(max(gr,low),dif))*(1.-gGlass);gHead=hd;gTail=tl;gChr=chr;
vec3 col=diffuseColor.rgb;
col=mix(col,vec3(.012),gTrim);col=mix(col,vec3(.05),max(gr,low)*slat);
col=mix(col,vec3(.016,.013,.016),gGlass);col=mix(col,vec3(.75),chr);
col=mix(col,vec3(.05),hd);col=mix(col,vec3(.9),hin*hd);
col=mix(col,vec3(.30,.004,.012),tl);col=mix(col,vec3(.01),gap*.9);
float bar=ink(seg(p.xy,${S.bar})-.008)*side*(1.-gGlass);
col=mix(col,vec3(.8),bar);gChr=max(gChr,bar);
col=mix(col,vec3(.85),max(fog,fogr));gChr=max(gChr,fogr);
if(!gl_FrontFacing){col=vec3(.035,.022,.022);gChr=0.;gTail=0.;}
diffuseColor.rgb=col;diffuseColor.a=mix(1.,gl_FrontFacing?.5:.12,gGlass);gHead=max(hin*hd,fog*.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(roughness,.65,gTrim),.05,max(gGlass,max(gHead,gChr)));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mix(mix(metalness,0.,max(gTrim,max(gGlass,gTail))),.9,gChr);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.93,.8)*gHead*uLamp*4.+vec3(1.,.03,.06)*(gTail*.12+tin*1.4)*(uLamp+.12);')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>');
  };
  return m;
}

function wheel() {
  const g = new T.Group(), std = (color, metalness, roughness) => new T.MeshStandardMaterial({ color, metalness, roughness });
  const tyre = new T.Mesh(new T.LatheGeometry([[.215, -.1], [.27, -.108], [.31, -.1], [.325, -.075], [.325, .075], [.31, .1], [.27, .108], [.215, .1]].map(a => new T.Vector2(...a)), 56), std('#17131a', 0, .82));
  tyre.rotation.x = Math.PI / 2; g.add(tyre);
  const sil = std('#eeeef0', .8, .26);
  const lip = new T.Mesh(new T.TorusGeometry(.215, .013, 10, 56), sil); lip.position.z = .095; g.add(lip);
  const barrel = new T.Mesh(new T.CylinderGeometry(.215, .2, .17, 48, 1, true), new T.MeshStandardMaterial({ color: '#5a5358', metalness: .7, roughness: .4, side: T.DoubleSide })); barrel.rotation.x = Math.PI / 2; g.add(barrel);
  const back = new T.Mesh(new T.CircleGeometry(.21, 40), std('#1c181c', .2, .8)); back.position.z = -.02; g.add(back);
  const disc = new T.Mesh(new T.CylinderGeometry(.14, .14, .015, 40), std('#8d888c', .9, .35)); disc.rotation.x = Math.PI / 2; disc.position.z = .01; g.add(disc);
  const sh = new T.Shape(); sh.moveTo(-.013, .03); sh.lineTo(-.011, .214); sh.lineTo(.011, .214); sh.lineTo(.013, .03); sh.closePath();
  const sg = new T.ExtrudeGeometry(sh, { depth: .016, bevelEnabled: true, bevelSize: .004, bevelThickness: .007, bevelSegments: 3 });
  for (let i = 0; i < S.spokes; i++) for (const o of [-S.split, S.split]) { const m = new T.Mesh(sg, sil); m.rotation.z = i * Math.PI * 2 / S.spokes + o; m.position.z = .068; g.add(m); }
  const bolt = new T.CylinderGeometry(.006, .006, .01, 10);
  for (let i = 0; i < 5; i++) { const m = new T.Mesh(bolt, back.material), q = i * Math.PI * .4; m.rotation.x = Math.PI / 2; m.position.set(.034 * Math.cos(q), .034 * Math.sin(q), .1); g.add(m); }
  const cal = new T.Mesh(new T.TorusGeometry(.142, .026, 10, 24, 1.1), std('#ff4f8b', .1, .45)); cal.position.z = .02; cal.rotation.z = .6; g.add(cal);
  for (const [q, w] of [[.262, .0035], [.3, .003]]) { const m = new T.Mesh(new T.TorusGeometry(q, w, 6, 64), tyre.material); m.position.z = .106; g.add(m); }
  const hub = new T.Mesh(new T.CylinderGeometry(.046, .052, .03, 32), sil); hub.rotation.x = Math.PI / 2; hub.position.z = .083; g.add(hub);
  const cap = new T.Mesh(new T.CircleGeometry(.024, 24), std('#ff4f8b', .1, .4)); cap.position.z = .1015; g.add(cap);
  return g;
}

function bow() {
  const g = new T.Group(), m = new T.MeshPhysicalMaterial({ color: '#ff4f8b', roughness: .38, sheen: 1, sheenColor: new T.Color('#ffd0e0'), side: T.DoubleSide });
  const ribbon = (pts, w0, w1) => { // лента вдоль кривой
    const c = new T.CatmullRomCurve3(pts.map(a => new T.Vector3(...a))), n = 48, p = [], ix = [];
    for (let i = 0; i <= n; i++) { const q = c.getPoint(i / n), w = w0(i / n) / 2; for (let k = 0; k <= 4; k++) p.push(q.x, q.y + .012 * Math.cos((k - 2) * .7), q.z + (k / 2 - 1) * w); }
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 5 + k; ix.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
    const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(p, 3)); b.setIndex(ix); b.computeVertexNormals(); return new T.Mesh(b, m);
  };
  const puff = t => .09 + .17 * Math.sin(Math.PI * t);
  for (const s of [1, -1]) {
    g.add(ribbon([[0, .07, 0], [.16 * s, .2, 0], [.34 * s, .25, 0], [.42 * s, .15, 0], [.32 * s, .05, 0], [.14 * s, .04, 0], [0, .05, 0]], puff));
    g.add(ribbon([[0, .05, 0], [.14 * s, .035, .14], [.27 * s, .03, .27], [.38 * s, .012, .36]], t => .08 + .09 * t));
  }
  const k = new T.Mesh(new T.SphereGeometry(.075, 28, 20), m); k.scale.set(.85, .8, 1.05); k.position.y = .075; g.add(k);
  return g;
}

function plate() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 116; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 116); x.strokeStyle = '#4a1029'; x.lineWidth = 7; x.strokeRect(8, 8, 496, 100);
  x.fillStyle = '#4a1029'; x.font = '800 74px Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('НАСТЮША', 256, 63);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return new T.Mesh(new T.BoxGeometry(.46, .105, .012), [0, 0, 0, 0, 1, 0].map(f => new T.MeshStandardMaterial(f ? { map: t, roughness: .5 } : { color: '#ddd' })));
}

function build(id) {
  use(id);
  const car = new T.Group();
  const shell = new T.Mesh(bodyGeo(), paint()); shell.renderOrder = 3; car.add(shell, extras());
  const dark = new T.MeshStandardMaterial({ color: '#0d0a0d', roughness: 1, side: T.DoubleSide });
  const brown = new T.MeshPhysicalMaterial({ color: S.color, metalness: S.metal, roughness: .36, clearcoat: 1 });
  for (const x of [FW, RW]) for (const s of [1, -1]) {
    const w = wheel(); w.scale.set(R / .325, R / .325, 1); w.position.set(x, R, .775 * s); if (s < 0) w.rotation.y = Math.PI; car.add(w);
    const tub = new T.Mesh(new T.CylinderGeometry(ARCH + .003, ARCH + .003, .36, 48, 1, true, Math.PI / 2, Math.PI), dark); tub.rotation.x = Math.PI / 2; tub.position.set(x, R, .68 * s); car.add(tub);
    const wall = new T.Mesh(new T.CircleGeometry(ARCH + .005, 40, -.28, Math.PI + .56), dark); wall.position.set(x, R, .505 * s); car.add(wall);
  }
  for (const s of [1, -1]) {
    const m = new T.Mesh(new T.SphereGeometry(1, 32, 20), brown); m.scale.set(.075, .062, .115); m.position.set(.7, 1.0 + S.dy, .985 * s); car.add(m);
    const gl = new T.Mesh(new T.CircleGeometry(1, 28), new T.MeshStandardMaterial({ color: '#cfd6de', metalness: 1, roughness: .05 })); gl.scale.set(.088, .044, 1); gl.rotation.y = -Math.PI / 2; gl.position.set(.655, 1.0 + S.dy, .985 * s); car.add(gl);
    const arm = new T.Mesh(new T.BoxGeometry(.06, .025, .12), dark); arm.position.set(.7, .965 + S.dy, .88 * s); car.add(arm);
    for (const x of [-.2, -.98]) { const h = new T.Mesh(new T.CapsuleGeometry(.0135, .15, 6, 14), brown); h.rotation.z = Math.PI / 2; h.position.set(x, .835 + S.dy, (wide(x) + .008) * s); car.add(h); }
  }
  const pf = plate(); pf.rotation.y = Math.PI / 2; pf.position.set(2.135, S.plates[0], 0); car.add(pf);
  const pr = plate(); pr.rotation.y = -Math.PI / 2; pr.position.set(-2.138, S.plates[1], 0); car.add(pr);
  const b = bow(); b.position.set(-.35, top(-.35) - .006, 0); b.rotation.y = Math.PI / 2; b.scale.setScalar(1.25); car.add(b);
  return car;
}

const ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.12;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, .1, 60);

{ // студия, которая отражается в лаке
  const e = new T.Scene(), add = (w, h, x, y, z, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  e.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.MeshBasicMaterial({ color: '#b98294', side: T.BackSide })));
  add(9, 3, 0, 9, 0, '#fff', 7); add(12, 2, 0, 5, 9, '#fff', 5); add(12, 2, 0, 5, -9, '#ffe3ec', 4); add(3, 5, 11, 4, 2, '#fff', 4); add(3, 5, -11, 4, -2, '#ffd3e0', 4);
  const g = new T.Mesh(new T.CircleGeometry(18, 32), new T.MeshBasicMaterial({ color: '#7d3a50' })); g.rotation.x = -Math.PI / 2; g.position.y = -1.2; e.add(g);
  const pm = new T.PMREMGenerator(ren); scene.environment = pm.fromScene(e, .02).texture; pm.dispose();
}
const sun = new T.DirectionalLight('#fff4ee', 1.5); sun.position.set(3, 6, 4); scene.add(sun);

const spin = new T.Group(); scene.add(spin);
const garage = {}; let shown = null;
function pick(id) { if (!garage[id]) { garage[id] = build(id); spin.add(garage[id]); } for (const k in garage) garage[k].visible = k === id; shown = id; }
pick('choco');
{ // круглый подиум и мягкая тень
  const pod = new T.Mesh(new T.CylinderGeometry(2.62, 2.7, .16, 96), new T.MeshStandardMaterial({ color: '#ffeef4', roughness: .75 })); pod.position.y = -.083; spin.add(pod);
  const rim = new T.Mesh(new T.TorusGeometry(2.63, .022, 10, 120), new T.MeshStandardMaterial({ color: '#ff4f8b', roughness: .4 })); rim.rotation.x = Math.PI / 2; rim.position.y = -.01; spin.add(rim);
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.translate(256, 128); x.scale(1, .5);
  const g = x.createRadialGradient(0, 0, 60, 0, 0, 250); g.addColorStop(0, 'rgba(40,14,24,.9)'); g.addColorStop(.6, 'rgba(40,14,24,.55)'); g.addColorStop(1, 'rgba(40,14,24,0)'); x.fillStyle = g; x.fillRect(-256, -256, 512, 512);
  const s = new T.Mesh(new T.PlaneGeometry(4.9, 2.35), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })); s.rotation.x = -Math.PI / 2; s.position.y = .004; spin.add(s);
}

let near = 1, nearTo = 1, yaw = -.7, tilt = .2, vy = 0, auto = !still, held = null, lit = false, seen = true, last = 0;
function draw() {
  spin.rotation.y = yaw;
  const wideView = cam.aspect, d = Math.max(7.9, 12 / wideView) * (1 + .5 * Math.max(0, tilt - .2)) * near;
  cam.position.set(0, .55 + d * Math.sin(tilt), d * Math.cos(tilt)); cam.lookAt(0, .55, 0);
  ren.render(scene, cam);
}
function size() {
  const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
  ren.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); draw();
}
const ro = new ResizeObserver(size); ro.observe(box); size();
const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; }); io.observe(box);
function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; requestAnimationFrame(loop);
  if (!seen) return;
  near += (nearTo - near) * Math.min(1, dt * 6);
  const goal = lit ? 1 : 0, l0 = lamp.value; lamp.value += (goal - lamp.value) * Math.min(1, dt * 10);
  if (held === null) { yaw += vy * dt; vy *= Math.exp(-3 * dt); if (auto) yaw += dt * .35; }
  if (auto || held !== null || Math.abs(vy) > .002 || Math.abs(l0 - lamp.value) > .0005 || Math.abs(near - nearTo) > .001) draw();
}
if (!window.__still) requestAnimationFrame(loop);
window.__car = (y, t, l, n) => { near = n || 1; yaw = y; tilt = t; lamp.value = l || 0; draw(); };

let px, py, pt;
cv.addEventListener('pointerdown', e => { held = e.pointerId; cv.setPointerCapture(held); px = e.clientX; py = e.clientY; pt = e.timeStamp; auto = false; vy = 0; box.classList.add('used'); });
cv.addEventListener('pointermove', e => {
  if (e.pointerId !== held) return;
  const dx = (e.clientX - px) * .009, dt = Math.max(1, e.timeStamp - pt) / 1000;
  yaw += dx; vy = vy * .6 + dx / dt * .4; tilt = Math.max(.03, Math.min(1.25, tilt + (e.clientY - py) * .005)); px = e.clientX; py = e.clientY; pt = e.timeStamp;
});
const drop = e => { if (e.pointerId === held) { held = null; if (e.timeStamp - pt > 90) vy = 0; } };
cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
cv.addEventListener('keydown', e => {
  const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (!k) return;
  e.preventDefault(); auto = false; yaw += k[0]; tilt = Math.max(.03, Math.min(1.25, tilt + k[1])); draw();
});
document.getElementById('lights').addEventListener('click', e => { lit = !lit; e.currentTarget.textContent = lit ? 'Выключить фары' : 'Включить фары'; e.currentTarget.setAttribute('aria-pressed', lit); });
document.getElementById('zoom').addEventListener('click', e => { nearTo = nearTo === 1 ? .74 : 1; e.currentTarget.textContent = nearTo === 1 ? 'Рассмотреть ближе' : 'Отойти подальше'; });
for (const b of document.querySelectorAll('[data-car]')) b.addEventListener('click', () => { pick(b.dataset.car); for (const o of document.querySelectorAll('[data-car]')) o.setAttribute('aria-pressed', o === b); for (const t of document.querySelectorAll('[data-say]')) t.hidden = t.dataset.say !== b.dataset.car; draw(); });
let ac;
document.getElementById('horn').addEventListener('click', () => {
  ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
  for (const at of [0, .24]) for (const f of [415, 523]) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .015); g.gain.setValueAtTime(.16, t + .13); g.gain.linearRampToValueAtTime(0, t + .18); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .2);
  }
});
box.classList.add('ready');
