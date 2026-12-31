'use strict';
let PDATA=null,g=null,setupSel={activeIdx:null,benchIdx:[]};
let undoStack=[],oppEvents=[],oppEventsPending=false;
let rngState=(Math.random()*4294967296)>>>0;
function seededRng(){rngState=(rngState+0x6D2B79F5)>>>0;let t=rngState;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
setRng(seededRng);
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
fetch('data/play-data.json?v=6').then(r=>r.json()).then(d=>{PDATA=d;setData(d);renderSelect();loadOppPool();});

/* 相手デッキは使用率トップ20からランダム。
   デッキ検索サイトの集計データ（6時間ごと更新）から現在の環境の
   使用率上位を取り、対戦可能なデッキに一致する上位20種を使う。
   取得できない時は下記の固定リスト（2026-12-31時点、銀海の伝説C2）を使う。 */
const OPP_TOP20_FALLBACK=['ミライドンex＆ジバコイル','サザンドラ＆メガアブソルex','メガリザードンYex＆エンテイex',
 'メガミュウツーXex＆メガディアンシーex','スイクンex＆カメックス','エンテイex＆リザードン',
 'メガチルタリス（加藤さん）','デデンネex＆イエッサンex','メガディアンシーex＆メレシー',
 'メガチルタリスex＆ポットデス','メガルカリオex＆ルカリオ','メガチルタリスex＆エーフィ',
 'フーパex＆メガアブソルex','フーパex＆メガヤミラミex','ピジョット＆ラムパルド',
 'ピカチュウex＆パーモット','ジバコイルex＆ジバコイル','ルギアex＆ポッチャマex',
 'サザンドラ＆メガヤミラミex','メガジュカインex＆ゲッコウガ'];
let oppPoolNames=OPP_TOP20_FALLBACK.slice();
let oppPoolLabel='使用率トップ20（2026-12-31時点）';
function mapUsageDeck(x){
 const parts=(x.nameJp||'').split('+');
 const face=(x.face||[]).map(c=>c.nameJp);
 let best=null;
 for(const d of DATA.decks){
  if(parts.length===1){
   if(!(d.name.startsWith(parts[0])&&d.name.includes('単体')))continue;
  }else if(!parts.every(part=>d.cards[part]))continue;
  const score=face.filter(f=>d.cards[f]).length*2+parts.filter(part=>d.name.includes(part)).length;
  if(!best||score>best.score)best={score,name:d.name};
 }
 return best?best.name:null;
}
async function loadOppPool(){
 try{
  const base='https://pizzarnan-netizen.github.io/pokepoke-deck-search/data/';
  const idx=await (await fetch(base+'index.json')).json();
  const cur=(idx.environments||[]).find(e=>e.current&&e.available);
  if(!cur)return;
  const env=await (await fetch(base+'env-'+cur.key+'.json')).json();
  const pool=[];
  for(const x of [...(env.decks||[])].sort((a,b)=>(b.count||0)-(a.count||0))){
   const name=mapUsageDeck(x);
   if(name&&!pool.includes(name))pool.push(name);
   if(pool.length>=20)break;
  }
  if(pool.length===20){
   oppPoolNames=pool;
   oppPoolLabel='使用率トップ20（'+(env.label||cur.label)+'・データ更新に追随）';
   if(!g)renderSelect();
  }
 }catch(e){/* 固定リストのまま */}
}
let myDeckIdx=9;
function startGame(){
 const my=DATA.decks[myDeckIdx];
 const pool=oppPoolNames.map(n=>DATA.decks.find(d=>d.name===n)).filter(Boolean);
 const opp=pool[Math.floor(Math.random()*pool.length)]; // 相手は使用率トップ20からランダム
 undoStack=[];oppEvents=[];oppEventsPending=false;
 g=newGame(my,opp,Math.random()<0.5);
 aiSetup(g,1);setupSel={activeIdx:null,benchIdx:[]};renderSetup();
}
function renderSelect(){
 const opts=DATA.decks.map((d,i)=>`<option value="${i}">${esc(d.name)}</option>`).join('');
 $('#main').innerHTML=`
 <label>自分のデッキ</label><select id="myDeck">${opts}</select>
 <div style="font-size:13px;color:#bbb;margin:2px 0 8px">相手のデッキ：${esc(oppPoolLabel)}からランダム（開始時に分かるのはエネルギー種類だけ）</div>
 <button class="btn" id="start">対戦開始（相手・先攻後攻ランダム）</button>
 <button class="btn sub" id="dlAll">保存済みの記録をダウンロード</button>`;
 $('#myDeck').value=myDeckIdx;
 $('#myDeck').onchange=()=>{myDeckIdx=+$('#myDeck').value;};
 $('#start').onclick=()=>{myDeckIdx=+$('#myDeck').value;startGame();};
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
function oppEnergyLabel(){return g.ps[1].energyTypes.join('・')+'エネルギー';}
function sideHtml(idx,revealOpp){
 const p=g.ps[idx];
 const head=idx===0?`あなた：${esc(p.deckName)}`
   :revealOpp?`相手：${esc(p.deckName)}（${esc(oppEnergyLabel())}）`
   :`相手：${esc(oppEnergyLabel())}`;
 return `<div class="side ${idx===0?'me':''}">
 <div class="side-head"><span><span class="order-badge">${idx===g.first?'先攻':'後攻'}</span> ${head}</span>
 <span>${p.points}pt / 山札${p.deck.length} / 手札${p.hand.length}${idx===0&&g.current===0&&!(g.turn===0&&g.first===0)?' / エネルギー: '+p.zone+'（次: '+p.nextZone+'）':''}</span></div>
 <div class="row">${monHtml(p.active,idx,'active')}</div>
 <div class="row">${[0,1,2].map(i=>monHtml(p.bench[i],idx)).join('')}</div></div>`;
}
function handHtml(){
 return `<div class="hand">${g.ps[0].hand.map(c=>{const card=DATA.cards[c];
  return `<div class="mon">${card.image?`<img src="${card.image}" alt="${esc(c)}">`:`<div class="tile">${esc(c)}</div>`}<div>${esc(c)}</div></div>`;}).join('')}</div>`;
}
function boardHtml(revealOpp){
 return sideHtml(1,revealOpp)+(g.stadium?`<div style="text-align:center;font-size:12px;color:#bbb">スタジアム: ${esc(g.stadium.name)}</div>`:'')
  +sideHtml(0)+handHtml();
}
function firstBannerHtml(){
 if(g.turn>1)return '';
 const meFirst=g.first===0;
 return `<div class="first-banner">${meFirst?'あなたが先攻です':'あなたが後攻です'}<span>${meFirst?'先攻1ターン目はドローとエネルギー付けがありません':'相手が先に動きます。あなたの最初の番からエネルギー付けができます'}</span></div>`;
}
function filterOppLog(lines){return lines.filter(x=>!/^--- .*の番/.test(x));}
function oppEventsHtml(){
 if(!oppEvents.length)return '';
 return `<div class="opp-events"><div class="opp-events-title">相手の番に起こったこと</div><ol>${oppEvents.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></div>`;
}
function cloneGame(){return JSON.parse(JSON.stringify(g,(k,v)=>typeof v==='function'?undefined:v));}
function pushUndo(label){
 undoStack.push({g:cloneGame(),rngState,oppEvents:oppEvents.slice(),oppEventsPending,label});
 if(undoStack.length>100)undoStack.shift();
}
function undoButtonHtml(){
 return `<button id="undo" ${undoStack.length?'':'disabled'}>↩ 一手戻る${undoStack.length?'（'+esc(undoStack[undoStack.length-1].label)+'）':''}</button>`;
}
function doUndo(){
 const s=undoStack.pop();if(!s)return;
 g=s.g;rngState=s.rngState;oppEvents=s.oppEvents;oppEventsPending=s.oppEventsPending;
 g.pending=null;delete g._afterPending;delete g._endAfterPending;delete g._nextTurn;
 g.winner=null;g._saved=false;
 // 戻した手以降の記録は除き、戻した事実だけ残す（学習データの整合性）
 g.record.push({type:'undo',turn:g.turn,undone:s.label});
 g.log.push('一手戻した（'+s.label+'）');
 advance();
}
function renderSetup(){
 const basics=g.ps[0].hand.map((c,i)=>({c,i})).filter(x=>isBasicPoke(x.c));
 $('#main').innerHTML=firstBannerHtml()+`<div class="prompt">相手のエネルギーは「${esc(oppEnergyLabel())}」。バトル場に出すポケモンを選んでください</div>
 ${handHtml()}
 <div class="actions">${basics.map(x=>`<button data-active="${x.i}">${esc(x.c)} をバトル場へ</button>`).join('')}</div>`;
 document.querySelectorAll('[data-active]').forEach(b=>b.onclick=()=>{
   setupSel.activeIdx=+b.dataset.active;renderSetupBench();});
}
function renderSetupBench(){
 const activeName=g.ps[0].hand[setupSel.activeIdx];
 const basics=g.ps[0].hand.map((c,i)=>({c,i})).filter(x=>x.i!==setupSel.activeIdx&&isBasicPoke(x.c));
 $('#main').innerHTML=firstBannerHtml()+`<div class="prompt">相手のエネルギーは「${esc(oppEnergyLabel())}」。バトル場: ${esc(activeName)}。ベンチに出すポケモンを選んでください（最大3匹）</div>
 <div class="actions">${basics.map(x=>`<button data-bench="${x.i}" ${setupSel.benchIdx.includes(x.i)?'style="background:#ffd94d;color:#111"':''}>${esc(x.c)}</button>`).join('')}</div>
 <button class="btn" id="go">この配置で開始</button>`;
 document.querySelectorAll('[data-bench]').forEach(b=>b.onclick=()=>{
   const i=+b.dataset.bench;const j=setupSel.benchIdx.indexOf(i);
   if(j>=0)setupSel.benchIdx.splice(j,1);else if(setupSel.benchIdx.length<3)setupSel.benchIdx.push(i);
   renderSetupBench();});
 $('#go').onclick=()=>{const benchNames=setupSel.benchIdx.map(i=>g.ps[0].hand[i]);
   humanSetup(g,activeName,benchNames);g.phase='main';
   g.record.push({type:'setup',first:g.first===0?'human':'ai',active:activeName,bench:benchNames,
     myDeck:g.ps[0].deckName,oppDeck:g.ps[1].deckName});
   startTurn(g,g.first);advance();};
}
function recordAction(action,legal){
 g.record.push({turn:g.turn,state:stateSummary(g,0),legal:legal.map(a=>a.label),chosen:action.label});
}
function advance(){
 if(g.winner!==null)return renderResult();
 if(g.pending&&g.pending.player===0)return renderPending();
 if(g.current===1){const logStart=g.log.length;aiPlayTurn(g,1);
   oppEvents=filterOppLog(g.log.slice(logStart));oppEventsPending=!!g.pending;return advance();}
 renderMain();
}
function renderPending(){
 $('#main').innerHTML=firstBannerHtml()+boardHtml()+oppEventsHtml()+`<div class="prompt">${esc(g.pending.prompt)}</div>
 <div class="actions">${g.pending.options.map((o,i)=>`<button data-i="${i}">${esc(o.label)}</button>`).join('')}</div>
 <div class="actions">${undoButtonHtml()}</div>`+logHtml();
 const undoBtn=$('#undo');if(undoBtn)undoBtn.onclick=doUndo;
 document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{
   const o=g.pending.options[+b.dataset.i];
   const logStart=g.log.length;
   g.record.push({turn:g.turn,state:stateSummary(g,0),legal:g.pending.options.map(x=>x.label),chosen:o.label,pending:g.pending.kind});
   g.pending=null;o.apply();checkKO(g);
   runPendingContinuations(g);
   if(oppEventsPending){oppEvents=oppEvents.concat(filterOppLog(g.log.slice(logStart)));oppEventsPending=!!g.pending;}
   advance();});
}
function renderMain(){
 const actions=legalActions(g,0);
 $('#main').innerHTML=firstBannerHtml()+boardHtml()+oppEventsHtml()
  +`<div class="actions">${actions.map((a,i)=>`<button data-i="${i}" class="${a.type==='attack'?'atk':a.type==='end'?'end':''}">${esc(a.label)}</button>`).join('')}</div>`
  +`<div class="actions">${undoButtonHtml()}<button id="surrender">投了</button></div>`+aiThoughtHtml()+logHtml();
 document.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{
   const a=actions[+b.dataset.i];pushUndo(a.label);recordAction(a,actions);applyAction(g,0,a);advance();});
 $('#undo').onclick=doUndo;
 $('#surrender').onclick=()=>{g.winner=1;g.record.push({type:'surrender'});renderResult();};
}

