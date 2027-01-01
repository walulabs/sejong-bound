import * as THREE from 'three';
import { Tree } from '@dgreenheck/ez-tree';
import { U } from './util';
import { isTouch } from './touch';
export interface TreeKind { meshes: { geo: THREE.BufferGeometry; mat: THREE.Material }[]; impostor: THREE.Material; w: number; h: number }
export const NEAR = 75;
const wind = (m: THREE.Material, leaf: boolean) => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
  .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n float ph=instanceMatrix[3].x+instanceMatrix[3].z;transformed.x+=sin(uTime*1.3+ph+position.y*.2)*position.y*position.y*.00035${leaf ? '+sin(uTime*5.+position.x*2.+position.z)*.03' : ''};\n#endif`); }; };
/** ez-tree로 수목을 만들고 원거리용 임포스터를 즉석에서 굽는다 */
export async function makeTrees(renderer: THREE.WebGLRenderer): Promise<TreeKind[]> {
  await new Promise<void>(r => { const M = THREE.DefaultLoadingManager; const t = setInterval(() => { if (ready()) { clearInterval(t); r(); } }, 80); let n = 0; const ready = () => ++n > 100 || (loadDone && n > 2); let loadDone = false; M.onLoad = () => { loadDone = true; }; setTimeout(() => { loadDone = true; }, 4000); });
  const out: TreeKind[] = [];
  for (const [preset, seed, hgt] of [['Pine Medium', 11, 13], ['Oak Medium', 5, 11], ['Ash Medium', 21, 12], ['Aspen Medium', 9, 9]] as [string, number, number][]) {
    const t = new Tree(); t.loadPreset(preset); t.options.seed = seed;
    t.options.branch.sections = Object.fromEntries(Object.entries(t.options.branch.sections).map(([k, v]) => [k, Math.max(3, Math.round((v as number) * 0.5))]));
    t.options.branch.segments = Object.fromEntries(Object.entries(t.options.branch.segments).map(([k, v]) => [k, Math.max(3, Math.round((v as number) * 0.6))]));
    t.options.leaves.count = Math.ceil(t.options.leaves.count * 1.1); t.options.leaves.size *= 1.4; t.generate(); t.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(t), k = hgt / box.max.y; const meshes: TreeKind['meshes'] = [];
    t.traverse((o: THREE.Mesh) => { if (!o.isMesh || !o.geometry.attributes.position?.count) return; const g = o.geometry.clone().applyMatrix4(o.matrixWorld).scale(k, k, k); const src = o.material as THREE.MeshPhongMaterial; const leaf = !!src.alphaTest || src.side === THREE.DoubleSide;
      const mat = new THREE.MeshStandardMaterial({ map: src.map, normalMap: leaf ? null : src.normalMap, color: leaf ? new THREE.Color(0.6, 0.64, 0.36) : src.color.clone().multiplyScalar(0.8), roughness: 0.85, alphaTest: leaf ? 0.5 : 0, side: leaf ? THREE.DoubleSide : THREE.FrontSide }); wind(mat, leaf);
      if (leaf) { const P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i++) { const v = new THREE.Vector3(P.getX(i), P.getY(i) - hgt * 0.45, P.getZ(i)).normalize(); N.setXYZ(i, v.x, v.y * 0.7 + 0.35, v.z); } }
      meshes.push({ geo: g, mat }); });
    // 임포스터 베이크
    const W = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * k, H = hgt * 1.02, rt = new THREE.WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: isTouch ? 0 : 4, type: THREE.HalfFloatType });
    const sc = new THREE.Scene(); for (const m of meshes) { const b = new THREE.MeshBasicMaterial({ map: (m.mat as any).map, color: (m.mat as any).color, alphaTest: (m.mat as any).alphaTest, side: THREE.DoubleSide, vertexColors: true });
      const P = m.geo.attributes.position, col = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const r = Math.hypot(P.getX(i), P.getZ(i)) / (W / 2), q = 0.35 + 0.45 * Math.min(1, r) + 0.35 * P.getY(i) / H; col.fill(q, i * 3, i * 3 + 3); } const g = m.geo.clone(); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); sc.add(new THREE.Mesh(g, b)); }
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H, 0, -50, 50); const old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha(), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x1c2a0e, 0); renderer.clear(); renderer.render(sc, cam); renderer.setRenderTarget(null); renderer.setClearColor(old, oa); renderer.toneMapping = tm;
    rt.texture.anisotropy = 4;
    const im = new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.32, alphaToCoverage: true, roughness: 0.95, side: THREE.DoubleSide });
    im.onBeforeCompile = s => { s.uniforms.uNear = NEAR_U; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uNear;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{vec4 wc=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);if(distance(wc.xz,cameraPosition.xz)<uNear)transformed*=0.;}`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal=normalize(vNormal);nonPerturbedNormal=normal;'); };
    out.push({ meshes, impostor: im, w: W, h: H });
  }
  return out;
}
export const NEAR_U = { value: NEAR };
/** 교차 평면 2장. 법선은 바깥+위로 기울여 구형처럼 음영 */
export function crossGeo() {
  const p: number[] = [], n: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let k = 0; k < 2; k++) { const c = k ? 0 : 1, s = k ? 1 : 0, b = p.length / 3; for (const [x, y] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { p.push(x * c, y, x * s); const v = new THREE.Vector3(x * c * 1.2, 0.35 + y * 0.6, x * s * 1.2).normalize(); n.push(v.x, v.y, v.z); uv.push(x + .5, y); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
