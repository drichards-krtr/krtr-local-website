// GeoJSON polygon intersection for local coverage (no antimeridian crossing).
export type Position = [number, number];
export type Polygon = Position[][];
export type Geometry = {type:'Polygon';coordinates:Polygon}|{type:'MultiPolygon';coordinates:Polygon[]};
export function polygons(value:unknown):Polygon[] {
 const g=value as Geometry;
 const ps=g?.type==='Polygon'?[g.coordinates]:g?.type==='MultiPolygon'?g.coordinates:null;
 if(!Array.isArray(ps)||!ps.length)throw Error('Unsupported or empty coverage geometry');
 for(const p of ps){if(!Array.isArray(p)||!p.length)throw Error('Invalid polygon');
  for(const r of p){if(!Array.isArray(r)||r.length<4)throw Error('Invalid ring');
   for(const v of r)if(!Array.isArray(v)||v.length<2||!Number.isFinite(v[0])||!Number.isFinite(v[1])||Math.abs(v[0])>180||Math.abs(v[1])>90)throw Error('Invalid coordinate');
   if(r[0][0]!==r[r.length-1][0]||r[0][1]!==r[r.length-1][1])throw Error('Unclosed ring');
  }
 }
 return ps;
}
const cross=(a:Position,b:Position,c:Position)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const on=(p:Position,a:Position,b:Position)=>Math.abs(cross(a,b,p))<1e-12&&p[0]>=Math.min(a[0],b[0])-1e-12&&p[0]<=Math.max(a[0],b[0])+1e-12&&p[1]>=Math.min(a[1],b[1])-1e-12&&p[1]<=Math.max(a[1],b[1])+1e-12;
function inRing(p:Position,r:Position[]){let inside=false;for(let i=0,j=r.length-1;i<r.length;j=i++){
 const a=r[j],b=r[i];if(on(p,a,b))return 0;
 if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }return inside?1:-1;}
function inPolygon(p:Position,g:Polygon){const outer=inRing(p,g[0]);if(outer<0)return false;if(outer===0)return true;
 for(const hole of g.slice(1)){const n=inRing(p,hole);if(n===0)return true;if(n>0)return false;}return true;}
function intersects(a:Position,b:Position,c:Position,d:Position){const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
 return (x*y<0&&z*w<0)||on(c,a,b)||on(d,a,b)||on(a,c,d)||on(b,c,d);}
function bounds(p:Polygon){const r=p[0];return [Math.min(...r.map(v=>v[0])),Math.min(...r.map(v=>v[1])),Math.max(...r.map(v=>v[0])),Math.max(...r.map(v=>v[1]))];}
function overlaps(a:Polygon,b:Polygon){const x=bounds(a),y=bounds(b);if(x[0]>y[2]||y[0]>x[2]||x[1]>y[3]||y[1]>x[3])return false;
 if(a[0].some(v=>inPolygon(v,b))||b[0].some(v=>inPolygon(v,a)))return true;
 for(const ar of a)for(const br of b)for(let i=1;i<ar.length;i++)for(let j=1;j<br.length;j++)if(intersects(ar[i-1],ar[i],br[j-1],br[j]))return true;
 return false;}
export function geometryIntersects(a:unknown,b:unknown){const aa=polygons(a),bb=polygons(b);return aa.some(x=>bb.some(y=>overlaps(x,y)));}