function aiThoughtHtml(){
 if(!g.aiThoughts||!g.aiThoughts.length)return '';
 const rows=g.aiThoughts.map(t=>{
  const cands=t.candidates.slice(0,5).map(c=>
   `<div class="cand${c.chosen?' chosen':''}">${c.chosen?'▶':'・'} ${esc(c.publicLabel)} <span class="score">評価${c.score}</span>${c.reason?`<span class="why">${esc(c.reason)}</span>`:''}</div>`).join('');
  return `<div class="thought">${cands}</div>`;}).join('');
 return `<details class="ai-think" open><summary>AIの考え（候補手と評価）</summary>
 <div class="ai-note">▶が選んだ手。評価は種類内の比較が中心で、選択は「特性→進化→ベンチ→トレーナーズ→エネルギー→にげる→ワザ」の優先順。選ばれなかった手札のカード名は伏せています。</div>
 ${rows}</details>`;
}
function logHtml(){return `<div class="log" id="log">${esc(g.log.slice(-40).join('\n'))}</div>`;}
function renderResult(){
 const rec={version:16,startedAt:g.startedAt,myDeck:g.ps[0].deckName,oppDeck:g.ps[1].deckName,
   winner:g.winner==='draw'?'draw':g.winner===0?'human':'ai',points:[g.ps[0].points,g.ps[1].points],actions:g.record,log:g.log};
 if(!g._saved){g._saved=true;
  const all=JSON.parse(localStorage.getItem('playRecords')||'[]');all.push(rec);
  localStorage.setItem('playRecords',JSON.stringify(all));}
 const recText=JSON.stringify(rec);
 const subject='ポケポケ擬似対戦の記録 '+rec.myDeck+' vs '+rec.oppDeck;
 $('#main').innerHTML=boardHtml(true)+oppEventsHtml()
  +`<div class="result">${g.winner==='draw'?'引き分け':g.winner===0?'勝ち！':'負け'}</div>
    <div class="prompt">相手のデッキは「${esc(g.ps[1].deckName)}」でした。対戦終了。学習に使うので、記録をMuseに送ってください（ワンタップ）</div>`
  +`<button class="btn" id="share">Museに送る（共有）</button>
    <button class="btn sub" id="mail">メールで送る（宛先入り・記録をコピーして貼り付け）</button>
    <button class="btn sub" id="cp">記録をコピー</button>
    <button class="btn sub" id="dl">この対戦の記録をダウンロード（JSON）</button>
    <button class="btn" id="again">もう一戦（相手ランダム）</button>
    <button class="btn sub" id="back">デッキ選択に戻る</button>`
  +aiThoughtHtml()+logHtml();
 $('#share').onclick=async()=>{
   const file=new File([recText],'pokepoke-play-'+Date.now()+'.json',{type:'application/json'});
   try{
     if(navigator.canShare&&navigator.canShare({files:[file]})){
       await navigator.share({title:subject,files:[file]});return;}
     if(navigator.share){await navigator.share({title:subject,text:recText});return;}
     throw new Error('share unavailable');
   }catch(e){
     if(e&&e.name==='AbortError')return;
     try{await navigator.clipboard.writeText(recText);alert('共有が使えない端末でした。記録をコピーしたので、Museのチャットに貼り付けてください');}
     catch(_){alert('共有もコピーも使えませんでした。ダウンロードして送ってください');}
   }};
 $('#mail').onclick=async()=>{
   try{await navigator.clipboard.writeText(recText);}catch(_){}
   location.href='mailto:katotakahiro@muse.ai?subject='+encodeURIComponent(subject)
     +'&body='+encodeURIComponent('擬似対戦の記録です。コピー済みの記録をこの下に貼り付けて送信してください。\n\n');};
 $('#dl').onclick=()=>download('pokepoke-play-'+Date.now()+'.json',JSON.stringify(rec,null,2));
 $('#cp').onclick=()=>navigator.clipboard.writeText(recText).then(()=>alert('コピーしました。Museのチャットに貼り付けてください'));
 $('#again').onclick=startGame;
 $('#back').onclick=renderSelect;
}
function download(name,text){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));
 a.download=name;a.click();URL.revokeObjectURL(a.href);
}
