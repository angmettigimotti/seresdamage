/* 세레스 온라인 · 표시 능력치 기반 비교. 브라우저와 회귀검사가 같은 식을 사용한다. */
"use strict";
const Seres = (() => {
  const weapons = {
    dagger: ["단검", "dual", .002], sword: ["검", "str", .002],
    greatsword: ["대검", "str", .002], spear: ["창", "str", .002],
    gauntlet: ["건틀릿", "str", .002], bow: ["활", "dex", .0025],
    rifle: ["마도총 · 라이플", "dex", .0015], sniper: ["마도총 · 스나이퍼", "int", .002],
    wand: ["완드", "int", .002], scythe: ["낫", "int", .002],
    custom: ["직접 설정", "", 0]
  };
  const stats = ["str", "dex", "con", "int"];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const positive = (v, label) => {
    if (!Number.isFinite(v) || v < 0) throw Error(label + " 적용값은 0 이상이어야 해요.");
    return v;
  };
  const thresholds = [[10,1.5],[6,1.4],[4,1.3],[2,1.2],[1,1.1],[-5,1],[-6,.9],[-7,.8],[-8,.7],[-9,.6],[-19,.5]];
  function levelFactor(player, enemy, mode) {
    if (mode === "pvp") return 1;
    const row = thresholds.find(([min]) => player - enemy >= min);
    const value = row ? row[1] : .01;
    return mode === "boss" ? Math.min(1, value) : value;
  }
  function defense(mode, t, flatPen, percentPen) {
    if (mode === "pvp") {
      if (t.engrave > t.defBonus) throw Error("방어 각인%는 방어력% 합 이하로 입력하세요.");
      const adjusted = t.armor * (100 + t.defBonus - t.engrave / 2) / (100 + t.defBonus);
      // 대인전 혼합 관통 순서는 실측 대기. 받피감은 몬스터의 %방어와 별도.
      const left = Math.max(0, adjusted - flatPen) * (1 - clamp(percentPen / 100, 0, 1));
      return {left, percent: t.reduction, factor: 150/(150+left)*(1-t.reduction/100)};
    }
    const spareFlat = Math.max(0, flatPen - t.armor);
    const sparePercent = Math.max(0, percentPen - t.reduction);
    const left = Math.max(0,t.armor-flatPen) * (1-clamp(sparePercent/100,0,1));
    const percent = Math.max(0,t.reduction-percentPen-100*spareFlat/(150+spareFlat));
    return {left, percent, factor: 150/(150+left)*(1-percent/100)};
  }
  function totalStat(s, key, applyOptions=false) {
    const beforePct=s.legacyBases[key] ?? (s[key+"Invested"]+s[key+"Gear"]);
    const base=positive(beforePct+(applyOptions?s[key+"FlatDelta"]:0),"배율 적용 전 스탯");
    const pct=s[key+"Pct"]+(applyOptions?s[key+"PctDelta"]+s.allDelta:0);
    const percent=positive(1+pct/100,"스탯 배율");
    return base*percent+s[key+"Core"];
  }
  function sheetStats(s) {
    return {
      totals:Object.fromEntries(stats.map(k=>[k,totalStat(s,k)])),
      invested:Object.fromEntries(stats.map(k=>[k,s.legacyBases[k]!=null?null:s[k+"Invested"]]))
    };
  }
  // 받는 단발 피해는 스킬 조합의 공격 DPS와 별도로 표시한다.
  function incomingHit(build, target, mode) {
    if (!target.incomingAttack) return null;
    if (mode === "pvp") {
      const armor = defense("pvp", {
        armor: build.ownArmor, defBonus: build.ownDefBonus, engrave: build.ownEngrave,
        reduction: build.ownReduction
      }, target.incomingFlat, target.incomingPen);
      return target.incomingAttack * armor.factor * (target.pvpScale || 100) / 100;
    }
    const left = Math.max(0, build.ownArmor * (1 - target.incomingPen / 100) - target.incomingFlat);
    return target.incomingAttack * 0.8 * 150 / (150 + left) * (1 - build.ownReduction / 100);
  }
  function weaponFactor(totals, key, coeff) {
    const primary = key === "dual" ? totals.str + totals.dex : totals[key];
    return 1 + primary*coeff;
  }
  function displayAttackFromBase(s) {
    const [,main,rate]=weapons[s.weapon];
    const custom=s.weapon==="custom";
    return s.attack*weaponFactor(sheetStats(s).totals,custom?s.customMain:main,custom?s.customRate/100:rate)*(1+s.damage/100);
  }
  function calculate(s,t,mode) {
    const sheet=s.statReference ?? sheetStats(s);
    const before=sheet.totals;
    const after=Object.fromEntries(stats.map(k=>[k,totalStat(s,k,true)]));
    const custom = s.weapon === "custom";
    const [,main,rate] = weapons[s.weapon];
    const key = custom ? s.customMain : main;
    const coeff = custom ? s.customRate/100 : rate;
    const magic = custom ? s.customType==="magic" : key==="int";
    const oldWeapon = weaponFactor(before,key,coeff), newWeapon=weaponFactor(after,key,coeff);
    const damage=positive(s.damage+s.damageDelta,"피해량");
    const raw = s.attack/oldWeapon/(1+s.damage/100);
    const pointChange=k=>sheet.invested[k]==null||s.legacyBases[k]!=null?0:s[k+"Invested"]-sheet.invested[k];
    const baseAttackChange=magic?pointChange("int"):pointChange("str")+pointChange("dex")*.5;
    const attack = positive(raw+s.attackDelta+baseAttackChange,"기초 공격력")*newWeapon*(1+damage/100);
    const dexCrit = d => Math.min(50, d*.1);
    const chance = clamp(s.chance+s.chanceDelta+dexCrit(after.dex)-dexCrit(before.dex),0,100);
    const critPct = s.crit+s.critDelta+(after.str-before.str)*.15+
      (Math.max(0,after.dex-500)-Math.max(0,before.dex-500))*.15;
    if (critPct<100) throw Error("변경 후 치명타 배수가 1배 미만이에요. 치피는 기본 150%를 포함해 입력하세요.");
    const boss=positive(s.boss+s.bossDelta,"보스 피해"), final=positive(s.final+s.finalDelta,"최종 피해");
    const flat=positive(s.flat+s.flatDelta,"고정 방관"), pen=positive(s.pen+s.penDelta,"방관%");
    const armor=defense(mode,t,flat,pen);
    const level=levelFactor(s.level,t.level,mode);
    const intBonus=magic ? 1+Math.max(0,after.int-1000)*.0005 : 1;
    const dodge = mode==="pvp" ? clamp(t.evasion-s.accuracy,0,75) : 0;
    const damageFactor=level*armor.factor*(1+final/100)*intBonus*
      (mode==="boss"?1+boss/100:1)*(mode!=="pvp"&&s.guild?1.1:1)*(mode==="pvp"?(t.pvpScale || 100)/100:1);
    const normal=attack*damageFactor;
    const critical = normal*critPct/100;
    const hitFactor=damageFactor*(1+(critPct/100-1)*chance/100)*(1-dodge/100);
    const average=attack*hitFactor;
    const intCdr = n => Math.min(50,n*.05);
    const cooldownReduction=clamp(s.cdr+s.cdrDelta+intCdr(after.int)-intCdr(before.int),0,70);
    if (![average,critical].every(Number.isFinite)) throw Error("계산 범위를 넘었어요.");
    return {normal,critical,average,hitFactor,cooldownReduction,armor,level,pen,flat,chance,critPct,attack,boss,damage,dodge,after,
      low:normal*.7,high:normal*1.3,critLow:critical*.7,critHigh:critical*1.3};
  }
  const fightSeconds=60;
  const castInterval=0.2;
  const timeTolerance=1e-10;
  function skillCooldown(slot,ultimate,reduction,zoneFactor) {
    if (ultimate) return 60;
    if (!Number.isFinite(slot.cd) || slot.cd<=0) throw Error("일반 스킬 기본 쿨타임은 0초보다 커야 해요.");
    if (slot.useMinCd && (!Number.isFinite(slot.minCd) || slot.minCd<=0))
      throw Error("최소 쿨타임을 사용하려면 0초보다 큰 값을 입력하세요.");
    const reduced=slot.cd*(1-reduction/100)*zoneFactor;
    if (!Number.isFinite(reduced) || reduced<=0) throw Error("적용할 쿨타임을 확인하세요.");
    return slot.useMinCd ? Math.max(reduced,slot.minCd) : reduced;
  }
  function rotation(build, profile, zoneFactor=1) {
    const rows=build.slots.map((slot,index)=>{
      if (!slot.enabled) return null;
      const ultimate=index===4;
      const cooldown=skillCooldown(slot,ultimate,profile.cooldownReduction,zoneFactor);
      if (!Number.isInteger(slot.hits) || slot.hits<1 || !Number.isFinite(slot.miss) || slot.miss<0 || slot.miss>100)
        throw Error("스킬의 타수와 적중 비율을 확인하세요.");
      const extra=slot.stat==="none" ? 0 : profile.after[slot.stat]*slot.statPct/100;
      const basePerHit=profile.attack*slot.coeff/100+extra;
      const landed=1-slot.miss/100;
      const perCast=basePerHit*slot.hits*profile.hitFactor*landed;
      const expectedCritHits=slot.hits*profile.chance/100*landed*(1-profile.dodge/100);
      return {name:slot.name||("슬롯 "+(index+1)),ultimate,cooldown,perCast,expectedCritHits,
        firstCast:null,uses:0,total:0,dps:0};
    });
    // 동률 시 궁극기, 일반 슬롯 순. 먼저 준비돼 기다린 스킬이 우선이다.
    const queue=[rows[4], ...rows.slice(0,4)].filter(Boolean).map(row=>({row,readyAt:0}));
    let nextCastAt=0;
    while (queue.length && nextCastAt < fightSeconds-timeTolerance) {
      let next=queue[0];
      for (const entry of queue) {
        if (entry.readyAt < next.readyAt-timeTolerance) next=entry;
      }
      const castAt=Math.max(next.readyAt,nextCastAt);
      if (castAt >= fightSeconds-timeTolerance) break;
      if (next.row.uses===0) next.row.firstCast=castAt;
      next.row.uses++;
      next.readyAt=castAt+next.row.cooldown;
      nextCastAt=castAt+castInterval;
    }
    let total=0;
    for (const {row} of queue) {
      row.total=row.perCast*row.uses;
      row.dps=row.total/fightSeconds;
      total+=row.total;
    }
    if (!Number.isFinite(total)) throw Error("스킬 수치가 계산 범위를 넘었어요.");
    return {rows,total,dps:total/fightSeconds};
  }
  function emptySlot(index) {
    return {enabled:false,name:"",coeff:0,stat:"none",statPct:0,hits:1,cd:index===4?60:0,useMinCd:false,minCd:0,miss:0};
  }
  function emptyBuild() {
    const s={weapon:"",level:0,attack:0,flat:0,pen:0,
      damage:0,final:0,boss:0,chance:0,crit:0,accuracy:0,guild:false,
      ownArmor:0,ownReduction:0,ownDefBonus:0,ownEngrave:0,
      legacyBases:{},statReference:null,
      customMain:"str",customType:"physical",customRate:0,cdr:0,cdrDelta:0,
      slots:Array.from({length:5},(_,index)=>emptySlot(index))};
    for(const k of stats) for(const suffix of ["Invested","Gear","Pct","Core","PctDelta","FlatDelta"]) s[k+suffix]=0;
    for(const k of ["all","attack","damage","final","boss","chance","crit","flat","pen"]) s[k+"Delta"]=0;
    return s;
  }
  return {weapons,stats,thresholds,calculate,totalStat,sheetStats,displayAttackFromBase,levelFactor,defense,incomingHit,rotation,skillCooldown,fightSeconds,emptySlot,emptyBuild};
})();
if (typeof module!=="undefined" && module.exports) module.exports=Seres;
