import {hasPermission} from '../../../lib/nrcs-permissions/model';
import type {NrcsStaffProfile} from './roles';
/** Legacy role decisions remain exact defaults. Explicit overrides never change role rank. */
export function hasNrcsPermission(profile:NrcsStaffProfile,key:string,legacy=false,ownerId?:string|null){
 if(profile.active===false||profile.identity_enabled===false)return false;
 if(!Object.prototype.hasOwnProperty.call(profile.permission_overrides||{},key))return legacy;
 return hasPermission(profile,key,ownerId,profile.id);
}
export const NRCS_ROUTE_PERMISSIONS:Record<string,string>={
 '/dashboard':'stories.read','/assignment-desk':'assignments.read','/radar':'radar.read','/stories':'stories.read','/homepage':'homepage.read','/programs':'programs.read','/events':'events.read','/graphics':'graphics.read','/follow-ups':'followups.read','/search':'stories.read','/intake':'intake.read','/taxonomy-review':'taxonomy.read','/publishing':'publication.read','/classifications':'taxonomy.read','/metadata-quality':'taxonomy.read','/taxonomy':'taxonomy.read','/chambers':'events.manage','/users':'users.read','/media-cleanup':'assets.cleanup','/schools':'schools.read','/school-activity-manager':'schools.read','/calendar-sources':'calendar.read','/calendar-intake':'calendar.read','/dailies':'dailies.read','/editions':'editions.read','/outputs':'outputs.read','/templates':'templates.read','/prompter':'editions.read'
};
