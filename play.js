'use strict';
let PDATA=null,g=null,setupSel={active:null,bench:[]};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
fetch('data/play-data.json?v=5').then(r=>r.json()).then(d=>{PDATA=d;setData(d);renderSelect();});

function renderSelect(){
 const opts=DATA.decks.map((d,i)=>`<option value="${i}">${esc(d.name)}</option>`).join('');
 $('#main').innerHTML=`
 <label>自分のデッキ</label><select id="myDeck">${opts}</select>
 <label>相手のデッキ</label><select id="oppDeck">${opts}</select>
 <button class="btn" id="start">対戦開始（先攻後攻ランダム）</button>
 <button class="btn sub" id="dlAll">保存済みの記録をダウンロード</button>`;
 $('#myDeck').value=9;$('#oppDeck').value=0;
 $('#start').onclick=()=>{
   const my=DATA.decks[+$('#myDeck').value],opp=DATA.decks[+$('#oppDeck').value];
   g=newGame(my,opp,Math.random()<0.5);
   aiSetup(g,1);setupSel={active:null,bench:[]};renderSetup();};
 $('#dlAll').onclick=()=>download('pokepoke-play-records.json',localStorage.getItem('playRecords')||'[]');
}
function monHtml(mon,owner,cls){
 if(!mon)return `<div class="mon ${cls||''}"><div class="tile">空き</div></div>`;
 const c=DATA.cards[mon.name];
 const img=c.image?`<img src="${c.image}" alt="${esc(mon.name)}">`:`<div class="tile">${esc(mon.name)}</div>`;
 return `<div class="mon ${cls||''}">${img}<div>${esc(mon.name)}</div>
 <div class="hp">HP ${hpLeft(g,owner,mon)}/${maxHp(g,owner,mon)}${mon.dmg?` <span class="dmg">-${mon.dmg}</span>`:''}</div>
 <div class="energy">${mon.energy.join('・')||''}</div>
 ${mon.cond.length?`<div class="cond">${mon.cond.join('・')}</div>`:''}
 ${mon.tool?`<div>${esc(mon.tool)}</div>`:''}</div>`;
}
function sideHtml(idx){
 const p=g.ps[idx];
 return `<div class="side ${idx===0?'me':''}">
 <div class="side-head"><span>${idx===0?'あなた':'相手'}：${esc(p.deckName)}</span>
 <span>${p.points}pt / 山札${p.deck.length} / 手札${p.hand.length}${idx===0&&g.current===0&&!(g.turn===0&&g.first===0)?' / エネルギー: '+p.zone:''}</span></div>
 <div class="row">${monHtml(p.active,idx,'active')}</div>
 <div class="row">${[0,1,2].map(i=>monHtml(p.bench[i],idx)).join('')}</div></div>`;
}
function handHtml(){
 return `<div class="hand">${g.ps[0].hand.map(c=>{const card=DATA.cards[c];
  return `<div class="mon">${card.image?`<img src="${card.image}" alt="${esc(c)}">`:`<div class="tile">${esc(c)}</div>`}<div>${esc(c)}</div></div>`;}).join('')}</div>`;
}
function boardHtml(){
 return sideHtml(1)+(g.stadium?`<div style="text-align:center;font-size:12px;color:#bbb">スタジアム: ${esc(g.stadium.name)}</div>`:'')
  +sideHtml(0)+handHtml();
}
function renderSetup(){
 const basics=[...new Set(g.ps[0].hand.filter(c=>isPoke(c)&&DATA.cards[c].stage==='たね'))];
 $('#main').innerHTML=`<div class="prompt">${g.first===0?'あなたが先攻':'相手が先攻'}。バトル場に出すポケモンを選んでください</div>
 ${handHtml()}
 <div class="actions">${basics.map(c=>`<button data-active="${esc(c)}">${esc(c)} をバトル場へ</button>`).join('')}</div>`;
 document.querySelectorAll('[data-active]').forEach(b=>b.onclick=()=>{
   setupSel.active=b.dataset.active;renderSetupBench();});
}
function renderSetupBench(){
 const rest=g.ps[0].hand.slice();rest.splice(rest.indexOf(setupSel.active),1);
 const basics=[...new Set(rest.filter(c=>isPoke(c)&&DATA.cards[c].stage==='たね'))];
 $('#main').innerHTML=`<div class="prompt">バトル場: ${esc(setupSel.active)}。ベンチに出すポケモンを選んでください（最大3匹）</div>
 <div class="actions">${basics.map(c=>`<button data-bench="${esc(c)}" ${setupSel.bench.includes(c)?'style="background:#ffd94d;color:#111"':''}>${esc(c)}</button>`).join('')}</div>
 <button class="btn" id="go">この配置で開始</button>`;
 document.querySelectorAll('[data-bench]').forEach(b=>b.onclick=()=>{
   const c=b.dataset.bench;const i=setupSel.bench.indexOf(c);
   if(i>=0)setupSel.bench.splice(i,1);else if(setupSel.bench.length<3)setupSel.bench.push(c);
   renderSetupBench();});
 $('#go').onclick=()=>{humanSetup(g,setupSel.active,setupSel.bench);g.phase='main';
   g.record.push({type:'setup',first:g.first===0?'human':'ai',active:setupSel.active,bench:setupSel.bench,
     myDeck:g.ps[0].deckName,oppDeck:g.ps[1].deckName});
   startTurn(g,g.first);advance();};
}
function recordAction(action,legal){
 g.record.push({turn:g.turn,state:stateSummary(g,0),legal:legal.map(a=>a.label),chosen:action.label});
}
function advance(){
 if(g.winner!==null)return renderResult();
 if(g.pending&&g.pending.player===0)return renderPending();
 if(g.current===1){aiPlayTurn(g,1);return advance();}
 renderMain();
}
function renderPending(){
 $('#main').innerHTML=boardHtml()+`<div class="prompt">${esc(g.pending.prompt)}</div>
 <div class="actions">${g.pending.options.map((o,i)=>`<button data-i="${i}">${esc(o.label)}</button>`).join('')}</div>`+logHtml();
 document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{
   const o=g.pending.options[+b.dataset.i];
   g.record.push({turn:g.turn,state:stateSummary(g,0),legal:g.pending.options.map(x=>x.label),chosen:o.label,pending:g.pending.kind});
   g.pending=null;o.apply();checkKO(g);
   if(g._endAfterPending!==undefined){const i=g._endAfterPending;delete g._endAfterPending;endTurn(g,i);}
   if(g._nextTurn!==undefined&&!g.pending){const n=g._nextTurn;delete g._nextTurn;g.turn++;startTurn(g,n);}
   advance();});
}
function renderMain(){
 const actions=legalActions(g,0);
 $('#main').innerHTML=boardHtml()
  +`<div class="actions">${actions.map((a,i)=>`<button data-i="${i}" class="${a.type==='attack'?'atk':a.type==='end'?'end':''}">${esc(a.label)}</button>`).join('')}</div>`
  +`<button class="btn sub" id="surrender">投了</button>`+logHtml();
 document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{
   const a=actions[+b.dataset.i];recordAction(a,actions);applyAction(g,0,a);advance();});
 $('#surrender').onclick=()=>{g.winner=1;g.record.push({type:'surrender'});renderResult();};
}
function logHtml(){return `<div class="log" id="log">${esc(g.log.slice(-40).join('\n'))}</div>`;}
function renderResult(){
 const rec={startedAt:g.startedAt,myDeck:g.ps[0].deckName,oppDeck:g.ps[1].deckName,
   winner:g.winner===0?'human':'ai',points:[g.ps[0].points,g.ps[1].points],actions:g.record,log:g.log};
 const all=JSON.parse(localStorage.getItem('playRecords')||'[]');all.push(rec);
 localStorage.setItem('playRecords',JSON.stringify(all));
 $('#main').innerHTML=boardHtml()
  +`<div class="result">${g.winner===0?'勝ち！':'負け'}</div>`
  +`<button class="btn" id="dl">この対戦の記録をダウンロード（JSON）</button>
    <button class="btn sub" id="cp">記録をコピー</button>
    <button class="btn sub" id="again">もう一戦</button>`+logHtml();
 $('#dl').onclick=()=>download('pokepoke-play-'+Date.now()+'.json',JSON.stringify(rec,null,2));
 $('#cp').onclick=()=>navigator.clipboard.writeText(JSON.stringify(rec)).then(()=>alert('コピーしました'));
 $('#again').onclick=renderSelect;
}
function download(name,text){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
 a.download=name;a.click();URL.revokeObjectURL(a.href);
}
