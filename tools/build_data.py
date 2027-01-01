"""OSM/OSRM/SRTM 원본 -> 게임 데이터(public/data). 사용법: build_data.py <원본폴더> <출력폴더>
원본: line.json, osrm/roads*.json, osrm/bld*.json, dem/{x}_{y}.png (terrarium z12)"""
import json,math,sys,os,glob,warnings;warnings.filterwarnings('ignore')
import numpy as np
from PIL import Image
SRC,OUT=sys.argv[1:3]
M=111320.;LAT0=37.0;LON0=127.0;CS=math.cos(math.radians(37.03));DS=10.
xy=lambda lon,lat:((np.asarray(lon)-LON0)*M*CS,-(np.asarray(lat)-LAT0)*M)   # x=동, z=남
# --- DEM
TX0,TY0=3492,1585;tiles=np.zeros((17*256,5*256),np.float32)
for f in glob.glob(SRC+'/dem/*.png'):
    a,b=map(int,os.path.basename(f)[:-4].split('_'));p=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
    tiles[(b-TY0)*256:(b-TY0+1)*256,(a-TX0)*256:(a-TX0+1)*256]=p[...,0]*256+p[...,1]+p[...,2]/256-32768
def dem(x,z):
    lon=np.asarray(x)/(M*CS)+LON0;lat=np.radians(-np.asarray(z)/M+LAT0);n=4096*256
    u=(lon+180)/360*n-TX0*256-.5;v=(1-np.arcsinh(np.tan(lat))/math.pi)/2*n-TY0*256-.5
    u=np.clip(u,0,tiles.shape[1]-2);v=np.clip(v,0,tiles.shape[0]-2);i=u.astype(int);j=v.astype(int);fu=u-i;fv=v-j
    return (tiles[j,i]*(1-fu)+tiles[j,i+1]*fu)*(1-fv)+(tiles[j+1,i]*(1-fu)+tiles[j+1,i+1]*fu)*fv
# --- centreline
L=np.array(json.load(open(SRC+'/line.json')));X,Z=xy(L[:,0],L[:,1])
def resample(x,z,ds):
    s=np.r_[0,np.cumsum(np.hypot(np.diff(x),np.diff(z)))];n=int(round(s[-1]/ds));t=np.linspace(0,s[-1],n+1)
    return np.interp(t,s,x),np.interp(t,s,z)
def gauss(a,sig):
    r=int(sig*3.5)+1;k=np.exp(-.5*(np.arange(-r,r+1)/sig)**2);k/=k.sum()
    p=np.r_[2*a[0]-a[r:0:-1],a,2*a[-1]-a[-2:-r-2:-1]];return np.convolve(p,k,'valid')
x,z=resample(X,Z,2.)
s=np.arange(len(x))*2.
city=np.clip(np.maximum((8500-s)/1500,(s-132500)/1500),0,1)      # 도심은 코너를 살리고 고속도로는 부드럽게
a,b=gauss(x,5.5),gauss(z,5.5);c,d=gauss(x,22),gauss(z,22)
x,z=resample(a*city+c*(1-city),b*city+d*(1-city),DS);N=len(x);s=np.arange(N)*DS
hx,hz=np.gradient(x),np.gradient(z);hl=np.hypot(hx,hz);hx/=hl;hz/=hl
print('km',(N-1)*DS/1000)
def nearest(px,pz):
    best=np.empty(len(px));idx=np.empty(len(px),int)
    for i in range(0,len(px),400):
        D=(px[i:i+400,None]-x[None])**2+(pz[i:i+400,None]-z[None])**2;k=D.argmin(1);idx[i:i+400]=k;best[i:i+400]=np.sqrt(D[np.arange(len(k)),k])
    return best,idx
