"use strict";
const assert=require("node:assert/strict");
const model=require("./engine.js");
const fixture=require("./pve-dagger-security-drone-b.json");
function referenceBuild(){
  return {...model.emptyBuild(),weapon:"dagger",level:171,attack:71102,flat:309,pen:143,
    damage:42,final:8,boss:21,chance:86.1,crit:941,accuracy:10,ownArmor:22489,
    strInvested:832,dexInvested:18,strPct:461,dexPct:25,conPct:15,intPct:15,cdr:70,
    strGear:5245/5.61-832,dexGear:161/1.25-18,conGear:121/1.15,intGear:126/1.15};
}
const s=referenceBuild(), target={level:150,armor:580,reduction:55};
const approx=(value,expected,tol=1e-7)=>assert.ok(Math.abs(value-expected)<=tol, value+" != "+expected);
for(const row of fixture.cases){
  const p=model.calculate({...s,pen:row.percent_penetration},target,"mob");
  approx(p.normal,row.expected_noncrit_mean,.01);
  approx(p.critical,row.expected_crit_mean,.01);
  approx(p.armor.left,row.expected_remaining_flat_defense,.01);
}
const offsets=[-30,-20,-19,-10,-9,-8,-7,-6,-5,0,1,2,3,4,5,6,9,10,22];
const factors=[.01,.01,.5,.5,.6,.7,.8,.9,1,1,1.1,1.2,1.2,1.3,1.3,1.4,1.4,1.5,1.5];
offsets.forEach((d,i)=>{
  approx(model.levelFactor(100+d,100,"mob"),factors[i]);
  approx(model.levelFactor(100+d,100,"boss"),Math.min(1,factors[i]));
});
for(const gap of [-20,-8,0,10]){
  const character={...s,level:100+gap};
  const enemy={...target,level:100};
  const ratio=model.calculate(character,enemy,"boss").average/model.calculate(character,enemy,"mob").average;
  approx(ratio,1.21*Math.min(1,model.levelFactor(100+gap,100,"mob"))/model.levelFactor(100+gap,100,"mob"));
}
const a=model.calculate(s,target,"mob");
approx(a.average/a.normal,8.24101);
approx(model.calculate({...s,damageDelta:5},target,"mob").average/a.average,147/142);
const set=referenceBuild();
set.slots[0]={...model.emptySlot(0),enabled:true,name:"2타",coeff:250,hits:2,cd:10,miss:50};
set.slots[4]={...model.emptySlot(4),enabled:true,name:"궁극",coeff:1200,cd:10};
const ro=model.rotation(set,a);
approx(ro.rows[0].cooldown,3);approx(ro.rows[0].perCast,a.average*2.5);
approx(ro.rows[0].dps,a.average*2.5/3);
approx(ro.rows[4].cooldown,60);
assert.equal(ro.rows[0].uses,20);assert.equal(ro.rows[4].uses,1);
approx(ro.total/60,ro.dps);
const noCdr={...a,cooldownReduction:0};
// With 59.8 s CD, a 0.2 s delay pushes the second cast exactly outside the window.
const delayed=referenceBuild();
Object.assign(delayed.slots[0],{enabled:true,cd:59.8,hits:4});
assert.equal(model.rotation(delayed,noCdr).rows[0].uses,2);
delayed.slots[4].enabled=true;
const boundary=model.rotation(delayed,noCdr);
assert.equal(boundary.rows[4].firstCast,0);
approx(boundary.rows[0].firstCast,0.2);
assert.equal(boundary.rows[0].uses,1);
approx(boundary.total,boundary.rows[0].perCast+boundary.rows[4].perCast);
// A single cast can produce multiple hits without taking additional cast slots.
const crowded=referenceBuild();
Object.assign(crowded.slots[0],{enabled:true,coeff:100,cd:0.05,hits:4});
const solo=model.rotation(crowded,a);
assert.equal(solo.rows[0].uses,300);
approx(solo.total,300*4*a.average,1e-5);
for(const slot of crowded.slots) Object.assign(slot,{enabled:true,cd:0.05});
const combined=model.rotation(crowded,a,2);
[0.2,0.4,0.6,0.8,0].forEach((time,i)=>approx(combined.rows[i].firstCast,time));
assert.equal(combined.rows.reduce((n,row)=>n+row.uses,0),300);
assert.equal(combined.rows[4].uses,1);
assert.deepEqual(combined.rows.slice(0,4).map(row=>row.uses),[75,75,75,74]);
approx(combined.dps,combined.total/60);
set.slots[0].cd=7;
assert.equal(model.rotation(set,noCdr).rows[0].uses,9);
approx(model.rotation(set,noCdr).rows[0].dps,ro.rows[0].perCast*9/60);
set.slots[0].cd=10;
approx(ro.dps,ro.rows[0].dps+ro.rows[4].dps);
const mixed=referenceBuild();
mixed.slots[0]={...model.emptySlot(0),enabled:true,coeff:100,cd:10,hits:4};
for(const chance of [0,75,100]){
  const direct=model.calculate({...s,chance},target,"mob");
  const row=model.rotation(mixed,direct).rows[0];
  approx(row.expectedCritHits,4*chance/100);
  approx(row.perCast,4*((1-chance/100)*direct.normal+(chance/100)*direct.critical));
}
const slot=mixed.slots[0];
slot.minCd=4;
assert.equal(model.rotation(mixed,a).rows[0].uses,20);
slot.useMinCd=true;
const floor=model.rotation(mixed,a);
approx(floor.rows[0].cooldown,4);
assert.equal(floor.rows[0].uses,15);
approx(floor.total,15*4*a.average,1e-6);
approx(model.rotation(mixed,noCdr).rows[0].cooldown,10);
approx(model.rotation(mixed,a,2).rows[0].cooldown,6);
slot.minCd=4.5;
approx(model.rotation(mixed,a).rows[0].cooldown,4.5);
for(const bad of [0,-1,null,NaN,Infinity]){
  slot.minCd=bad;
  assert.throws(()=>model.rotation(mixed,a),/최소 쿨타임/);
}
slot.useMinCd=false;
approx(model.rotation(mixed,a).rows[0].cooldown,3);
approx(model.skillCooldown({useMinCd:true,minCd:120},true,70,2),60);
assert.equal(model.rotation(model.emptyBuild(),a).total,0);
const withCoreAndCoupon=model.calculate({...s,strInvested:90,strGear:10,strCore:40,strPct:100,strPctDelta:15},target,"mob");
approx(withCoreAndCoupon.after.str,255);
const base={...model.emptyBuild(),weapon:"sword",level:100,attack:1320,strInvested:80,strGear:20,strPct:50,strCore:10,crit:200};
approx(model.totalStat(base,"str"),160);
const projection={...base,statReference:model.sheetStats(base),strInvested:90};
const projected=model.calculate(projection,target,"mob");
approx(projected.after.str,175);
approx(projected.attack,1010*1.35);
approx(projected.critPct,202.25);
approx(model.calculate({...base,statReference:model.sheetStats(base),strPct:65},target,"mob").attack,1000*1.35);
approx(model.calculate({...projection,statReference:null},target,"mob").attack,1320);
const fresh=model.emptyBuild();
for(const val of Object.values(fresh))if(typeof val==="number")assert.equal(val,0);
approx(model.rotation(set,a,2).rows[0].cooldown,6);
const boosted=model.calculate({...s,cdr:20,cdrDelta:70},target,"mob");
approx(boosted.cooldownReduction,70);
const crossed=model.defense("mob",{armor:100,reduction:60},250,0);
approx(crossed.left,0);approx(crossed.percent,10);
const pvp=model.calculate(s,{...target,defBonus:50,engrave:20,evasion:100,reduction:20,pvpScale:50},"pvp");
approx(pvp.level,1);approx(pvp.dodge,75);
const defender={...s,ownArmor:1000,ownReduction:20};
const enemyAttack={incomingAttack:10000,incomingFlat:100,incomingPen:50,pvpScale:100};
approx(model.incomingHit(defender,enemyAttack,"mob"),10000*.8*150/550*.8);
approx(model.incomingHit(defender,enemyAttack,"boss"),10000*.8*150/550*.8);
approx(model.incomingHit(defender,enemyAttack,"pvp"),10000*150/600*.8);
assert.equal(model.incomingHit(defender,{incomingAttack:0},"pvp"),null);
approx(model.incomingHit({...defender,ownReduction:100},enemyAttack,"mob"),0);
for(const weapon of Object.keys(model.weapons))assert.ok(Number.isFinite(model.calculate({...s,weapon},target,"mob").average));
console.log("통과 · 평타 기준 사례, 레벨 19개 경계와 보피 결합, 관통, 대인 회피, 무기, 타수별 치명, 스킬 4+1 및 60초 쿨 경계");
