# -*- coding: utf-8 -*-
"""경로를 따라 1.2km 간격으로 행정구역 이름을 받아 public/data/places.json으로 저장한다.
Nominatim 이용 정책(초당 1회 이하)을 지키며, 중간 결과를 저장해 끊겨도 이어서 받는다."""
import json,math,os,time,urllib.request
R=json.load(open('public/data/route.json'));OUT='public/data/places.json';TMP='.shots/places_raw.json'
raw=json.load(open(TMP)) if os.path.exists(TMP) else {}
M=111320.;CS=math.cos(math.radians(37.03))
for i in range(360,R['n'],120):
    if str(i) in raw: continue
    lon=R['x'][i]/(M*CS)+127;lat=-R['z'][i]/M+37
    u=f'https://nominatim.openstreetmap.org/reverse?lat={lat:.5f}&lon={lon:.5f}&format=jsonv2&zoom=14&accept-language=ko'
    for k in range(3):
        try:
            raw[str(i)]=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'truck-game-build/1.0'}),timeout=15)).get('address',{});break
        except Exception as e: print(i,e,flush=True);time.sleep(4)
    json.dump(raw,open(TMP,'w'),ensure_ascii=False);time.sleep(1.1)
print('ok',len(raw));print(json.dumps([raw[k] for k in list(raw)[::18]],ensure_ascii=False)[:1800])
S={'서울특별시':'서울','세종특별자치시':'세종시'};out=[]
for k in sorted(raw,key=int):
    a=raw[k];c=a.get('city') or a.get('county') or '';n=' '.join(x for x in (S.get(c,c),a.get('borough'),a.get('town'),a.get('quarter') or a.get('village') or a.get('city_district') or a.get('suburb')) if x)
    if n and (not out or out[-1][1]!=n): out.append([int(k)*10-600,n])
json.dump(out,open(OUT,'w'),ensure_ascii=False,separators=(',',':'));print(len(out),out[:3],out[-3:])
