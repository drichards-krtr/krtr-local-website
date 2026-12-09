import {hasNrcsPermission} from '@/lib/permissions';
import { getCurrentNrcsStaff } from '@/lib/auth';
import { hasNrcsRoleAtLeast } from '@/lib/roles';
import { getNrcsDistrictContext } from '@/lib/districts';
import { metadataInventory } from '@/lib/metadataInventory';
export async function GET(request:Request) {
  const staff=await getCurrentNrcsStaff();
  if(!staff||!hasNrcsPermission(staff.profile, 'taxonomy.read', hasNrcsRoleAtLeast(staff.profile.role,'editor')))return Response.json({error:'Forbidden'},{status:403});
  const district=new URL(request.url).searchParams.get('district');
  const {allowedDistricts}=await getNrcsDistrictContext();
  if(!district||!allowedDistricts.some(d=>d.district_key===district))return Response.json({error:'District not accessible'},{status:403});
  return Response.json(await metadataInventory(district),{headers:{'Cache-Control':'no-store','Content-Disposition':'attachment; filename="krtr-metadata-quality.json"'}});
}
