"use strict";
const $ = id => document.getElementById(id);
const clone = value => JSON.parse(JSON.stringify(value));
const escapeText = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = (n,d=1) => n.toLocaleString("ko-KR",{maximumFractionDigits:d});
const storageKey="seres.combat.v1";
function fresh() {
  const emptyTarget={name:"",level:0,armor:0,reduction:0,incomingAttack:0,incomingFlat:0,incomingPen:0};
  return {mode:"mob",kind:"plain",tab:"A",builds:{A:Seres.emptyBuild(),B:Seres.emptyBuild()},library:[],
    targets:{
      mob:{...emptyTarget},boss:{...emptyTarget},
      pvp:{...emptyTarget,evasion:0,defBonus:0,engrave:0,pvpScale:0,zone:0}
    }};
}
function readSlot(old={},i){
  const slot=Seres.emptySlot(i);
  for(const key of Object.keys(slot))if(Object.hasOwn(old,key))slot[key]=old[key];
  if(Object.hasOwn(old,"landing")){
    slot.miss=Number.isFinite(old.landing)?100-old.landing:null;
  }
  return slot;
}
function readBuild(old){
  const s=Seres.emptyBuild();
  for(const key of Object.keys(s))if(Object.hasOwn(old,key)&&key!=="slots")s[key]=old[key];
  for(const k of Seres.stats){
    if(!Object.hasOwn(old,k+"Invested") && Number.isFinite(old[k])){
      const legacyBase=(old[k]-s[k+"Core"])/(1+s[k+"Pct"]/100);
      if(legacyBase!==0)s.legacyBases[k]=legacyBase;
    }
  }
  if(old.attackMode==="base" && Seres.weapons[s.weapon] && Number.isFinite(s.attack))s.attack=Seres.displayAttackFromBase(s);
  if(Array.isArray(old.slots)&&old.slots.length===5)s.slots=old.slots.map(readSlot);
  return s;
}
let state=fresh();
try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved?.builds?.A?.slots?.length===5 && saved?.builds?.B?.slots?.length===5 &&
     Object.hasOwn(state.targets,saved.mode) && ["plain","skills"].includes(saved.kind) && ["A","B"].includes(saved.tab)) {
    for (const letter of ["A","B"])state.builds[letter]=readBuild(saved.builds[letter]);
    if(Array.isArray(saved.library))state.library=saved.library.map(x=>({...x,skill:readSlot(x.skill,x.ult?4:0)}));
    state.mode=saved.mode;state.kind=saved.kind;state.tab=saved.tab;
    if(saved.targets)save();
  }
}catch{}
const active=()=>state.builds[state.tab];
const subjectName=id=>"세팅 "+id;
const target=()=>state.targets[state.mode];
function save(){
  const {builds,library,tab,kind,mode}=state;
  try{localStorage.setItem(storageKey,JSON.stringify({builds,library,tab,kind,mode}));return true;}catch{return false;}
}
function toast(s){$("message").textContent=s; clearTimeout(toast.timer); toast.timer=setTimeout(()=>$("message").textContent="",2200);}
const option=(v,label,selected)=>'<option value="'+escapeText(v)+'"'+(String(v)===String(selected)?" selected":"")+'>'+escapeText(label)+'</option>';
function field(obj,k,label,config={}){
  const {group="build",slot="",type="number",values,min=0,max,step="any"}=config;
  const attrs=' data-group="'+group+'" data-key="'+k+'"'+(slot!==""?' data-slot="'+slot+'"':"");
  if(type==="check")return '<label class="tick"><input type="checkbox"'+attrs+(obj[k]?" checked":"")+'>'+escapeText(label)+'</label>';
  const tag=values?'<select'+attrs+'>'+values.map(([v,l])=>option(v,l,obj[k])).join("")+'</select>':
    '<input type="'+type+'"'+attrs+' value="'+escapeText(obj[k])+'"'+(type==="number"?' required step="'+step+'"'+(min===null?'':' min="'+min+'"')+(max!==undefined?' max="'+max+'"':''):' maxlength="55"')+'>';
  return '<label class="field">'+escapeText(label)+tag+'</label>';
}
const grid=fields=>'<div class="grid">'+fields.join("")+'</div>';
const group=(title,content,id,open=false)=>'<details class="group" data-detail="'+id+'"'+(open?' open':'')+'><summary>'+title+'</summary>'+content+'</details>';
const hint=s=>'<p class="sub">'+s+'</p>';
const statLabels={str:"힘 STR",dex:"민첩 DEX",con:"체력 CON",int:"지능 INT"};
const presetKinds={stats:"스탯",skills:"스킬 조합"};
const presetPrefix=type=>"seres.combat.preset."+type+".";
function presetNames(type){
  const names=[], prefix=presetPrefix(type);
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(key?.startsWith(prefix))names.push(key.slice(prefix.length));
    }
  }catch{}
  return names.sort((a,b)=>a.localeCompare(b,"ko"));
}
function setupPresets(){
  $("presets").innerHTML=Object.entries(presetKinds).map(([type,title])=>'<section><h3>'+title+' 프리셋</h3>'+
    '<div class="actions"><input aria-label="'+title+' 프리셋 이름" id="name-'+type+'" placeholder="프리셋 이름" maxlength="55"><button data-act="storePreset" data-value="'+type+'">현재 '+title+' 저장</button></div>'+
    '<div class="actions"><select id="saved-'+type+'" aria-label="저장한 '+title+' 프리셋"></select><button data-act="loadPreset" data-value="'+type+'">불러오기</button><button data-act="deletePreset" data-value="'+type+'">삭제</button></div></section>').join("");
  for(const type of Object.keys(presetKinds))refreshPresets(type);
}
function refreshPresets(type,selected=$("saved-"+type).value){
  const names=presetNames(type);
  $("saved-"+type).innerHTML=option("",names.length?"프리셋 선택":"저장한 프리셋 없음","")+names.map(name=>option(name,name,selected)).join("");
  $("saved-"+type).value=names.includes(selected)?selected:"";
}
function presetAction(act,type){
  if(!Object.hasOwn(presetKinds,type))return;
  const saving=act==="storePreset";
  const name=(saving?$("name-"+type).value:$("saved-"+type).value).trim();
  if(!name){toast(saving?"프리셋 이름을 입력하세요.":"프리셋을 선택하세요.");return;}
  const key=presetPrefix(type)+name;
  const label=presetKinds[type]+" 프리셋 ‘"+name+"’";
  try{
    if(saving){
      const {slots,...stats}=active();
      localStorage.setItem(key,JSON.stringify(type==="skills"?slots:stats));
      refreshPresets(type,name);toast(label+" 저장 완료");return;
    }
    if(act==="deletePreset"){
      if(!window.confirm(label+"을 삭제할까요?"))return;
      localStorage.removeItem(key);refreshPresets(type);toast(label+" 삭제 완료");return;
    }
    const saved=JSON.parse(localStorage.getItem(key));
    if(!saved){refreshPresets(type);toast("저장된 프리셋을 찾을 수 없어요.");return;}
    if(type==="skills"){
      if(!Array.isArray(saved)||saved.length!==5)throw Error();
      active().slots=saved.map(readSlot);
    }else{
      if(Array.isArray(saved)||typeof saved!=="object")throw Error();
      state.builds[state.tab]={...readBuild(saved),slots:active().slots};
    }
    save();renderEditor(true);results();
    toast(subjectName(state.tab)+"에 "+label+" 적용 완료");
  }catch{toast("이 브라우저의 프리셋 저장 공간을 확인하세요.");}
}
function tabs(id,items,current,act){$(id).innerHTML=items.map(([v,l])=>'<button type="button" data-act="'+act+'" data-value="'+v+'" aria-pressed="'+(v===current)+'">'+l+'</button>').join("");}
function renderTarget(){
  const t=target(),pvp=state.mode==="pvp";
  const f=(k,l,o={})=>field(t,k,l,{group:"target",...o});
  let content=grid([f("name","대상 이름",{type:"text"}),f("level","상대 레벨",{step:1}),f("armor",pvp?"상대 표시 방어력":"몬스터 방어력"),f("reduction",pvp?"상대 받는 피해 감소 (%)":"몬스터 피해감소 (%)",{max:100})]);
  if(pvp)content+='<p class="warn">현재 PvP 결과는 기존 추정식입니다. 공식 피해는 <a href="https://seresonline.co.kr/guide/pvp">세레스 PvP 계산기</a>에서 확인하세요.</p>'+grid([f("evasion","상한 적용 전 회피 (%)"),f("defBonus","상대 방어력% 합"),f("engrave","그중 일반 각인 방어력%"),f("pvpScale","대인 피해 보정 (%)"),f("zone","일반 스킬 전장 쿨 배율")])+hint("보정값이 0이면 대인 피해 100%, 일반 스킬 쿨 ×2를 사용합니다. 궁극기는 60초입니다. 기존 추정식과 공식의 차이는 검증 노트에서 볼 수 있습니다.");
  else if(state.mode==="boss")content+=hint("보스 도감의 수치를 입력하세요. 내 레벨이 높아도 최대 ×1.00이며, 낮을 때는 일반몹과 같은 단계로 감소합니다.");
  else content+=hint("몬스터 도감에 적힌 방어력과 피해감소를 입력하세요.");
  content+=group("상대 공격 · 받는 피해 비교",grid([f("incomingAttack",pvp?"상대 일반타 · 방어 적용 전":"몬스터 공격력"),f("incomingFlat","상대 고정 방관"),f("incomingPen","상대 방관 (%)")])+hint("상대 공격력 0은 미입력으로 처리합니다."),"enemyAttack");
  $("target").innerHTML=content;
}
function renderStats(){
  const s=active(),f=(k,l,o)=>field(s,k,l,o);
  let content=grid([f("weapon","무기군",{values:[["","무기 선택"],...Object.entries(Seres.weapons).map(([k,[l]])=>[k,l])]}),f("level","내 레벨",{step:1}),
    f("attack","정보창에 표시된 공격력 / 마력"),f("damage","피해량 · 물리 또는 마법 피해 증가 (%)"),f("pen","방어 관통 (%)"),f("flat","고정 방어 관통"),f("chance","표시 치확 (%)",{max:100}),f("crit","표시 치피 (%)"),f("boss","보스 피해 (%)"),f("final","최종 피해 · 코어 도감 등 (%)"),f("cdr","표시 쿨감 (%)",{max:70})]);
  if(s.weapon==="custom")content+=grid([f("customMain","주스탯",{values:[["str","STR"],["dex","DEX"],["int","INT"],["con","CON"],["dual","STR + DEX"]]}),f("customRate","1포인트당 무기 배율 (%)"),f("customType","공격 유형",{values:[["physical","물리"],["magic","마법"]]})]);
  content+=hint("무기를 착용한 상태의 정보창 수치를 입력하세요. 치피는 기본 150%가 포함된 값입니다. 교체 후 표시 치확·쿨감을 직접 입력했다면 해당 변화량은 0으로 두세요.");
  content+='<h3>현재 스탯</h3>'+hint("세부 능력치에서 직접 찍은 포인트와 스탯%를 옮겨 적으세요. 장비·각인·요리나 코어·쿠폰 수치가 있다면 아래 ‘추가 스탯과 교체 옵션’에 입력하세요.");
  if(s.statReference)content+=hint('복사한 정보창 수치를 기준으로 스탯 변경 효과를 계산합니다. 현재 장착 상태의 정보창 수치를 새로 입력할 때는 <button class="quiet" type="button" data-act="useSheet">현재 스탯을 기준으로 사용</button>');
  for(const [k,l] of Object.entries(statLabels)){
    content+='<div class="statrow"><strong>'+l+'</strong>'+f(k+"Invested","직접 찍은 스탯",{step:1})+f(k+"Pct","스탯%")+'<div class="stattotal">총 스탯 <output id="total-'+k+'"></output></div></div>';
    if(s.legacyBases[k]!=null)content+='<p class="sub" id="legacy-'+k+'">이전 프리셋의 배율 전 합계 '+fmt(s.legacyBases[k],3)+'을 사용 중입니다. 직접 찍은 포인트와 장비·각인·요리 수치를 입력하면 새 내역으로 계산합니다.</p>';
  }
  const deltas=[["pen","방관 (%p)"],["flat","고정 방관"],["damage","피해량 (%p)"],["chance","치확 (%p)"],["crit","치피 (%p)"],["boss","보스 피해 (%p)"],["final","최종 피해 (%p)"],["attack","배율 전 고정 공격력"],["all","올스탯 (%p)"],["cdr","쿨감 (%p)"]];
  content+=group("추가·교체할 옵션",hint("교체 후 − 교체 전 차이를 넣으세요. 아래 수치는 스탯창의 현재 값에 추가됩니다.")+grid(deltas.map(([k,l])=>f(k+"Delta",l,{min:null}))),"deltas",true);
  let statBox=hint("힘 +15%처럼 스탯 옵션을 교체할 때 입력하세요. ‘배율에 영향받지 않는 스텟’에는 현재 총 스탯 중 장착 코어와 스탯 쿠폰에서 얻은 수치를 더해 적습니다. 예를 들어 코어 STR +30과 쿠폰 STR +10이면 힘 칸에 40을 입력하세요. 장비·각인·요리로 더해진 수치는 배율 적용 전 스탯에 포함됩니다.")+'<a href="https://seresonline.co.kr/guide/stats" target="_blank" rel="noopener">공식 스탯 가이드</a>';
  for(const [k,l] of Object.entries(statLabels)) statBox+='<h3>'+l+'</h3>'+grid([f(k+"Gear","장비·각인·요리로 얻은 스탯"),f(k+"Core","배율에 영향받지 않는 스텟"),f(k+"FlatDelta","배율 적용 전 스탯 변화",{min:null}),f(k+"PctDelta","스탯% 변화 (%p)",{min:null})]);
  content+=group("추가 스탯과 교체 옵션",statBox,"stats");
  content+=group("추가 전투 조건",grid([f("accuracy","적중률 (%) · PvP")])+f("guild","에르가나 점령 효과 · PvE ×1.10",{type:"check"}),"effects");
  const defenses=[f("ownArmor","내 표시 방어력"),f("ownReduction","내 받는 피해 감소 (%)",{max:100})];
  if(state.mode==="pvp")defenses.push(f("ownDefBonus","내 방어력% 합"),f("ownEngrave","그중 일반 각인 방어력%"));
  content+=group("내 방어 · 받는 피해 비교",grid(defenses)+hint("세팅을 착용했을 때의 방어력을 입력하세요. ‘받는 피해 감소’에는 장비·버프 합을 넣습니다. 방어력에서 환산한 감소율은 이미 계산에 들어갑니다."),"ownDefense");
  return content;
}
function renderSlots(){
  const s=active();
  let html='<div class="slots"><h2>장착 스킬</h2>'+hint("사용할 슬롯을 체크하고 한 타의 계수와 시전당 타수를 입력하세요. 예를 들어 총 600%를 같은 세기로 3번 때리면 타격당 200%, 3타입니다. 각 타격에 치확을 따로 적용합니다.");
  s.slots.forEach((v,i)=>{
    const ult=i===4,tag=ult?"궁극기":"일반 "+(i+1);
    const f=(k,l,o={})=>field(v,k,l,{group:"slot",slot:i,...o});
    const names='<div class="actions"><select aria-label="'+tag+' 저장한 스킬 불러오기" data-libslot="'+i+'">'+option("","저장한 스킬 불러오기","")+state.library.filter(z=>z.ult===ult).map(z=>option(z.id,z.skill.name,null)).join("")+'</select><button data-act="saveSkill" data-value="'+i+'">이 스킬 저장</button></div>';
    html+='<details class="slot" data-detail="slot'+i+'"'+(i===0?' open':'')+'><summary><span id="slot-title-'+i+'">'+tag+' · '+escapeText(v.name||"빈 슬롯")+'</span></summary>'+f("enabled","이 슬롯 사용",{type:"check"})+
      grid([f("name","스킬 이름",{type:"text"}),f("coeff","타격당 공격력 / 마력 (%)"),f("hits","시전당 타수",{min:1,step:1}),ult?'<div class="field"><small>기본 쿨타임</small><br><b>60초 · 쿨감 제외</b></div>':f("cd","기본 쿨타임 (초)"),f("miss","빗나가는 타격 비율 (%)",{max:100}),
      f("stat","추가 스탯 계수 대상",{values:[["none","없음"],...Object.entries(statLabels)]}),f("statPct","타격당 추가 스탯 계수 (%)")])+
      (ult?"":f("useMinCd","최소 쿨타임 사용",{type:"check"})+
        '<div id="min-cd-'+i+'"'+(v.useMinCd?"":" hidden")+'>'+f("minCd","최소 쿨타임 (초)")+
        hint("현재 전투 모드에서 이 스킬을 다시 쓸 수 있는 가장 짧은 시간을 입력하세요. 쿨감과 전장 배율 적용 후 이 값까지 줄어듭니다.")+'</div>')+names+'</details>';
  });
  return html+hint("빗나가는 비율이 0%면 모든 타격을, 25%면 4타 중 평균 3타를 반영합니다.")+'</div>';
}
function renderEditor(restore){
  const previous=restore?new Map([...$("editor").querySelectorAll("[data-detail]")].map(e=>[e.dataset.detail,e.open])):new Map();
  $("editor").innerHTML=(state.kind==="skills"?renderSlots():"")+renderStats();
  updateStatTotals();
  for(const e of $("editor").querySelectorAll("[data-detail]"))if(previous.has(e.dataset.detail)) e.open=previous.get(e.dataset.detail);
  tabs("tabs",["A","B"].map(k=>[k,subjectName(k)]),state.tab,"tab");
  $("copy").textContent=subjectName(state.tab==="A"?"B":"A")+"로 복사";
}
function updateStatTotals(){
  const s=active();
  for(const k of Seres.stats){
    const values=["Invested","Gear","Core","Pct"].map(key=>s[k+key]);
    let shown="—";
    if(values.every(Number.isFinite)){
      try{shown=fmt(Seres.totalStat(s,k),2);}catch{}
    }
    $("total-"+k).textContent=shown;
  }
}
function renderControls(){
  tabs("modes",[["mob","일반몹"],["boss","보스"],["pvp","PvP"]],state.mode,"mode");
  tabs("kinds",[["plain","조건 없음"],["skills","스킬 조합"]],state.kind,"kind");
}
const numericBuildKeys=Object.entries(Seres.emptyBuild()).filter(([,v])=>typeof v==="number").map(([k])=>k);
function validateBuild(s,useSkills){
  for(const key of numericBuildKeys){
    const value=s[key];
    if(!Number.isFinite(value) || (value<0 && !key.endsWith("Delta")))throw Error("능력치 입력값을 확인하세요.");
  }
  if(s.chance>100||s.crit<100||s.cdr>70||s.ownReduction>100||s.level<1||!Number.isInteger(s.level))throw Error("레벨 또는 치명·쿨감·받는 피해 감소 범위를 확인하세요.");
  if(useSkills)s.slots.forEach((v,i)=>{
    if(!v.enabled)return;
    if([v.coeff,v.statPct,v.hits,v.miss,...(i===4?[]:[v.cd])].some(x=>!Number.isFinite(x)||x<0))throw Error((i+1)+"번 스킬의 수치를 확인하세요.");
  });
}
function assess(which){
  const s=state.builds[which];
  if(!s.weapon||!s.level||!s.attack||!s.crit)return null;
  validateBuild(s,state.kind==="skills");
  const p=Seres.calculate(s,target(),state.mode);
  const rotation=state.kind==="skills"?Seres.rotation(s,p,state.mode==="pvp"?(target().zone||2):1):null;
  return {p,rotation};
}
const table=(cols,rows)=>'<div class="tablebox"><table><thead><tr>'+cols.map(x=>'<th scope="col">'+x+'</th>').join("")+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
const pairRow=(label,a,b,suffix="")=>[label,fmt(a,2)+suffix,fmt(b,2)+suffix];
function results(){
  const t=target(), skill=state.kind==="skills";
  try {
    if(Object.entries(t).some(([k,x])=>k!=="name"&&(!Number.isFinite(x)||x<0))||t.reduction>100||!Number.isInteger(t.level))throw Error("상대 설정의 수치를 확인하세요.");
    const readyA=assess("A"),readyB=assess("B");
    if((!readyA&&!readyB)||(state.mode!=="pvp"&&t.level===0)){
      $("result").innerHTML="<h2>입력 전</h2><p>무기군을 선택하고 내 레벨, 정보창 공격력 또는 마력, 표시 치피를 입력하세요."+(state.mode==="pvp"?"":" 상대 설정에 몬스터 레벨도 입력하세요.")+"</p>";
      $("breakdown").innerHTML="";return;
    }
    const {p:a,rotation:ra}=readyA||readyB,{p:b,rotation:rb}=readyB||readyA;
    const comparison=(headers,rows)=>table(headers,rows.map(([label,av,bv])=>[label,readyA?av:"—",readyB?bv:"—"]));
    const av=skill?ra.dps:a.average,bv=skill?rb.dps:b.average;
    const delta=av>0?((bv/av-1)*100):null;
    const missingA=!readyA||(skill&&!ra.rows.some(Boolean)), missingB=!readyB||(skill&&!rb.rows.some(Boolean));
    const deltaText=delta===null||missingA||missingB?"—":(delta>0?"+":"")+fmt(delta,2)+"%";
    const metricNote=skill?"60초 스킬 총피해 ÷ 60 · 단일 대상, 평타 제외":"일반타와 치명타 확률을 반영한 기댓값 · 스킬 제외";
    const nextStep=!readyA||!readyB?'<p>'+subjectName(!readyA?"A":"B")+'에 능력치를 입력하거나 다른 세팅을 복사하세요.</p>':missingA||missingB?'<p>'+ (missingA&&missingB?"두 세팅에서":subjectName(missingA?"A":"B")+"에서")+' 사용할 스킬을 선택하세요.</p>':"";
    $("result").innerHTML='<h2>'+escapeText(t.name||"상대")+' · '+(skill?"60초 스킬 조합 예상 DPS":"평타 한 번당 평균 피해")+'</h2><div class="scoregrid"><div><small>세팅 A</small><strong>'+(missingA?"—":fmt(av,0))+'</strong></div><div><small>세팅 B</small><strong>'+(missingB?"—":fmt(bv,0))+'</strong></div><div><small>세팅 A 대비 증감</small><strong class="accent">'+deltaText+'</strong></div></div><p>'+metricNote+(state.mode==="pvp"?" · PvP 추정":"")+' · <a class="detail-link" href="#breakdown">계산 내역</a></p>'+nextStep;
    const range=(l,h)=>fmt(l,0)+" ~ "+fmt(h,0);
    const stats=[pairRow("보정 후 공격력 / 마력",a.attack,b.attack),pairRow("최종 방관 (%)",a.pen,b.pen),pairRow("고정 방관",a.flat,b.flat),pairRow("관통 후 방어력",a.armor.left,b.armor.left),pairRow("남은 피해감소 (%)",a.armor.percent,b.armor.percent),pairRow("레벨 배율",a.level,b.level,"배"),pairRow("치확 (%)",a.chance,b.chance),pairRow("치피 배수",a.critPct/100,b.critPct/100,"배"),pairRow("피해량 (%)",a.damage,b.damage),pairRow("적용 보피 (%)",state.mode==="boss"?a.boss:0,state.mode==="boss"?b.boss:0),pairRow("적용 스킬 쿨감 (%)",a.cooldownReduction,b.cooldownReduction),pairRow("일반 평타 평균",a.normal,b.normal),pairRow("치명 평타 평균",a.critical,b.critical),["일반 평타 범위",range(a.low,a.high),range(b.low,b.high)],["치명 평타 범위",range(a.critLow,a.critHigh),range(b.critLow,b.critHigh)]];
    for(const [k,l] of Object.entries(statLabels))stats.push(pairRow("옵션 적용 후 "+l,a.after[k],b.after[k]));
    if(state.mode==="pvp")stats.push(pairRow("최종 회피 (%)",a.dodge,b.dodge));
    const receivedA=Seres.incomingHit(state.builds.A,t,state.mode),receivedB=Seres.incomingHit(state.builds.B,t,state.mode);
    stats.push(pairRow("내 표시 방어력",state.builds.A.ownArmor,state.builds.B.ownArmor));
    stats.push(["일반타 피격 시 평균 피해",receivedA===null?"상대 공격력 입력":fmt(receivedA,1),receivedB===null?"상대 공격력 입력":fmt(receivedB,1)]);
    let html="";
    if(skill){
      html+='<h2>스킬별 60초 피해</h2>'+hint("0초부터 60초 직전까지 일반 스킬과 궁극기의 시전 사이에 최소 0.2초를 둡니다. 먼저 준비된 스킬부터 사용하며, 동시에 준비되면 궁극기 → 일반 1~4 순서로 계산합니다.");
      const rows=[];
      for(let i=0;i<5;i++)for(const [letter,r] of [["A",readyA],["B",readyB]]){
        const v=r?.rotation.rows[i];
        if(v) rows.push([subjectName(letter)+" · "+(i===4?"궁극":"일반 "+(i+1)),escapeText(v.name),fmt(v.firstCast,3)+"초",fmt(v.cooldown,3)+"초",fmt(v.expectedCritHits,2)+"타",fmt(v.perCast,0),fmt(v.dps,0),v.uses+"회",fmt(v.total,0)]);
      }
      html+=rows.length?table(["세팅·슬롯","스킬","첫 시전","적용 쿨","시전당 기대 치명타","시전당 피해","60초 DPS","사용 횟수","60초 총피해"],rows):hint("사용할 스킬 슬롯을 켜고 계수와 기본 쿨타임을 입력하세요.");
      html+=comparison(["조합 합계","세팅 A","세팅 B"],[pairRow("60초 총피해",ra.total,rb.total),pairRow("60초 평균 DPS",ra.dps,rb.dps)]);
    }
    $("breakdown").innerHTML=html+'<h2 class="'+(skill?"sectionline":"")+'">세팅별 계산 내역</h2>'+comparison(["항목","세팅 A","세팅 B"],stats);
  } catch(e) {
    $("result").innerHTML='<h2>입력 확인</h2><p class="notice">'+escapeText(e.message)+'</p>';
    $("breakdown").innerHTML="";
  }
}
function render(restore=false){renderControls();renderTarget();renderEditor(restore);results();}
function changeField(el){
  const scope=el.dataset.group;
  const obj=scope==="target"?target():scope==="slot"?active().slots[Number(el.dataset.slot)]:active();
  const key=el.dataset.key;
  obj[key]=el.type==="checkbox"?el.checked:el.type==="number"?(el.validity.valid?el.valueAsNumber:null):el.value;
  if(scope==="build"){
    const k=Seres.stats.find(stat=>key===stat+"Invested"||key===stat+"Gear");
    if(k&&obj.legacyBases[k]!=null&&Number.isFinite(obj[key])){
      delete obj.legacyBases[k];
      const note=$("legacy-"+k);if(note)note.hidden=true;
    }
    if(["weapon","customType","customMain","customRate"].includes(key)&&obj.statReference){
      obj.statReference=null;
      const anchorButton=$("editor").querySelector('[data-act="useSheet"]');
      if(anchorButton)anchorButton.parentElement.hidden=true;
    }
    updateStatTotals();
  }
  if(scope==="slot"&&key==="name")$("slot-title-"+el.dataset.slot).textContent=(el.dataset.slot==="4"?"궁극기":"일반 "+(Number(el.dataset.slot)+1))+" · "+(el.value||"빈 슬롯");
  if(key==="weapon")renderEditor(true);
  if(scope==="slot"&&key==="useMinCd")$("min-cd-"+el.dataset.slot).hidden=!obj.useMinCd;
  if(scope!=="target")save();
  results();
}
document.addEventListener("input",e=>{if(e.target.matches("input[data-key]"))changeField(e.target);});
document.addEventListener("change",e=>{
  const el=e.target;
  if(el.matches("select[data-key]")) changeField(el);
  else if(el.matches("[data-libslot]")&&el.value){
    const saved=state.library.find(z=>z.id===el.value);
    if(saved){active().slots[Number(el.dataset.libslot)]={...clone(saved.skill),enabled:true};renderEditor(true);save();results();}
  }
});
document.addEventListener("click",e=>{
  const btn=e.target.closest("button");if(!btn)return;
  const {act,value}=btn.dataset;
  if(btn.id==="copy"){
    const other=state.tab==="A"?"B":"A";
    const copy=clone(active());
    if(!copy.statReference && copy.weapon && copy.attack>0 && copy.crit>=100)copy.statReference=Seres.sheetStats(copy);
    state.builds[other]=copy;state.tab=other;toast(subjectName(other)+"에 복사했어요.");
  }else if(act==="useSheet"){
    active().statReference=null;toast("현재 입력한 스탯을 정보창 기준으로 사용합니다.");
  }else if(act==="tab")state.tab=value;
  else if(act==="mode")state.mode=value;
  else if(act==="kind")state.kind=value;
  else if(["storePreset","loadPreset","deletePreset"].includes(act)){presetAction(act,value);return;}
  else if(act==="saveSkill"){
    const i=Number(value),v=active().slots[i];
    if(!v.name.trim()){toast("저장할 스킬 이름을 입력하세요.");return;}
    if([v.coeff,v.hits,v.statPct,v.miss].some(x=>!Number.isFinite(x))||v.hits<1){toast("스킬 수치를 확인하세요.");return;}
    try{Seres.skillCooldown(v,i===4,0,1);}catch(e){toast(e.message);return;}
    const id=(i===4?"u/":"s/")+v.name.trim();
    state.library=state.library.filter(z=>z.id!==id).concat({id,ult:i===4,skill:clone(v)});
    toast(save()?"현재 브라우저에 스킬을 저장했어요.":"브라우저 저장 공간을 확인하세요.");
    render(true);return;
  }else return;
  save();render();
});
setupPresets();
window.addEventListener("storage",e=>{
  for(const type of Object.keys(presetKinds))if(!e.key||e.key.startsWith(presetPrefix(type)))refreshPresets(type);
});
render();
