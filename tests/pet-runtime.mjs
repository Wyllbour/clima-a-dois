import assert from 'node:assert/strict';
import {makeRuntime} from './private-games-fixture.mjs';
const {mf,db}=await makeRuntime({phaseA:true});
const base='https://app.test';
async function call(user='e',body){const r=await mf.dispatchFetch(base+'/api/pet',{method:body?'POST':'GET',headers:{Origin:base,Cookie:'__Host-clima-access='+user+'; __Host-clima-device=device-'+user,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return{status:r.status,data:await r.json()};}
const command=(action,version,extra={})=>({action,version,eventId:crypto.randomUUID(),...extra});
try{
 const adoption=command('adopt',0,{kind:'dog',name:'Pingo'}),repeated=await Promise.all([call('e',adoption),call('e',adoption)]);
 assert.equal(repeated[0].status,200,JSON.stringify(repeated));assert.deepEqual(repeated[0],repeated[1]);
 assert.equal((await call('a')).data.pet,null);
 const feed=command('feed',1),results=await Promise.all([call('e',feed),call('e',feed)]);assert.equal(results[0].status,200,JSON.stringify(results));assert.deepEqual(results[0],results[1]);
 const conflict=await Promise.all([call('e',command('play',2)),call('e',command('clean',2))]);assert.deepEqual(conflict.map(r=>r.status).sort(),[200,409]);
 const row=await db.prepare('SELECT state,version FROM cd_virtual_pets WHERE user_id=?').bind('e').first();assert.equal(row.version,3);assert.equal(JSON.parse(row.state).carePoints,2);
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_pet_commands WHERE user_id=?').bind('e').first()).n,3);
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_xp').first()).n,0);
 await db.prepare('DELETE FROM cd_profiles WHERE user_id=?').bind('e').run();assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_virtual_pets WHERE user_id=?').bind('e').first()).n,0);assert.equal((await db.prepare('SELECT COUNT(*) n FROM cd_pet_commands WHERE user_id=?').bind('e').first()).n,0);
 console.log('PASS: actual Worker + D1 cat/dog endpoint, concurrent adoption/care retries, CAS conflict, exactly-once daily growth, independent owner, no global XP and real D1 cascading cleanup.');
}finally{await mf.dispose();}
