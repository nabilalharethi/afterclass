"""Reproduce the compact campus snapshot from the published Walkspan inputs."""
import gzip, json, sys, hashlib
from pathlib import Path
import networkx as nx
import shapely as sh
from shapely.geometry import Polygon, box
root=Path(sys.argv[1])
def read(name):
    raw=(root/(name+'.bin')).read_bytes()
    print(name,hashlib.sha256(raw).hexdigest())
    return json.loads(gzip.decompress(raw))
source=read('vaxjo')
buildings=read('buildings')
dem=read('relief')
# Origin and clip in the local metre system used by the renderer.
bounds=box(5600,6760,7680,8840)
def inside(x,y):
    return 5600<=x<=7680 and 6760<=y<=8840
def clip(parts):
    out=[]
    for ring in parts:
        if len(ring)<6:continue
        g=Polygon(list(zip(ring[::2],ring[1::2]))).buffer(0).intersection(bounds)
        for part in sh.get_parts(g):
            if part.geom_type=='Polygon' and part.area>1:
                out.extend([[round(i) for p in r.coords for i in p] for r in (part.exterior,*part.interiors)])
    return out
data={k:clip(source[k]) for k in ['land','parks','water']}
data['stamp']=source['stamp']
data['blocks']=[b for b in buildings if inside(*b[:2])]
data['grid']=[dem[j*270+i] for j in range(178,232) for i in range(149,203)]
nodes=list(zip(source['nodes'][::2],source['nodes'][1::2]))
ids={i:j for j,i in enumerate(i for i,p in enumerate(nodes) if inside(*p))}
data['nodes']=[x for i in ids for x in nodes[i]]
data['links']=[[ids[a],ids[b],w,k] for a,b,w,k in source['links'] if a in ids and b in ids]
graph=nx.Graph()
graph.add_weighted_edges_from((a,b,w) for a,b,w,_ in data['links'])
component=max(nx.connected_components(graph),key=len)
# Name anchors on mapped footprints. Second pair is an approximate outdoor meeting point.
landmarks={
    'K':(6686,7884,6675,7830),'M':(6823,7845,6753,7827),
    'H':(6659,7791,6632,7760),'D':(6541,7669,6577,7666),
    'N':(6794,7909,6753,7895),'UB':(6612,7711,6640,7723),
    'G':(6763,7696,6729,7696),'B':(6536,7707,6554,7695),
    'F':(6663,7677),'J':(6646,7551),'L':(6594,7524),'C':(6502,7664),
    'Epic':(6775,7775),'Teleborgs slott':(6888,7508),'Sivansängen':(6582,7840)
}
data['labels']={}
xy=lambda i:data['nodes'][i*2:i*2+2]
for name,(x,y,*door) in landmarks.items():
    label=[x,y]
    if door:
        dist=lambda i: sum((a-b)**2 for a,b in zip(xy(i),door))
        n=min(component,key=lambda i:(dist(i),i))
        label.append(n)
        print(name,xy(n),round(dist(n)**.5,2))
    data['labels'][name]=label
# Generalized roof heights, never used for routing.
for b in data['blocks']:
    for name,height in {'K':16,'M':13,'UB':15,'B':11,'F':12,'H':13,'G':12,'D':12,'N':14,'J':12,'C':10,'Epic':10}.items():
        if b[:2]==data['labels'][name][:2]:
            b[2]=height*10
            b[3]=5 if name=='UB' else 6 if name in ['K','G','M','H'] else 7
payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).encode()
out=Path(__file__).parent.parent/'public'/'campus.bin'
out.write_bytes(gzip.compress(payload,9,mtime=0))
print(len(data['blocks']),len(ids),len(data['links']),len(payload),out.stat().st_size)
for o in 'KMHDN':
    for dest in ['UB','G','B']:
        print(o,dest,nx.shortest_path_length(graph,data['labels'][o][2],data['labels'][dest][2],weight='weight')/10)
