import catalog from './catalog.json';
export type PermissionScope=0|1|2;
export type PermissionOverrides=Record<string,PermissionScope>;
export const PERMISSION_CATALOG=catalog.entries;
export const PERMISSION_VERSION=catalog.version;
export type PermissionSubject={role:string;actor_kind?:string;active?:boolean;identity_enabled?:boolean;permission_overrides?:PermissionOverrides;permissions?:Record<string,number>};
export function permissionScope(subject:PermissionSubject,key:string):PermissionScope {
 const entry=PERMISSION_CATALOG.find(p=>p.key===key);if(!entry||subject.active===false||subject.identity_enabled===false)return 0;
 const kind=subject.actor_kind||'unclassified';
 if(entry.adminOnly&&(kind!=='human'||subject.role!=='admin'))return 0;
 if(key.startsWith('alerts.')&&kind!=='human'&&!(kind==='ai'&&key==='alerts.read'))return 0;
 const role=kind==='human'?subject.role:'contributor';
 const defaults=(entry.defaults as Record<string,number>)[role]||0;
 const selected=subject.permission_overrides?.[key]??defaults;
 return Math.max(0,Math.min(2,kind==='human'||kind==='ai'?selected:Math.min(selected,defaults))) as PermissionScope;
}
export function hasPermission(subject:PermissionSubject,key:string,ownerId?:string|null,userId?:string){
 const level=subject.permissions?.[key]??permissionScope(subject,key);
 return level===2||level===1&&(ownerId===undefined||!!ownerId&&ownerId===userId);
}
export function roleModified(overrides:PermissionOverrides|undefined){return !!overrides&&Object.keys(overrides).length>0;}