# --- road attributes
lanes=np.zeros(N);spd=np.zeros(N);tun=np.zeros(N,bool);bri=np.zeros(N,bool);score=np.full(N,1e9);names={};J=[];T=[];seen=set()
for f in sorted(glob.glob(SRC+'/osrm/roads*.json')):
    for e in json.load(open(f))['elements']:
        if (e['type'],e['id']) in seen:continue
        seen.add((e['type'],e['id']));t=e['tags']
        if e['type']=='node':
            px,pz=xy([e['lon']],[e['lat']]);dd,i=nearest(px,pz)
            if t.get('highway')=='motorway_junction' and dd[0]<12 and t.get('name'):J.append((int(i[0]),t['name'],t.get('ref','')))
            if t.get('barrier')=='toll_booth' and dd[0]<35:T.append((int(i[0]),t.get('name','')))
            continue
        if e['type']!='way' or 'geometry' not in e or t.get('highway') in('services','rest_area'):continue
        gx,gz=xy([g['lon'] for g in e['geometry']],[g['lat'] for g in e['geometry']])
        if len(gx)<2:continue
        if np.hypot(np.diff(gx),np.diff(gz)).sum()<12:continue
        rx,rz=resample(gx,gz,8.) ;dd,i=nearest(rx,rz)
        dx,dz=np.gradient(rx),np.gradient(rz);dl=np.hypot(dx,dz)+1e-9
        al=(dx*hx[i]+dz*hz[i])/dl;ow=t.get('oneway')=='yes'
        ok=(dd<14)&((al>.9)|((not ow)&(al<-.9)))
        for q,w in zip(i[ok],dd[ok]):
            for q in (q,min(N-1,q+1)):
                if w<score[q]:
                    score[q]=w;n=int(t['lanes'].split(';')[0]) if t.get('lanes','').split(';')[0].isdigit() else 0
                    lanes[q]=n if ow else n//2;ms=t.get('maxspeed','').split()[0] if t.get('maxspeed') else '';spd[q]=int(ms) if ms.isdigit() else 0
                    tun[q]=t.get('tunnel')=='yes';bri[q]=t.get('bridge','no')!='no'
def ff(a,dflt):
    a=a.copy();
    for i in range(N):
        if a[i]==0:a[i]=a[i-1] if i and s[i]!=0 else dflt[i]
    return a
