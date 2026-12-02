'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useEffect,useRef,useState} from 'react';
type NavLink={href:string;label:string};
export type NavGroup={id:string;label:string;links:NavLink[]};
export default function PortalNavigation({links,groups,signOut}:{links:NavLink[];groups:NavGroup[];signOut:()=>Promise<void>}){
 const pathname=usePathname();const [open,setOpen]=useState<string|null>(null);const root=useRef<HTMLElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(null);};
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();root.current?.querySelector<HTMLButtonElement>(`[aria-controls="portal-nav-${open}"]`)?.focus();setOpen(null);}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 useEffect(()=>setOpen(null),[pathname]);
 const current=(href:string)=>pathname===href||pathname.startsWith(href+'/');
 const item=(link:NavLink)=><Link key={link.href} href={link.href} aria-current={current(link.href)?'page':undefined} onClick={()=>setOpen(null)}>{link.label}</Link>;
 return <nav className="portal-nav" aria-label="Main navigation" ref={root}>
  {links.map(item)}{groups.filter(g=>g.links.length).map(group=><div className="portal-nav-group" key={group.id} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setOpen(value=>value===group.id?null:value);}}>
   <button type="button" className="portal-nav-toggle" aria-expanded={open===group.id} aria-controls={'portal-nav-'+group.id} onClick={()=>setOpen(open===group.id?null:group.id)}>{group.label}<span aria-hidden="true"> ▾</span></button>
   <div id={'portal-nav-'+group.id} className="portal-nav-panel" hidden={open!==group.id}>{group.links.map(item)}</div>
  </div>)}<form action={signOut} className="portal-signout"><button>Sign out</button></form>
 </nav>;
}
