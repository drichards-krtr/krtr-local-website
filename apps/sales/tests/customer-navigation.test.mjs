import test from 'node:test';import assert from 'node:assert/strict';
import {customerNavigation} from '../lib/customer-navigation.mjs';
const agreement=(code,end='2026-12-31',extra={})=>({id:code,snapshot:{lines:[{product_code:code,start_date:'2026-12-01',end_date:end,assets:[],...extra}]}});
const paths=result=>result.links.map(l=>l.href);
test('customers without current products retain billing and account access without empty product menus',()=>{
 assert.deepEqual(paths(customerNavigation([], '2026-11-30')),['/dashboard','/billing','/customers']);
 assert.deepEqual(paths(customerNavigation([agreement('P01','2026-11-29')],'2026-11-30',{hasQuotes:true})),['/dashboard','/billing','/quotes','/customers']);
});
test('upcoming and current products reveal only their relevant sections; dates end inclusively',()=>{
 const web=paths(customerNavigation([agreement('P01')],'2026-11-30'));assert(web.includes('/website'));assert(!web.includes('/broadcast'));assert(!web.includes('/assets'));assert(!web.includes('/chamber-sales'));
 const video=paths(customerNavigation([agreement('P05','2026-11-30',{assets:[{id:'artwork'}]})],'2026-11-30'));assert(video.includes('/broadcast'));assert(video.includes('/assets'));assert(!video.includes('/website'));
 assert.equal(customerNavigation([agreement('P05','2026-11-30')],'2026-12-01').active.length,0);
 const chamber=agreement('CH1');chamber.snapshot.billing_mode='chamber_monthly';const links=paths(customerNavigation([chamber],'2026-11-30'));assert(links.includes('/chamber-sales'));assert(!links.includes('/website'));assert(!links.includes('/broadcast'));assert(!links.includes('/reporting'));
});

test('custom services have their own navigation without ad delivery or readiness menus',()=>{const custom=agreement('CUSTOM');custom.snapshot.custom_work=true;const result=customerNavigation([custom],'2026-11-30');assert.equal(result.active.length,0);const links=paths(result);assert(links.includes('/client-services'));assert(!links.includes('/website'));assert(!links.includes('/broadcast'));assert(!links.includes('/campaigns'));});