K=s/1000
dl=np.select([K<6.3,K<95,K<114.5,K<131],[3,4,2,2],3);ds_=np.select([K<8,K<95,K<114.5,K<131],[60,100,100,80],60)
miss=(score>1e8)&(K>118.6)
lanes=np.where(miss,dl,ff(lanes,dl));lanes=np.clip(np.maximum(lanes,np.select([(K>8)&(K<95),K<6.3],[4,2],2)),2,5)
lanes[(K>24.5)&(K<26.6)]=5
# 차로 수 변화는 300m 창의 최빈값으로 고른다
win=31
lanes=np.array([np.bincount(lanes[max(0,i-win//2):i+win//2+1].astype(int)).argmax() for i in range(N)])
spd=ds_.copy();spd[(K>6.3)&(K<12.6)]=80
def clean(m,gap,mn):
    m=m.copy()
    def runs(v):
        e=np.flatnonzero(np.diff(np.r_[2,m.astype(int),2]));return [(e[i],e[i+1]) for i in range(len(e)-1) if m[e[i]]==v]
    for a,b in runs(0):
        if (b-a)*DS<=gap and a>0 and b<N:m[a:b]=True
    for a,b in runs(1):
        if (b-a)*DS<mn:m[a:b]=False
    return m,runs(1)
tun,tr=clean(tun,60,80);bri&=~tun;bri,br=clean(bri,30,60)
# --- vertical profile
g=np.minimum.reduce([dem(x+o*hz,z-o*hx) for o in(-25,0,25)])*.5+dem(x,z)*.5
y=g.copy();w=np.ones(N);w[tun|bri]=0
fix=np.flatnonzero(w);y=np.interp(np.arange(N),fix,y[fix])
y=gauss(y,np.float64(16))
for lim,it in((.05,4000),):
    for _ in range(it):
        dy=np.diff(y);ex=np.clip(np.abs(dy)-lim*DS,0,None)*np.sign(dy)
        if not ex.any():break
        y[:-1]+=ex/2;y[1:]-=ex/2
y=gauss(y,6.)
# --- buildings
B=[];rng=np.random.default_rng(7);ids=set();cnt=np.zeros(int(K[-1])+1,int);lat_drop=0
for f in sorted(glob.glob(SRC+'/osrm/bld*.json')):
    for e in json.load(open(f))['elements']:
        if e['type']!='way' or 'geometry' not in e or e['id'] in ids or len(e['geometry'])<4:continue
        ids.add(e['id']);t=e['tags'];gx,gz=xy([q['lon'] for q in e['geometry']][:-1],[q['lat'] for q in e['geometry']][:-1])
        if t['building'] in('roof','bridge'):continue
        rx,rz=resample(np.r_[gx,gx[0]],np.r_[gz,gz[0]],4.) if np.ptp(gx)+np.ptp(gz)>4 else (gx,gz)
        dd,i=nearest(rx,rz);l=(rx-x[i])*-hz[i]+(rz-z[i])*hx[i]           # +: 진행방향 오른쪽
        hw=lanes[i]*3.5;k=int(i[dd.argmin()])
        near=(np.abs((rx-x[i])*hx[i]+(rz-z[i])*hz[i])<12)&(l>-hw*1.5-9-hw*.0)&(l<hw/2+5)
        if near.any():lat_drop+=1;continue
        ar=.5*abs(np.dot(gx,np.roll(gz,1))-np.dot(gz,np.roll(gx,1)))
        if ar<30:continue
        ty=t['building'];lv=t.get('building:levels','').split('.')[0];h=t.get('height','').split()[0] if t.get('height') else ''
        try:H=float(h)
        except ValueError:H=int(lv)*3.1+1 if lv.isdigit() else 0
        ap=ty=='apartments' or (ty=='yes' and ar>450 and any(c in t.get('name','') for c in('동','아파트')))
        if not H:
            H=(rng.integers(13,24)*2.9 if ar>280 else rng.integers(4,7)*3.) if ap else (rng.integers(6,17)*3.6 if ar>700 and (k*DS<9000 or ty in('office','commercial')) else rng.integers(2,6)*3.2)
            if ty in('industrial','warehouse','greenhouse','farm'):H=rng.integers(5,10)
        kind=0 if ap else 1 if (H>24 and ar>300) else 3 if ty in('industrial','warehouse','greenhouse') else 2
        pts=np.c_[gx,gz]
        keep=[q for q in range(len(pts)) if abs(np.cross(pts[q]-pts[q-1],pts[(q+1)%len(pts)]-pts[q]))>1.2]
        if len(keep)<3:continue
        pts=pts[keep][:28];B.append([k,kind,round(float(H),1),'',[round(float(v),1) for v in pts.ravel()]]);cnt[int(k*DS/1000)]+=1
B.sort(key=lambda q:q[0]);print('buildings',len(B),'dropped',lat_drop);print('per km',cnt.tolist())
# --- terrain grid
C=75.;gx0,gz0=x.min()-4200,z.min()-4200;W=int((x.max()+4200-gx0)/C)+1;Hh=int((z.max()+4200-gz0)/C)+1
GX,GZ=np.meshgrid(gx0+np.arange(W)*C,gz0+np.arange(Hh)*C);G=dem(GX,GZ)
from PIL import ImageFilter
G=np.clip(G,-5,1500);import base64;json.dump([base64.b64encode(np.round(G*10).astype('<i2').tobytes()).decode()],open(OUT+'/dem.json','w'))
def rle(a):
    o=[];
    for i,v in enumerate(a):
        if not o or o[-1][1]!=v:o.append([i,int(v)])
    return o
jj=[];
for i,n,r in sorted(J):
    if not jj or jj[-1][1]!=n:jj.append([i,n,r])
route=dict(ds=DS,n=N,x=[round(float(v),2) for v in x],y=[round(float(v),2) for v in y],z=[round(float(v),2) for v in z],lanes=rle(lanes),speed=rle(spd),
 tunnels=[[int(a),int(b)-1] for a,b in tr],bridges=[[int(a),int(b)-1] for a,b in br],junctions=jj,tolls=sorted(T),dem=dict(x0=float(gx0),z0=float(gz0),c=C,w=W,h=Hh))
json.dump(route,open(OUT+'/route.json','w'),ensure_ascii=False,separators=(',',':'));json.dump(B,open(OUT+'/buildings.json','w'),ensure_ascii=False,separators=(',',':'))
print('tunnels',[(a*DS/1000,b*DS/1000) for a,b in tr]);print('bridges',len(br),[(a*DS/1000,b*DS/1000) for a,b in br if b-a>25]);print('lanes',[(i*DS/1000,v) for i,v in route['lanes']])
R=1/np.maximum(1e-6,np.hypot(np.gradient(hx),np.gradient(hz))/DS);print('min R',[(round(i*DS/1000,2),round(float(R[i]))) for i in range(N) if R[i]<60 and R[i]==R[max(0,i-20):i+21].min()])
print('y',y[::500].round().tolist(),'maxgrade',np.abs(np.diff(y)).max()/DS,'dem',W,Hh,'T',T)
