"use strict";
const defaults=[
  ["boss-core","보스 · 같은 페이즈에서 보피 코어 착용 전후 스탯과 평타 평균 비교"],
  ["boss-level","보스 · 레벨 우위 ×1.0, 보스가 6·10·20레벨 높을 때 감소 구간 검증"],
  ["pve-weapons","PvE · 검·대검·창·건틀릿·활·마법 무기·마도총 두 모드의 표시 공격력 및 평타 확인"],
  ["pve-cross","PvE · 고정 관통이 방어를 넘고 몬스터 %방어가 남는 교차 차감 확인"],
  ["pve-stats","PvE · 스탯%·코어·요리 변경 시 총 스탯과 치명 배율 대조"],
  ["skill-hit","스킬 · 툴팁의 타격당/시전당 계수와 타수, 타이탄 CON 추가분의 보정 위치 확인"],
  ["skill-crit","스킬 · 다단히트에서 한 시전 안의 치명·일반 타격이 섞이는지, 치명타가 불가능한 타격이 있는지 확인"],
  ["skill-cd","스킬 · 일반 스킬 쿨감 상한 70% 및 궁극기 고정 60초 재사용 타이밍 측정"],
  ["skill-dps","스킬 · 공통 시전 간격 0.2초보다 긴 모션·채널링이 있는지, 실제 사용 횟수와 60초 피해 비교"],
  ["pvp","PvP · 모드와 양측 스탯창 기록, 각인 방어력% 절반·회피/적중·관통 순서·대인 피해 배율 검증"]
];
const key="seres.combat.checklist.v1";
let store={done:{},extra:[]};
try{const read=JSON.parse(localStorage.getItem(key));if(read?.done&&Array.isArray(read.extra))store=read;}catch{}
function persist(){try{localStorage.setItem(key,JSON.stringify(store));}catch{}}
function draw(){
  const root=document.querySelector("#list");
  root.replaceChildren();
  const items=defaults.concat(store.extra);
  for(const [id,text] of items){
    const row=document.createElement("label");row.className="todo";
    const box=document.createElement("input");box.type="checkbox";box.checked=!!store.done[id];
    const label=document.createElement("span");label.textContent=text;
    row.append(box,label);root.append(row);
    box.addEventListener("change",()=>{store.done[id]=box.checked;persist();progress();});
  }
  progress();
}
function progress(){const items=defaults.concat(store.extra);document.querySelector("#progress").textContent=items.filter(x=>store.done[x[0]]).length+" / "+items.length+" 완료";}
document.querySelector("#add").addEventListener("submit",e=>{
  e.preventDefault();const input=document.querySelector("#new"),value=input.value.trim();
  if(!value)return;store.extra.push(["manual-"+Date.now(),value]);input.value="";persist();draw();input.focus();
});
draw();
