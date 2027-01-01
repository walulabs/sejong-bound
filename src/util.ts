import * as THREE from 'three';
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a: number, b: number) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
export function rng(seed: number) { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x: number, y: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise2(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); }
export const fbm2 = (x: number, y: number) => noise2(x, y) * 0.55 + noise2(x * 2.1 + 5, y * 2.1 + 9) * 0.3 + noise2(x * 4.3 + 11, y * 4.3 + 3) * 0.15;

/** 공유 유니폼: 밤 정도, 젖은 정도, 시간, 터널 안 여부 */
export const U = { uNight: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 }, uBrake: { value: 0 }, uBlink: { value: 0 } };
export const EM = { none: 0, head: 1, tail: 2, always: 3, beacon: 4, window: 5, brake: 6 } as const;

export interface Mat { c: number; r?: number; m?: number; em?: number; paint?: boolean }
const _c = new THREE.Color(), _v = new THREE.Vector3(), _n = new THREE.Matrix3();
/** 여러 부품을 정점색+재질속성(rough, metal, emissive종류, 도색여부)으로 한 메시에 합치는 빌더 */
export class GB {
  p: number[] = []; n: number[] = []; c: number[] = []; a: number[] = []; i: number[] = [];
  add(g: THREE.BufferGeometry, mat: Mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    return this.addM(g, mat, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  }
  addM(g: THREE.BufferGeometry, mat: Mat, M: THREE.Matrix4) {
    const P = g.attributes.position, N = g.attributes.normal, b = this.p.length / 3; _n.getNormalMatrix(M); _c.setHex(mat.c);
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(M); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, k).applyMatrix3(_n).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(_c.r, _c.g, _c.b); this.a.push(mat.r ?? 0.6, mat.m ?? 0, mat.em ?? 0, mat.paint ? 1 : 0);
    }
    const flip = M.determinant() < 0;
    const push = (a: number, c: number, d: number) => flip ? this.i.push(b + a, b + d, b + c) : this.i.push(b + a, b + c, b + d);
    if (g.index) for (let k = 0; k < g.index.count; k += 3) push(g.index.getX(k), g.index.getX(k + 1), g.index.getX(k + 2));
    else for (let k = 0; k < P.count; k += 3) push(k, k + 1, k + 2);
    return this;
  }
  box(w: number, h: number, d: number, mat: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return this.add(BOX, mat, x, y, z, rx, ry, rz, w, h, d); }
  cyl(r: number, h: number, mat: Mat, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { return this.add(CYL, mat, x, y, z, rx, ry, rz, r, h, r); }
  /** 둘레가 점 목록인 단면들을 이어 붙인 로프트 (차체용). 면 단위 법선 대신 부드러운 법선 사용 */
  loft(sections: [number, number, number][][], mat: Mat, caps = true) {
    const m = sections[0].length, pos: number[] = [], idx: number[] = [];
    for (const s of sections) for (const q of s) pos.push(...q);
    for (let a = 0; a + 1 < sections.length; a++) for (let b = 0; b < m; b++) { const c = (b + 1) % m, A = a * m + b, B = a * m + c, C = (a + 1) * m + b, D = (a + 1) * m + c; idx.push(A, C, B, B, C, D); }
    if (caps) for (const [o, rev] of [[0, false], [(sections.length - 1) * m, true]] as [number, boolean][]) for (let b = 1; b + 1 < m; b++) rev ? idx.push(o, o + b + 1, o + b) : idx.push(o, o + b, o + b + 1);
    let vol = 0; for (let k = 0; k < idx.length; k += 3) { const [a, b, c] = [idx[k] * 3, idx[k + 1] * 3, idx[k + 2] * 3]; vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); }
    if (vol < 0) for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g = creased(g, 0.6); return this.add(g, mat);
  }
  get empty() { return !this.i.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i); return g;
  }
}
/** 각도 임계값 기준으로 법선을 부드럽게/날카롭게 */
export function creased(g: THREE.BufferGeometry, ang: number) {
  const q = g.index ? g.toNonIndexed() : g, P = q.attributes.position, n = P.count, F: THREE.Vector3[] = [], map = new Map<string, number[]>();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); F.push(b.clone().cross(c));
    for (let k = 0; k < 3; k++) { const key = [P.getX(i + k), P.getY(i + k), P.getZ(i + k)].map(v => Math.round(v * 1e3)).join(); (map.get(key) ?? map.set(key, []).get(key)!).push(i / 3); }
  }
  const N = new Float32Array(n * 3), cos = Math.cos(ang);
  for (let i = 0; i < n; i++) {
    const f = F[(i / 3) | 0], key = [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 1e3)).join(); a.set(0, 0, 0);
    const fl = f.length() || 1; for (const k of map.get(key)!) { const o = F[k], l = o.length() || 1; if (o.dot(f) / (l * fl) >= cos) a.add(o); }
    a.normalize(); N.set([a.x, a.y, a.z], i * 3);
  }
  q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return q;
}
export const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 20), SPH = new THREE.SphereGeometry(1, 20, 14);
export const RBOX = (w: number, h: number, d: number, r: number) => {
  const s = new THREE.Shape(), a = w / 2 - r, b = h / 2 - r; s.moveTo(-a, -b - 0); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 3, steps: 1 }); g.translate(0, 0, -d / 2 + r); return creased(g, 0.5);
};

/** GB 지오메트리용 만능 PBR 재질 */
export function uberMaterial(o: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...o });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aMat;varying vec4 vMat;varying vec3 vOP;')
      .replace('#include <color_vertex>', `vMat=aMat;vOP=position;vColor=vec4(color.rgb,1.);
#ifdef USE_INSTANCING_COLOR
 if(aMat.w>.5)vColor.rgb*=instanceColor.rgb;
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat;varying vec3 vOP;uniform float uNight,uBrake,uBlink,uWet;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vMat.x,vMat.x*.6,uWet*.6);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;')
      .replace('#include <emissivemap_fragment>', `float em=floor(vMat.z+.5);vec3 ec=diffuseColor.rgb;
 if(em==1.)totalEmissiveRadiance+=ec*mix(.25,14.,uNight);
 else if(em==2.)totalEmissiveRadiance+=ec*mix(.08,2.6,uNight);
 else if(em==3.)totalEmissiveRadiance+=ec*3.;
 else if(em==4.)totalEmissiveRadiance+=ec*12.*step(.5,uBlink);
 else if(em==5.)totalEmissiveRadiance+=ec*uNight*.9;
 else if(em==6.)totalEmissiveRadiance+=ec*(mix(.05,1.6,uNight)+uBrake*7.);`);
  };
  m.customProgramCacheKey = () => 'uber';
  return m;
}
const loader = new THREE.TextureLoader();
export function tex(name: string, srgb: boolean) { const t = loader.load(`./tex/${name}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
