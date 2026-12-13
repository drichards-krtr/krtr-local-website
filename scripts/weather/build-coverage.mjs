// Read-only authoritative GIS downloads. No runtime GIS service dependency.
import {mkdir,writeFile} from 'node:fs/promises';
const school='https://services.arcgis.com/vPD5PVLI6sfkZ5E4/arcgis/rest/services/CurrentIowaSchoolDistricts/FeatureServer/0';
const city='https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Places_CouSub_ConCity_SubMCD/MapServer/4';
async function query(base,where,fields){const url=new URL(base+'/query');for(const [k,v] of Object.entries({where,outFields:fields,returnGeometry:'true',outSR:'4326',f:'geojson'}))url.searchParams.set(k,v);
 const response=await fetch(url);if(!response.ok)throw Error('GIS download failed '+response.status);const data=await response.json();if(data.error||!data.features?.length||data.exceededTransferLimit)throw Error('Incomplete GIS geometry');return {url:url.href,features:data.features};}
const districts={dlpc:'UNION',vs:'VINTON-SHELLSBURG',bc:'BENTON'};
const result={version:1,retrievedAt:new Date().toISOString(),approval:'Publisher approved DLPC Union CSD + La Porte City and Dysart city limits on 2026-12-06; no buffer.',districts:{}};
for(const [key,name]of Object.entries(districts)){
 const s=await query(school,`UPPER(SchoolDistName)='${name}'`,'SchoolDistName,DE_DIST,DistrictNCESCode');
 if(s.features.length!==1)throw Error('Ambiguous school district');
 const sources=[s.url],features=s.features;
 if(key==='dlpc'){const c=await query(city,"STATE='19' AND (BASENAME='La Porte City' OR BASENAME='Dysart')",'GEOID,NAME,BASENAME');if(c.features.length!==2)throw Error('Both city boundaries required');features.push(...c.features);sources.push(c.url);}
 result.districts[key]={approved:key==='dlpc',label:key==='dlpc'?'Union CSD, La Porte City and Dysart city limits':name+' CSD (coverage not yet approved)',sources,features};
}
await mkdir('lib/weather',{recursive:true});await writeFile('lib/weather/coverage.json',JSON.stringify(result));
console.log(JSON.stringify({districts:Object.fromEntries(Object.entries(result.districts).map(([k,v])=>[k,{approved:v.approved,features:v.features.length,names:v.features.map(f=>f.properties.SchoolDistName||f.properties.NAME)}]))}));
