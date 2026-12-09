const fs=require('node:fs');
const resources={
 stories:['Stories',0,true],events:['Events',0,true],assignments:['Assignment desk',0,true],radar:['Radar',0,true],followups:['Follow-ups',0,true],sources:['Sources and documents',0,true],assets:['Media library',0,true],graphics:['Graphics',0,true],programs:['Programs',1,false],templates:['Program templates',2,false],editions:['Editions and rundowns',1,true],outputs:['Web and social outputs',0,true],dailies:['Dailies',1,true],legacy_alerts:['Legacy priority alerts',1,true],homepage:['Homepage',1,false],taxonomy:['Taxonomy and classifications',2,false],schools:['Schools',2,false],calendar:['Calendar ingestion and review',2,false],intake:['Story/tip intake',2,true],sales:['Sales fulfillment',1,false],publication:['Website delivery',1,true],districts:['District configuration',3,false],users:['User administration',3,false],migrations:['Legacy migration tools',3,false]
};
const roles=['contributor','producer','editor','admin'],entries=[];
function add(key,label,group,minimum,own=false,adminOnly=false){entries.push({key,label,group,own,adminOnly,defaults:Object.fromEntries(roles.map((r,i)=>[r,i<minimum?0:own&&i<2?1:2]))});}
for(const [resource,[label,minimum,own]] of Object.entries(resources)){
 add(resource+'.read','Read '+label.toLowerCase(),label,minimum,own);
 add(resource+'.manage','Manage '+label.toLowerCase(),label,Math.max(minimum,2),false,resource==='users'||resource==='districts'||resource==='migrations');
 for(const [action,text]of Object.entries({create:'Create',edit:'Edit',archive:'Archive',delete:'Delete'}))add(resource+'.'+action,text+' '+label.toLowerCase(),label,action==='archive'||action==='delete'?2:minimum,own,resource==='users'||resource==='districts');
 if(['events','outputs','dailies','legacy_alerts','homepage','publication','editions'].includes(resource))for(const action of ['publish','schedule'])add(resource+'.'+action,(action==='publish'?'Publish':'Schedule')+' '+label.toLowerCase(),label,1,own);
}
add('districts.all','Access all enabled districts','District configuration',3,false,true);
add('users.reset_password','Initiate account password recovery','User administration',3,false,true);
for(const resource of ['events','outputs','dailies','legacy_alerts'])add(resource+'.unpublish','Withdraw published '+resource.replaceAll('_',' '),resources[resource][0],2,resources[resource][2]);
add('assets.cleanup','Destructive media cleanup','Media library',3);
add('assets.upload','Upload media','Media library',0,true);
add('assets.video_upload','Create video uploads','Media library',0,true);
add('sales.sync','Synchronize Sales fulfillment','Sales fulfillment',1);
add('sales.restore','Restore Sales placements','Sales fulfillment',1);
add('followups.backdate','Backdate follow-up activity','Follow-ups',2,true);
add('assignments.assign','Assign or decide work','Assignment desk',2,true);
for(const [action,label,min]of [['read','Read permitted alerts',0],['draft','Create alert drafts',0],['publish_krtr','Publish KRTR-originated alerts',4],['edit_external','Intervene on external alerts',2],['resolve','Resolve alerts',2],['retract','Retract alerts',2],['schedule','Manage alert schedules',2],['archive','Archive alerts',2],['review','Approve school activity alerts',3],['suspend','Suspend external publishing',2],['administer','Administer alert organizations and types',3],['diagnostics','Read alert delivery diagnostics',1]])add('alerts.'+action,label,'Official Alerts',min);
fs.mkdirSync('lib/nrcs-permissions',{recursive:true});
fs.writeFileSync('lib/nrcs-permissions/catalog.json',JSON.stringify({version:1,entries},null,2)+'\n');
console.log('Generated '+entries.length+' named permission definitions.');
