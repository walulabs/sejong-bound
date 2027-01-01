import * as THREE from 'three';
import type { TruckModel } from './vehicles';
import { localRect, view } from './view';
type Spot = { id: string; rt: THREE.WebGLRenderTarget; quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; pos: [number, number, number]; look: [number, number, number]; fov: number; rear: boolean };
/** 화면 고정 거울 3개(좌, 우, 후방). 위치와 크기는 HUD의 DOM 프레임(#mL, #mR, #mB)을 그대로 따른다 */
export class Mirrors {
  on = true; private spots: Spot[]; private cam = new THREE.PerspectiveCamera(34, 1, .3, 420); private scene = new THREE.Scene(); private ortho = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1); private k = 0; private n = 0; private a = new THREE.Vector3(); private b = new THREE.Vector3(); private exp = { value: 1 };
  constructor(private m: TruckModel, private perFrame: number, samples: number) {
    const mk = (id: string, w: number, h: number, pos: Spot['pos'], look: Spot['look'], fov: number, rear = false): Spot => {
      const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, e: this.exp, sz: { value: new THREE.Vector2(1, 1) } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform sampler2D t;uniform float e;uniform vec2 sz;varying vec2 vU;
vec3 rrt(vec3 v){vec3 a=v*(v+.0245786)-.000090537;vec3 b=v*(.983729*v+.4329510)+.238081;return a/b;}
void main(){vec3 c=texture2D(t,vec2(1.-vU.x,vU.y)).rgb*e*1.25/.6;
c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=rrt(c);c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);
c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
vec2 q=abs((vU-.5)*sz)-sz*.5+12.;float d=length(max(q,0.))-12.;gl_FragColor=vec4(c,1.-smoothstep(-1.,.5,d));}` });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); quad.frustumCulled = false; this.scene.add(quad); return { id, rt, quad, pos, look, fov, rear }; };
    this.spots = [mk('mL', 400, 560, [-1.66, 2.85, -4.7], [-3.5, 1.15, 12], 36), mk('mR', 400, 560, [1.66, 2.85, -4.7], [3.5, 1.15, 12], 36), mk('mB', 880, 240, [0, 3.7, 12.45], [0, 1.2, 30], 24, true)];
    // 운전석의 실물 거울도 같은 화면을 쓴다 (고정 거울을 껐을 때)
    m.mirrors.forEach((w, i) => { (w.material as THREE.MeshBasicMaterial).map = this.spots[i].rt.texture; });
  }
  /** 메인 렌더 전에 거울 시야를 번갈아 갱신 */
  capture(r: THREE.WebGLRenderer, scene: THREE.Scene, cab: boolean) {
    if (!this.on && !cab) return; const M = this.m, keep = [M.cabBody.visible, M.cabin.visible]; M.cabBody.visible = M.cabin.visible = false; M.mirrors.forEach(x => { x.visible = false; }); M.tractor.updateMatrixWorld(true); M.trailer.updateMatrixWorld(true); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; const list = this.on ? this.spots.filter(s => s.quad.visible) : this.spots.slice(0, 2);
    for (let i = 0; i < Math.min(this.perFrame, list.length); i++) { const s = list[this.k++ % list.length], base = s.rear ? M.trailer : M.tractor; this.cam.fov = s.fov; this.cam.aspect = this.on ? s.rt.width / s.rt.height : .484; this.cam.updateProjectionMatrix(); this.cam.position.copy(base.localToWorld(this.a.set(...s.pos))); this.cam.lookAt(base.localToWorld(this.b.set(...s.look))); r.setRenderTarget(s.rt); r.clear(); r.render(scene, this.cam); }
    r.setRenderTarget(null); r.shadowMap.autoUpdate = au; [M.cabBody.visible, M.cabin.visible] = keep; M.mirrors.forEach(x => { x.visible = cab && !this.on; });
  }
  /** 후처리 뒤 화면 위에 합성 */
  draw(r: THREE.WebGLRenderer) {
    if (!this.on) return; if (this.n++ % 20 === 0) { const { w, h } = view; this.ortho.right = w; this.ortho.top = h; this.ortho.updateProjectionMatrix(); for (const s of this.spots) { const b = localRect(document.getElementById(s.id)!); s.quad.visible = b.width > 0; s.quad.scale.set(Math.max(1, b.width), Math.max(1, b.height), 1); s.quad.position.set(b.left + b.width / 2, h - b.top - b.height / 2, 0); s.quad.material.uniforms.sz.value.set(b.width, b.height); } }
    this.exp.value = r.toneMappingExposure; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.scene, this.ortho); r.autoClear = ac;
  }
  relayout() { this.n = 0; }
}
