'use client';
import {useState} from 'react';
type Artwork={placementId:string;revision:number;mediaId:string;advertiser:string;slot:string;version:number;exception?:boolean};
const url=(a:Artwork)=>`/api/sales/artwork/${a.placementId}/${a.revision}/${a.mediaId}`;
export default function NrcsSalesArtworkPicker({artwork}:{artwork:Artwork[]}){
 const [open,setOpen]=useState(false),[selected,setSelected]=useState<Artwork|null>(null);
 if(!artwork.length)return null;
 return <div className="grid gap-3"><button type="button" onClick={()=>setOpen(!open)} aria-expanded={open} className="w-fit rounded border border-neutral-400 px-3 py-2">Choose retained Sales artwork</button>{open&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Retained Sales artwork picker">{artwork.map(a=><button type="button" key={a.placementId+a.slot} onClick={()=>setSelected(a)} className="grid gap-2 rounded border bg-white p-3 text-left"><img src={url(a)} alt={`${a.advertiser} · ${a.slot}`} loading="lazy" className="h-32 w-full object-contain"/><span>{a.advertiser} · {a.slot} · version {a.version}{a.exception?' · Manager exception — review placement facts':''}</span></button>)}</div>}{selected&&<div className="grid gap-2 rounded border bg-white p-3"><p>{selected.advertiser} · {selected.slot} · version {selected.version}{selected.exception?' · Manager exception — review placement facts':''}</p><img src={url(selected)} alt={`${selected.advertiser} retained artwork`} className="max-h-96 w-fit object-contain"/><a href={url(selected)} target="_blank" rel="noreferrer">Open full resolution for production</a><p>Already linked to its paid placement. Selecting a preview does not change approval or delivery.</p></div>}</div>;
}
