import {getDistrictConfig,type DistrictKey} from '@/lib/districts';
import {type AlertHealth,type AlertDetail} from './weather/alerts';
import {storedDistrictAlerts} from './weather/read';
import {nwsJSON} from './weather/nws';
export type WeatherAlertDetail=AlertDetail;
export type CurrentWeather={location:string;temperatureText:string;condition:string;alerts:string[];sourceKind:'observation'|'forecast';observedAt:string|null;station:string|null};
export type CurrentWeatherDetail={iconUrl:string|null;condition:string;temperatureText:string;feelsLikeText:string|null;humidityText:string|null;precipitationChanceText:string|null;sourceKind:'observation'|'forecast';observedAt:string|null;station:string|null;sourceURL:string;notice:string};
export type ForecastPeriod={name:string;iconUrl:string|null;shortForecast:string;detailedForecast:string;temperatureText:string;startTime:string|null;endTime:string|null};
export type WeatherPageData={alerts:WeatherAlertDetail[];alertHealth:AlertHealth;current:CurrentWeatherDetail|null;forecast:ForecastPeriod[]};
type Period={name?:string;icon?:string;shortForecast?:string;detailedForecast?:string;temperature?:number;temperatureUnit?:string;startTime?:string;endTime?:string;probabilityOfPrecipitation?:{value:number|null}};
type Observation={timestamp?:string;temperature?:{value:number|null;unitCode?:string};textDescription?:string;icon?:string;heatIndex?:{value:number|null};windChill?:{value:number|null};relativeHumidity?:{value:number|null}};
type Station={id?:string;geometry?:{coordinates?:number[]};properties?:{name?:string;stationIdentifier?:string}};
export const OBSERVATION_MAX_AGE_MS=90*60000;
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
const fahrenheit=(c:number)=>Math.round(c*9/5+32)+' F';
export function reliableObservation(o:Observation,now=Date.now()){
 const time=Date.parse(o.timestamp||''),t=o.temperature;
 return Number.isFinite(time)&&time<=now+5*60000&&now-time<=OBSERVATION_MAX_AGE_MS&&finite(t?.value)&&(!t.unitCode||t.unitCode==='wmoUnit:degC')&&t.value>=-90&&t.value<=60;
}
export function stationDistance(lat:number,lon:number,station:Station){const c=station.geometry?.coordinates;if(!c||c.length<2||!c.every(finite))return Infinity;
 const rad=(n:number)=>n*Math.PI/180,a=Math.sin(rad(c[1]-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(c[1]))*Math.sin(rad(c[0]-lon)/2)**2;return 6371*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
export function observedConditions(o:Observation,s:Station):CurrentWeatherDetail{
 const temp=o.temperature!.value!,feels=temp>=26.67?o.heatIndex?.value:temp<=10?o.windChill?.value:null,humidity=o.relativeHumidity?.value;
 return {iconUrl:o.icon||null,condition:o.textDescription?.trim()||'Observed temperature; condition description unavailable',temperatureText:fahrenheit(temp),feelsLikeText:finite(feels)?fahrenheit(feels):null,humidityText:finite(humidity)&&humidity>=0&&humidity<=100?Math.round(humidity)+'%':null,precipitationChanceText:null,sourceKind:'observation',observedAt:o.timestamp!,station:s.properties?.name||s.properties?.stationIdentifier||'NWS station',sourceURL:s.id+'/observations/latest',notice:'Regional observation from the named station; conditions can vary across the coverage area.'};
}
export function forecastFallback(p:Period|undefined,now=Date.now()):CurrentWeatherDetail|null{
 if(!p||!finite(p.temperature)||Date.parse(p.startTime||'')>now||Date.parse(p.endTime||'')<=now||!Number.isFinite(Date.parse(p.endTime||'')))return null;
 const pop=p.probabilityOfPrecipitation?.value;
 return {iconUrl:p.icon||null,condition:p.shortForecast||'Forecast condition unavailable',temperatureText:p.temperature+' '+(p.temperatureUnit||'F'),feelsLikeText:null,humidityText:null,precipitationChanceText:finite(pop)?Math.round(pop)+'%':null,sourceKind:'forecast',observedAt:null,station:null,sourceURL:'https://www.weather.gov/',notice:'Fresh station observations are unavailable. These are forecast values, not measured current conditions.'};
}
async function optional<T>(url:string|undefined,ttl=300):Promise<T|null>{if(!url)return null;try{return (await nwsJSON<T>(url,ttl)).data;}catch{return null;}}
async function baseWeather(key:DistrictKey){const c=getDistrictConfig(key),point=await optional<{properties:{forecast?:string;forecastHourly?:string;observationStations?:string;relativeLocation?:{properties?:{city?:string;state?:string}}}}>('https://api.weather.gov/points/'+c.weather.lat+','+c.weather.lon,86400);
 if(!point?.properties)return {current:null,forecast:[] as ForecastPeriod[],location:c.name};
 const p=point.properties;
 const [hourly,extended,stations]=await Promise.all([optional<{properties:{periods:Period[]}}>(p.forecastHourly),optional<{properties:{periods:Period[]}}>(p.forecast),optional<{features:Station[]}>(p.observationStations,86400)]);
 const candidates=(stations?.features||[]).map(s=>({s,d:stationDistance(Number(c.weather.lat),Number(c.weather.lon),s)})).filter(v=>v.d<=80&&/^https:\/\/api\.weather\.gov\/stations\/[A-Z0-9]+$/.test(v.s.id||'')).sort((a,b)=>a.d-b.d).slice(0,3);
 let current:CurrentWeatherDetail|null=null;
 for(const {s} of candidates){const o=await optional<{properties:Observation}>(s.id+'/observations/latest');if(o?.properties&&reliableObservation(o.properties)){current=observedConditions(o.properties,s);break;}}
 current??=forecastFallback(hourly?.properties?.periods?.find(v=>Date.parse(v.startTime||'')<=Date.now()&&Date.parse(v.endTime||'')>Date.now()));
 const forecast:ForecastPeriod[]=(extended?.properties?.periods||[]).filter(v=>Date.parse(v.endTime||'')>Date.now()).map(v=>({name:v.name||'Forecast',iconUrl:v.icon||null,shortForecast:v.shortForecast||'',detailedForecast:v.detailedForecast||'',temperatureText:finite(v.temperature)?v.temperature+' '+(v.temperatureUnit||'F'):'N/A',startTime:v.startTime||null,endTime:v.endTime||null}));
 return {current,forecast,location:[p.relativeLocation?.properties?.city,p.relativeLocation?.properties?.state].filter(Boolean).join(', ')||c.name};
}
export async function getCurrentWeather(key:DistrictKey):Promise<CurrentWeather|null>{const b=await baseWeather(key);return b.current?{location:b.location,temperatureText:b.current.temperatureText,condition:b.current.condition,alerts:[],sourceKind:b.current.sourceKind,observedAt:b.current.observedAt,station:b.current.station}:null;}
export async function getWeatherPageData(key:DistrictKey):Promise<WeatherPageData>{const [b,a]=await Promise.all([baseWeather(key),storedDistrictAlerts(key)]);return {current:b.current,forecast:b.forecast,alerts:a.alerts,alertHealth:a.health};}
