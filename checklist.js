"use strict";
const defaults=[
  ["pve-cross","PvE · 실측 기회가 생기면 고정 방관이 몬스터 방어를 넘는 조건에서 남은 %방어가 공식대로 줄어드는지 확인"],
  ["pvp-official-review","PvP · 공식 예시와 게임의 현재 규칙을 대조하고 세팅 비교에 적용할 방어력 입력 기준 확인"]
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
