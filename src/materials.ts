import * as THREE from 'three';
import { U, tex } from './util';
const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15;}`;

/** 도로: 아스팔트 PBR + 실제 규격 차선(고속도로 10/10m, 시내 3/5m, 청색 버스전용차로) + 젖은 노면 + 가로등 빛 */
export function roadMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: tex('asphalt_02_d', true), normalMap: tex('asphalt_02_n', false), roughnessMap: tex('asphalt_02_r', false), normalScale: new THREE.Vector2(0.55, 0.55) });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR;attribute vec4 aF;varying vec4 vR;varying vec4 vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR;vF=aF;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vR;varying vec4 vF;uniform float uNight,uWet,uTime;${NOISE}
float ln2(float d,float w,float f){return (1.-smoothstep(w-f*.5,w+f,abs(d)))*min(1.,w*3./max(f,1e-4));}`)
      .replace('#include <map_fragment>', `
 float L=vR.x,S=vR.y,W=vR.z,med=vR.w;bool opp=L<-W-med*.5;float lo=opp?-(L+2.*W+med):L;float u=lo+W;
 vec2 gp=vMapUv*5.;
 vec3 c1=texture2D(map,vMapUv).rgb,c2=texture2D(map,vMapUv*.31+.37).rgb;vec3 alb=mix(c1,c2,.45);
 float gr=dot(alb,vec3(.33));alb=mix(vec3(gr),alb,.35)*.62;
 float big=fb(gp*.06),med2=fb(gp*.5);alb*=.72+.5*big;alb*=.9+.2*med2;
 float lx=mod(u,3.5)-1.75;float trk=exp(-pow((abs(lx)-.95)/.34,2.));bool onLane=u>0.&&u<2.*W;
 if(onLane){alb*=1.-.2*trk*(.5+big);alb*=1.-.16*exp(-pow(lx/.3,2.));}
 // 보수 흔적과 균열
 vec2 pc=floor(vec2(u/3.5,S/25.));float ph=h21(pc+floor(vF.w));if(onLane&&ph>.86){alb*=.74+.1*ph;}
 float ck=abs(fb(gp*.35+9.)-.5);alb*=1.-.45*(1.-smoothstep(.0,.006+fwidth(ck),ck))*step(.55,big);
 float fu=max(fwidth(vR.x),1e-4),fs=max(fwidth(vR.y),1e-4);float joint=vF.x>.5?ln2(mod(S,100.)-50.,.05,fs):0.;alb*=1.-.5*joint;
 float k=floor(u/3.5+.5),mk=0.;vec3 mc=vec3(.78);float per=vF.x>.5?20.:8.,on=vF.x>.5?10.:3.;
 float dash=smoothstep(0.,.1,mod(S,per))*(1.-smoothstep(on,on+.1,mod(S,per)));
 bool sw=vF.y<0.;
 if(!sw){
 if(k>.5&&k*3.5<2.*W-1.7)mk=ln2(u-k*3.5,.075,fu)*dash;
 if(vF.y>.5&&k==1.){mk=max(ln2(u-3.36,.06,fu),ln2(u-3.64,.06,fu));mc=vec3(.04,.16,.62);}
 float re=ln2(u-2.*W+.1,.09,fu);if(re>mk){mk=re;mc=vec3(.78);}
 float le=vF.x>.5?ln2(u-.15,.085,fu):max(ln2(L+W+med*.5-.14,.06,fu),ln2(L+W+med*.5+.14,.06,fu));if(le>mk){mk=le;mc=vec3(.78,.5,.06);}
 if(vF.x<.5&&vF.z<1.5&&onLane){float q=mod(S,200.);float z=step(97.,q)*step(q,101.)*(smoothstep(.0,.04,mod(u,1.)-.0)*(1.-smoothstep(.5,.54,mod(u,1.))));if(!opp)z=max(z,step(93.5,q)*step(q,94.));mk=max(mk,z);if(z>.1)mc=vec3(.78);}
 }else{ // 보도 블록
  vec2 b=gp*vec2(2.5,5.);b.x+=.5*mod(floor(b.y),2.);vec2 e=abs(fract(b)-.5);float jn=smoothstep(.44,.5,max(e.x,e.y));alb=mix(vec3(.2,.192,.18),vec3(.23,.17,.14),step(.7,h21(floor(b))))*(1.-.35*jn)*(.8+.3*big);
 }
 float wear=smoothstep(.18,.5,fb(gp*1.7)+.12);mk*=mix(.45,1.,wear);
 alb=mix(alb,mc*(.85+.2*med2),mk);
 float pud=uWet*(1.-vF.z*0.)*smoothstep(.42,.62,fb(gp*.13+2.)+.18*(onLane?trk:0.));
 alb*=mix(1.,.55,uWet*(vF.w<0.?0.:1.));
 diffuseColor.rgb=alb;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=clamp(texture2D(roughnessMap,vMapUv).g*1.05,.5,1.);roughnessFactor-=.12*(onLane?trk:0.);roughnessFactor=mix(roughnessFactor,.38,uWet);roughnessFactor=mix(roughnessFactor,.06,pud);roughnessFactor=mix(roughnessFactor,.55,mk*(1.-uWet)*.6);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal=normalize(mix(normal,nonPerturbedNormal,clamp(pud+uWet*.35,0.,1.)));`)
      .replace('#include <emissivemap_fragment>', `
 if(vF.z>.5){float q=mod(S,40.)-20.;float e1=abs(L-W)-3.;float p=exp(-q*q/190.-e1*e1/60.);float e2=abs(L+3.*W+med)-3.;p+=exp(-q*q/190.-e2*e2/60.);
 totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.83,.62)*p*1.5*(vF.z>1.5?1.25:uNight);}
 totalEmissiveRadiance+=diffuseColor.rgb*mk*uNight*.05;`);
  };
  return m;
}
/** 지형: 풀/숲/논밭/도시 바닥 스플랫 */
export function groundMaterial() {
  const g = tex('leafy_grass_d', true), f = tex('forrest_ground_01_d', true), e = tex('brown_mud_leaves_01_d', true);
  const m = new THREE.MeshStandardMaterial({ map: g, normalMap: tex('leafy_grass_n', false), roughness: 0.95, normalScale: new THREE.Vector2(0.8, 0.8) });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { tF: { value: f }, tE: { value: e } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aS;varying vec3 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aS;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vS;uniform sampler2D tF,tE;uniform float uWet,uNight;${NOISE}`)
      .replace('#include <map_fragment>', `
 vec2 wp=vMapUv*4.;float big=fb(wp*.02),mid=fb(wp*.13);float far=smoothstep(40.,400.,length(vViewPosition));
 vec3 gA=mix(texture2D(map,vMapUv).rgb,texture2D(map,vMapUv*.23+.3).rgb,mix(.35,.9,far));
 gA*=mix(vec3(.5,.66,.34),vec3(.8,.8,.46),big);
 vec3 fA=mix(texture2D(tF,vMapUv).rgb,texture2D(tF,vMapUv*.21).rgb,.5);vec3 canopy=mix(vec3(.022,.045,.014),vec3(.06,.09,.026),fb(wp*.16)*.6+.5*vn(wp*.55));
 fA=mix(fA*vec3(.7,.75,.55),canopy,smoothstep(70.,330.,length(vViewPosition)));
 // 논: 구획마다 색이 다르고 두렁이 있다
 vec2 rp=mat2(.94,.34,-.34,.94)*wp;vec2 pl=vec2(rp.x/62.,rp.y/27.);float ph=h21(floor(pl)+3.);vec2 pe=min(fract(pl),1.-fract(pl))*vec2(62.,27.);float dk=1.-smoothstep(.5,1.3,min(pe.x,pe.y));
 float row=.85+.15*sin(rp.y*6.283/.6)*(1.-far);vec3 pA=mix(vec3(.13,.19,.035),vec3(.3,.27,.07),ph)*row*(.75+.5*mid);if(ph>.85)pA=texture2D(tE,vMapUv).rgb*.6;pA=mix(pA,gA*.8,dk);
 vec3 cA=vec3(.15,.146,.138)*(.75+.4*mid);
 vec3 alb=gA;float w=mid*.5-.25;alb=mix(alb,pA,smoothstep(.45,.6,vS.y+w*.2));alb=mix(alb,fA,smoothstep(.35,.65,vS.x+w));alb=mix(alb,cA,smoothstep(.4,.6,vS.z+w*.6));
 diffuseColor.rgb=alb*mix(1.,.68,uWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.97,.6,uWet);');
  };
  return m;
}
/** 건물 파사드: kind 0 아파트 1 오피스 2 상가 3 공장 */
export function buildingMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aB;varying vec4 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB=aB;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vB;uniform float uNight,uWet;${NOISE}
float glass,lit;vec3 litC;float bx(float a,float b,float x){float f=fwidth(x);return smoothstep(a-f,a+f,x)*(1.-smoothstep(b-f,b+f,x));}`)
      .replace('#include <map_fragment>', `
 float u=vB.x,v=vB.y,H=abs(vB.z),kd=floor(vB.w),sd=fract(vB.w);bool roof=vB.z<0.;glass=0.;lit=0.;litC=vec3(1.,.78,.5);
 vec3 alb=vec3(.5);float dist=length(vViewPosition);float det=1.-smoothstep(350.,1100.,dist);
 if(roof){alb=mix(vec3(.16,.25,.17),vec3(.3),step(.45,sd))*(.7+.5*fb(vec2(u,v)*.3));}
 else if(kd<.5){ // 아파트
  vec3 base=mix(vec3(.66,.64,.59),vec3(.6,.55,.47),sd);float fl=v/2.9,fy=fract(fl),fi=floor(fl);float ux=u/3.9,fx=fract(ux),xi=floor(ux);
  float w=bx(.1,.9,fx)*bx(.28,.86,fy)*step(1.,fi)*step(v,H-1.6);float bal=bx(.06,.94,fx)*bx(.04,.25,fy)*step(1.,fi);
  float strip=step(.72,h21(vec2(floor(u/15.6),sd)));alb=mix(base,mix(vec3(.3,.34,.42),vec3(.42,.26,.2),step(.5,fract(sd*7.))),strip*.75);alb=mix(alb,base*.74,bal);
  alb*=.86+.2*fb(vec2(u*.4,v*.08));alb*=1.-.25*bx(.0,.03,fy);if(v<6.)alb=mix(alb,vec3(.24,.22,.21),.8);
  float mull=1.-.75*bx(.48,.52,fx);glass=w*mull;float r=h21(vec2(xi+sd*91.,fi));lit=w*step(.52,r);litC=mix(vec3(1.,.72,.42),vec3(.85,.93,1.),step(.8,r));
 }else if(kd<1.5){ // 오피스
  float fh=3.7;float fl=v/fh,fy=fract(fl),fi=floor(fl);float pw=mix(1.5,3.2,sd);float fx=fract(u/pw),xi=floor(u/pw);bool cur=sd>.45;
  float w=cur?bx(.03,.97,fx)*bx(.1,.97,fy):bx(.16,.84,fx)*bx(.3,.85,fy);alb=cur?mix(vec3(.12,.14,.16),vec3(.3,.31,.32),fract(sd*5.)):mix(vec3(.52,.48,.43),vec3(.38,.34,.31),fract(sd*9.));
  alb*=.85+.25*fb(vec2(u*.3,v*.1));glass=w;float r=h21(vec2(floor(xi/3.)+sd*37.,fi));lit=w*step(.5,r);litC=vec3(.95,.95,.88);
  if(v<4.2){glass=bx(.04,.96,fract(u/4.))*bx(.05,.8,v/4.2);lit=glass;litC=vec3(1.,.85,.62)*1.5;}
 }else if(kd<2.5){ // 상가
  vec3 base=sd<.3?vec3(.42,.2,.14):sd<.6?vec3(.52,.49,.44):sd<.8?vec3(.36,.36,.37):vec3(.62,.58,.5);float fl=v/3.2,fy=fract(fl),fi=floor(fl);float fx=fract(u/2.8),xi=floor(u/2.8);
  alb=base*(.75+.4*fb(vec2(u*.5,v*.3)));if(sd<.3){vec2 b=vec2(u*4.5,v*14.);b.x+=.5*mod(floor(b.y),2.);vec2 e=abs(fract(b)-.5);alb*=1.-.3*det*smoothstep(.4,.5,max(e.x,e.y))*(1.-smoothstep(20.,60.,dist));}
  glass=bx(.18,.82,fx)*bx(.3,.82,fy);float r=h21(vec2(xi+sd*53.,fi));lit=glass*step(.6,r);
  if(v<3.2){float q=fract(u/5.6);glass=bx(.04,.96,q)*bx(.08,.78,v/3.2);lit=glass*step(.25,h21(vec2(floor(u/5.6),sd)))*1.5;litC=vec3(1.,.9,.72);}
 }else{float rb=.85+.15*sin(u*12.)*(1.-smoothstep(30.,90.,dist));alb=mix(vec3(.5,.53,.55),vec3(.24,.34,.46),step(.5,sd))*rb*(.8+.3*fb(vec2(u*.2,v*.4)));}
 vec3 gc=vec3(.035,.05,.06);alb=mix(alb,gc,glass);float ao=smoothstep(0.,3.,v)*.35+.65;if(!roof)alb*=ao;
 diffuseColor.rgb=alb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.86,.12,glass);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=glass*.55;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=litC*lit*uNight*(.1+.5*pow(h21(vec2(floor(vB.x/3.),floor(vB.y/3.))),2.));');
  };
  return m;
}
