
/* ポケポケ擬似対戦エンジン（環境デッキ50種のカード範囲） */
'use strict';
const WEAK = {'草':'炎','炎':'水','水':'雷','雷':'闘','超':'悪','闘':'超','悪':'草','鋼':'炎','ドラゴン':null,'無色':'闘'};
function weaknessOf(mon){const c=card(mon.name);return ('weakness' in c)?c.weakness:WEAK[c.type];}
let DATA=null, rng=Math.random;
function setData(d){DATA=d;}
function setRng(f){rng=f;}
function card(name){return DATA.cards[name];}
function isPoke(name){return card(name)&&card(name).kind==='pokemon';}
function baseName(name){return name.replace(/（.*）$/,'');}
function isEx(name){return /ex$/.test(baseName(name));}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function coin(){return rng()<0.5;}
function pick(a){return a[Math.floor(rng()*a.length)];}

function newMon(name,turn){return {name,dmg:0,energy:[],tool:null,cond:[],played:turn,evolvedTurn:-99,stack:[],cantRetreat:false,debuff:0,dmgRed:0,counter:0,coinFail:false,movedTurn:-99,abilityUsed:-99};}
function newPlayer(deckDef){const deck=[];for(const [c,n] of Object.entries(deckDef.cards))for(let i=0;i<n;i++)deck.push(c);
 return {deckName:deckDef.name,energyTypes:deckDef.energy,deck,hand:[],active:null,bench:[],discard:[],discardEnergy:[],points:0,turns:0,itemLock:false,usedSupporter:false,usedStadium:false,attached:false,retreated:false,zone:null,nextZone:null,flags:{}};}
function mons(p){return (p.active?[p.active]:[]).concat(p.bench);}
function maxHp(g,owner,mon){let hp=card(mon.name).hp;if(mon.tool==='大きなマント')hp+=20;if(mon.tool==='リーフマント'&&card(mon.name).type==='草')hp+=30;
 if(g.stadium&&g.stadium.name==='はじまりの平原'&&card(mon.name).stage==='たね')hp+=20;return hp;}
function hpLeft(g,owner,mon){return maxHp(g,owner,mon)-mon.dmg;}
function draw(g,p,n){let d=0;for(let i=0;i<n;i++){if(!p.deck.length||p.hand.length>=10)break;p.hand.push(p.deck.pop());d++;}return d;}
function log(g,s){g.log.push(s);}

function newGame(deckA,deckB,humanFirst){
 const g={ps:[newPlayer(deckA),newPlayer(deckB)],turn:0,current:humanFirst?0:1,first:humanFirst?0:1,winner:null,stadium:null,log:[],record:[],pending:null,phase:'setup',revenge:[false,false],startedAt:new Date().toISOString()};
 for(const p of g.ps){shuffle(p.deck);p.hand=p.deck.splice(0,5);
  if(!p.hand.some(c=>isPoke(c)&&card(c).stage==='たね')){
   const bi=p.deck.findIndex(c=>isPoke(c)&&card(c).stage==='たね');
   if(bi>=0){const hi=Math.floor(rng()*p.hand.length);[p.hand[hi],p.deck[bi]]=[p.deck[bi],p.hand[hi]];shuffle(p.deck);}}
  p.zone=pick(p.energyTypes);p.nextZone=pick(p.energyTypes);}
 return g;
}
function aiSetup(g,idx){const p=g.ps[idx];const basics=p.hand.filter(c=>isPoke(c)&&card(c).stage==='たね');
 basics.sort((a,b)=>card(b).hp-card(a).hp);
 p.active=newMon(basics[0],-1);p.hand.splice(p.hand.indexOf(basics[0]),1);
 for(const c of basics.slice(1)){if(p.bench.length>=3)break;if(c==='ミライドンex'||c==='コライドンex')continue;
  p.bench.push(newMon(c,-1));p.hand.splice(p.hand.indexOf(c),1);}}
function humanSetup(g,activeName,benchNames){const p=g.ps[0];
 p.active=newMon(activeName,-1);p.hand.splice(p.hand.indexOf(activeName),1);
 for(const c of benchNames.slice(0,3)){const i=p.hand.indexOf(c);if(i<0)continue;p.bench.push(newMon(c,-1));p.hand.splice(i,1);}}

function canPay(mon,cost){const have={};for(const e of mon.energy)have[e]=(have[e]||0)+1;let wild=0;
 for(const [t,n] of Object.entries(cost)){if(t==='無色'){wild+=n;continue;}
  const use=Math.min(have[t]||0,n);have[t]-=use;if(use<n)return false;}
 const rest=Object.values(have).reduce((a,b)=>a+b,0);return rest>=wild;}
function retreatCost(g,idx,mon){let c=card(mon.name).retreat;
 if(mon.tool==='小さなふうせん'&&card(mon.name).stage==='たね')c-=1;
 if(mon.tool==='ウォーターボート'&&card(mon.name).type==='水')c-=1;
 if(g.stadium&&g.stadium.name==='ふしぎな広場'&&card(mon.name).type==='超')c-=2;
 if(g.ps[idx].bench.some(m=>m.name==='オトシドリ')&&card(mon.name).type==='悪')c-=1;
 if(g.ps[idx].flags.speeder)c-=1;
 return Math.max(0,c);}
function discardEnergy(g,idx,mon,n,type){let removed=0;
 for(let i=mon.energy.length-1;i>=0&&removed<n;i--){if(!type||mon.energy[i]===type){g.ps[idx].discardEnergy.push(mon.energy.splice(i,1)[0]);removed++;}}
 return removed;}

function checkKO(g){
 for(let owner=0;owner<2;owner++){const p=g.ps[owner];
  for(const mon of mons(p).slice()){
   if(hpLeft(g,owner,mon)<=0){
    const wasActive=p.active===mon;
    if(wasActive)p.active=null;else p.bench=p.bench.filter(m=>m!==mon);
    p.discard.push(mon.name,...mon.stack);if(mon.tool)p.discard.push(mon.tool);
    p.discardEnergy.push(...mon.energy);
    const pts=card(mon.name).points||1;g.ps[1-owner].points+=pts;
    log(g,mon.name+' きぜつ（'+(1-owner===0?'あなた':'相手')+' +'+pts+'pt）');
    if(mon.tool==='しあわせタマゴ'&&g.lastAttacker===1-owner){const need=5-p.hand.length;if(need>0)draw(g,p,need);}
    if(mon.name==='ナマコブシ'&&wasActive&&g.lastAttackerMon&&g.ps[1-owner].active===g.lastAttackerMon){
      dealDamage(g,1-owner,g.lastAttackerMon,50,{ability:true});}
    if(card(mon.name).type==='悪')g.revenge[owner]=true;
   }}}
 resolveWinner(g);
 for(let owner=0;owner<2;owner++){const p=g.ps[owner];
  if(!p.active&&p.bench.length&&!g.winner&&!(g.pending&&g.pending.kind==='promote'&&g.pending.player===owner)){
   if(owner===0){g.pending={kind:'promote',player:0,prompt:'バトル場に出すポケモンを選んでください',
     options:p.bench.map((m,i)=>({label:m.name+'（HP残り'+hpLeft(g,0,m)+'）',apply:()=>{p.active=p.bench.splice(i,1)[0];p.active.cond=[];log(g,m.name+' をバトル場に出した');}}))};}
   else{let best=0;for(let i=1;i<p.bench.length;i++)if(hpLeft(g,1,p.bench[i])+p.bench[i].energy.length*20>hpLeft(g,1,p.bench[best])+p.bench[best].energy.length*20)best=i;
    p.active=p.bench.splice(best,1)[0];p.active.cond=[];log(g,'相手は '+p.active.name+' をバトル場に出した');}}}
}
function resolveWinner(g){if(g.winner!==null)return;
 for(let i=0;i<2;i++){if(g.ps[i].points>=3){g.winner=i;log(g,(i===0?'あなたの勝ち':'相手の勝ち'));return;}}
 for(let i=0;i<2;i++){if(!g.ps[i].active&&!g.ps[i].bench.length&&g.phase!=='setup'){g.winner=1-i;log(g,(g.winner===0?'あなたの勝ち':'相手の勝ち'));return;}}}

function dealDamage(g,owner,mon,amount,opts){
 opts=opts||{};if(amount<=0||!mon)return 0;
 if(opts.attack&&mon.name==='オドリドリ'&&opts.attacker&&isEx(opts.attacker.name)){log(g,'オドリドリはexのワザダメージを受けない');return 0;}
 if((opts.attack||opts.ability)&&g.stadium&&g.stadium.name==='しずんだ神殿'&&g.ps[owner].bench.includes(mon)&&opts.from!==owner){return 0;}
 if((opts.attack||opts.ability)&&mon.tool==='まもりのポンチョ'&&g.ps[owner].bench.includes(mon)){return 0;}
 let amt=amount;
 if(opts.attack){if(mon.tool==='しんかのきせき'&&card(mon.name).stage==='たね')amt-=20;
  if(mon.name==='ツボツボex')amt-=20;
  if(mon.dmgRed)amt-=mon.dmgRed;
  if(g.ps[owner].flags.youngster&&card(mon.name).stage==='たね')amt-=20;
  if(mon.name==='ニャース'&&coin()){log(g,'ニャースはダメージを受けなかった');return 0;}}
 amt=Math.max(0,amt);mon.dmg+=amt;
 if(opts.attack&&amt>0){
  if(mon.tool==='ゴツゴツメット'&&g.ps[owner].active===mon&&opts.attacker&&g.ps[1-owner].active===opts.attacker)
    dealDamage(g,1-owner,opts.attacker,20,{ability:true});
  if(mon.tool==='ジャイアントボム'&&amt>=120&&g.ps[owner].active===mon&&opts.attacker&&g.ps[1-owner].active===opts.attacker)
    dealDamage(g,1-owner,opts.attacker,80,{ability:true});
  if(mon.counter&&g.ps[owner].active===mon&&opts.attacker&&g.ps[1-owner].active===opts.attacker)
    dealDamage(g,1-owner,opts.attacker,mon.counter,{ability:true});
 }
 checkKO(g);return amt;
}
function addCond(g,owner,mon,cond){if(mon.name==='ザングース')return;
 if(g.ps[owner].active&&mons(g.ps[owner]).some(m=>m.name==='オーガポンみどりのめんex')&&mon.energy.length)return;
 if(mon.tool==='クリアヴェール')return;
 if(!mon.cond.includes(cond))mon.cond.push(cond);}

function attackDamageCalc(g,idx,mon,atk){
 const opp=g.ps[1-idx];let dmg=atk.base;const eff=atk.effect||'';
 const m=eff.match(/コインを(\d)回投げ、オモテの数×(\d+)ダメージ/);
 if(m){dmg=0;for(let i=0;i<+m[1];i++)if(coin())dmg+=+m[2];}
 let mm;
 if((mm=eff.match(/コインを1回投げオモテなら、(\d+)ダメージ追加/))&&coin())dmg+=+mm[1];
 if((mm=eff.match(/ダメージがのっているなら、(\d+)ダメージ追加/))&&mon.dmg>0)dmg+=+mm[1];
 if((mm=eff.match(/自分のベンチポケモンの数×(\d+)ダメージ追加/)))dmg+=g.ps[idx].bench.length*+mm[1];
 if((mm=eff.match(/自分のベンチの悪ポケモンの数×(\d+)ダメージ/)))dmg=g.ps[idx].bench.filter(x=>card(x.name).type==='悪').length*+mm[1];
 if((mm=eff.match(/おたがいのベンチポケモンの数×(\d+)ダメージ/)))dmg=(g.ps[0].bench.length+g.ps[1].bench.length)*+mm[1];
 if((mm=eff.match(/自分がとったポイントの数×(\d+)ダメージ追加/)))dmg+=g.ps[idx].points*+mm[1];
 if((mm=eff.match(/相手のバトルポケモンのエネルギーの数×(\d+)ダメージ追加/))&&opp.active)dmg+=opp.active.energy.length*+mm[1];
 if((mm=eff.match(/相手のポケモン全員についているエネルギーの数×(\d+)ダメージ追加/)))dmg+=mons(opp).reduce((a,x)=>a+x.energy.length,0)*+mm[1];
 if((mm=eff.match(/自分のポケモン全員についている超エネルギーの数×(\d+)ダメージ追加/)))dmg+=mons(g.ps[idx]).reduce((a,x)=>a+x.energy.filter(e=>e==='超').length,0)*+mm[1];
 if((mm=eff.match(/自分のポケモン全員の「ポケモンのどうぐ」の数×(\d+)ダメージ/)))dmg=mons(g.ps[idx]).filter(x=>x.tool).length*+mm[1];
 if((mm=eff.match(/このポケモンの雷エネルギーの数×(\d+)ダメージ追加/)))dmg+=mon.energy.filter(e=>e==='雷').length*+mm[1];
 if((mm=eff.match(/スタジアムが出ているなら、(\d+)ダメージ追加/))&&g.stadium)dmg+=+mm[1];
 if((mm=eff.match(/相手のバトルポケモンが「ポケモンex」なら、(\d+)ダメージ追加/))&&opp.active&&isEx(opp.active.name))dmg+=+mm[1];
 if((mm=eff.match(/相手のバトルポケモンがたねポケモンなら、(\d+)ダメージ追加/))&&opp.active&&card(opp.active.name).stage==='たね')dmg+=+mm[1];
 if((mm=eff.match(/相手のバトルポケモンが特性を持っているなら、(\d+)ダメージ追加/))&&opp.active&&card(opp.active.name).ability)dmg+=+mm[1];
 if((mm=eff.match(/追加で(.+?)エネルギーが(\d+)個ついているなら、(\d+)ダメージ追加/))){
   const costN=Object.values(atk.cost).reduce((a,b)=>a+b,0);
   if(mon.energy.filter(e=>e===mm[1]).length>=((atk.cost[mm[1]]||0)+ +mm[2]))dmg+=+mm[3];}
 if((mm=eff.match(/おたがいのバトルポケモンのエネルギーが5個以上なら、(\d+)ダメージ追加/))&&opp.active&&mon.energy.length+opp.active.energy.length>=5)dmg+=+mm[1];
 if(eff.includes('前の相手の番に、自分の悪ポケモンがワザのダメージできぜつしていたなら、80ダメージ追加')&&g.revenge[idx])dmg+=80;
 if(eff.includes('その中のトレーナーズの枚数×40ダメージ'))dmg=opp.hand.filter(c=>!isPoke(c)).length*40;
 if(eff.includes('トラッシュしたエネルギーの数×50ダメージ'))dmg=mon.energy.filter(e=>e==='炎'||e==='雷').length*50;
 if(eff.includes('相手のポケモンをランダムに6回選び'))dmg=0;
 if(eff.includes('相手のベンチポケモン1匹に')&&!eff.includes('にも'))dmg=0;
 if(eff.includes('相手のポケモン1匹に130ダメージ'))dmg=0;
 // 固定ボーナス
 if(mon.debuff)dmg-=mon.debuff;
 const f=g.ps[idx].flags;
 if(f.sakaki)dmg+=10;
 if(f.korni&&card(mon.name).type==='闘'&&opp.active&&isEx(opp.active.name))dmg+=30;
 if(f.kanna&&['ジュゴン','パルシェン','ラプラス'].includes(baseName(mon.name)))dmg+=30;
 if(f.backpack&&['レアコイル','エレザード'].includes(baseName(mon.name)))dmg+=20;
 if(mon.tool==='でんきだま'&&baseName(mon.name)==='ピカチュウex')dmg+=30;
 if(mons(g.ps[idx]).some(x=>x.name==='トゲキッス')&&card(mon.name).stage==='たね')dmg+=30;
 if(mons(g.ps[idx]).some(x=>x.name==='ルカリオ')&&card(mon.name).type==='闘')dmg+=20;
 if(g.stadium&&g.stadium.name==='トレーニングエリア'&&card(mon.name).stage==='1進化')dmg+=10;
 if(g.stadium&&g.stadium.name==='いにしえの闘技場'&&card(mon.name).type==='闘'&&opp.active&&isEx(opp.active.name))dmg+=20;
 if(opp.active&&dmg>0&&weaknessOf(opp.active)===card(mon.name).type)dmg+=20;
 return Math.max(0,dmg);
}

function snipeTargets(g,idx,amount,benchOnly){
 const opp=g.ps[1-idx];const list=benchOnly?opp.bench:mons(opp);
 return list.map(m=>({mon:m,label:m.name+' に'+amount+'ダメージ'}));}
function doAttack(g,idx,mon,atk,targetMon){
 const p=g.ps[idx],opp=g.ps[1-idx];const eff=atk.effect||'';
 log(g,(idx===0?'あなた':'相手')+'の '+mon.name+' の '+atk.name);
 g.lastAttacker=idx;g.lastAttackerMon=mon;
 if(mon.cond.includes('ねむり')||mon.cond.includes('マヒ')){log(g,'ワザを使えなかった');return;}
 if(mon.cond.includes('こんらん')&&!coin()){log(g,'こんらんして自分に30ダメージ');dealDamage(g,idx,mon,30,{});endTurn(g,idx);return;}
 if(mon.coinFail&&!coin()){log(g,'ワザは失敗した');endTurn(g,idx);return;}
 if(eff.includes('この番にこのポケモンがベンチからバトル場に出ていないなら、このワザは失敗')&&mon.movedTurn!==g.turn){
   log(g,'ワザは失敗した');endTurn(g,idx);return;}
 const dmg=attackDamageCalc(g,idx,mon,atk);
 let mm;
 // 対象指定系
 if(eff.includes('相手のポケモン1匹に130ダメージ')){
   discardEnergy(g,idx,mon,99,'水');
   const t=targetMon||opp.active;if(t)dealDamage(g,1-idx,t,130,{attack:true,attacker:mon,from:idx});
 } else if((mm=eff.match(/相手のベンチポケモン1匹に(\d+)ダメージ/))&&!eff.includes('にも')){
   const t=targetMon||opp.bench[0];if(t)dealDamage(g,1-idx,t,+mm[1],{attack:true,attacker:mon,from:idx});
 } else if(eff.includes('相手のポケモンをランダムに6回選び')){
   for(let i=0;i<6;i++){const list=mons(opp);if(!list.length)break;dealDamage(g,1-idx,pick(list),20,{attack:true,attacker:mon,from:idx});}
 } else if(opp.active){
   const before=opp.active;
   dealDamage(g,1-idx,opp.active,dmg,{attack:true,attacker:mon,from:idx});
   if(eff.includes('このワザのダメージで相手のポケモンがきぜつしたなら、このポケモンにも50ダメージ')&&opp.active!==before)
     dealDamage(g,idx,mon,50,{});
 }
 // 追加効果
 if((mm=eff.match(/相手のベンチポケモン1匹にも(\d+)ダメージ/))){
   const t=targetMon&&opp.bench.includes(targetMon)?targetMon:opp.bench.slice().sort((a,b)=>hpLeft(g,1-idx,a)-hpLeft(g,1-idx,b))[0];
   if(t)dealDamage(g,1-idx,t,+mm[1],{attack:true,attacker:mon,from:idx});}
 if((mm=eff.match(/相手のベンチポケモン全員にも(\d+)ダメージ/)))
   for(const t of opp.bench.slice())dealDamage(g,1-idx,t,+mm[1],{attack:true,attacker:mon,from:idx});
 if((mm=eff.match(/自分のベンチポケモン全員にも(\d+)ダメージ/)))
   for(const t of p.bench.slice())dealDamage(g,idx,t,+mm[1],{});
 if((mm=eff.match(/このポケモンにも(\d+)ダメージ。/)))dealDamage(g,idx,mon,+mm[1],{});
 if((mm=eff.match(/このポケモンのHPを(\d+)回復/)))mon.dmg=Math.max(0,mon.dmg-+mm[1]);
 if(eff.includes('エネルギーをすべてトラッシュ')&&!eff.includes('水エネルギー')&&!eff.includes('炎エネルギー'))
   discardEnergy(g,idx,mon,99);
 if(eff.includes('炎エネルギーと雷エネルギーをすべてトラッシュ')){discardEnergy(g,idx,mon,99,'炎');discardEnergy(g,idx,mon,99,'雷');}
 if((mm=eff.match(/このポケモンから(.+?)エネルギーを(\d+)個トラッシュ/)))discardEnergy(g,idx,mon,+mm[2],mm[1]===''?null:mm[1]);
 if(eff.includes('エネルギーをランダムに1個トラッシュ'))discardEnergy(g,idx,mon,1);
 if(eff.includes('水エネルギーを1個トラッシュし、相手のベンチポケモン1匹にも30ダメージ')){
   discardEnergy(g,idx,mon,1,'水');const t=opp.bench[0];if(t)dealDamage(g,1-idx,t,30,{attack:true,attacker:mon,from:idx});}
 if(eff.includes('草エネルギーを1個トラッシュ'))discardEnergy(g,idx,mon,1,'草');
 if(eff.includes('次の相手の番、相手は手札からグッズを出して使えない'))opp.itemLock=true;
 if(eff.includes('次の相手の番、このワザを受けたポケモンはにげられない')&&opp.active)opp.active.cantRetreat=true;
 if((mm=eff.match(/次の相手の番、このワザを受けたポケモンが使うワザのダメージを-(\d+)する/))&&opp.active)opp.active.debuff=+mm[1];
 if(eff.includes('次の相手の番、このワザを受けたポケモンがワザを使うとき')&&opp.active)opp.active.coinFail=true;
 if(eff.includes('次の相手の番、このポケモンがワザのダメージを受けたとき、ワザを使ったポケモンに40ダメージ'))mon.counter=40;
 if(eff.includes('エネルギーを2個トラッシュ。次の相手の番、このポケモンが受けるワザのダメージを-30する')){discardEnergy(g,idx,mon,2);mon.dmgRed=30;}
 // 状態異常
 if(opp.active){
  if(eff.includes('どくとねむり')){addCond(g,1-idx,opp.active,'どく');addCond(g,1-idx,opp.active,'ねむり');}
  else if(eff.includes('をどくにする'))addCond(g,1-idx,opp.active,'どく');
  if(eff.includes('をねむりにする')&&!eff.includes('どくとねむり'))addCond(g,1-idx,opp.active,'ねむり');
  if(eff.includes('やけどとこんらん')){addCond(g,1-idx,opp.active,'やけど');addCond(g,1-idx,opp.active,'こんらん');}
  if(eff.includes('スタジアムが出ているなら、相手のバトルポケモンをやけどにする')&&g.stadium)addCond(g,1-idx,opp.active,'やけど');
  if(eff.includes('コインを1回投げオモテなら、相手のバトルポケモンをマヒにする')&&coin())addCond(g,1-idx,opp.active,'マヒ');
 }
 // エネルギー加速・ドロー等
 if((mm=eff.match(/エネルギーゾーンから(.+?)エネルギーを1個出し、ベンチの(.+?)ポケモンにつける/))){
   const targets=p.bench.filter(x=>mm[2]==='たね'?card(x.name).stage==='たね':mm[2]===''||card(x.name).type===mm[2]);
   const t=targetMon&&targets.includes(targetMon)?targetMon:targets[0];if(t)t.energy.push(mm[1]);}
 if(eff.includes('自分のベンチポケモンを2匹選ぶ')){for(const t of p.bench.slice(0,2))t.energy.push('超');}
 if(eff.includes('おたがいは、それぞれ山札を1枚引く')){draw(g,p,1);draw(g,opp,1);}
 if(eff.includes('自分の山札を1枚引く'))draw(g,p,1);
 if(eff.includes('自分の山札を上から1枚トラッシュ')&&p.deck.length)p.discard.push(p.deck.pop());
 if(eff.includes('自分の山札から無色ポケモンをランダムに1枚')){
   const cands=p.deck.filter(c=>isPoke(c)&&card(c).type==='無色');
   if(cands.length){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);if(p.hand.length<10)p.hand.push(c);shuffle(p.deck);}}
 if(eff.includes('自分の山札からこのポケモンから進化するカードをランダムに1枚')){
   const cands=p.deck.filter(c=>isPoke(c)&&card(c).evolvesFrom===baseName(mon.name));
   if(cands.length&&p.active===mon){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);evolveMon(g,idx,mon,c);shuffle(p.deck);}}
 if(eff.includes('相手のベンチポケモンを1匹選び、バトルポケモンと入れ替える。入れ替えた場合')){
   const t=targetMon&&opp.bench.includes(targetMon)?targetMon:opp.bench[0];
   if(t){const i=opp.bench.indexOf(t);opp.bench[i]=opp.active;opp.active=t;t.movedTurn=g.turn;dealDamage(g,1-idx,t,40,{attack:true,attacker:mon,from:idx});}}
 if(eff.includes('のぞむなら、自分のベンチの草タイプのたねポケモンを1匹選び、トラッシュ')){
   const t=p.bench.find(x=>card(x.name).type==='草'&&card(x.name).stage==='たね');
   if(t&&opp.active&&dmg+70>=hpLeft(g,1-idx,opp.active)&&dmg<hpLeft(g,1-idx,opp.active)){
     p.bench=p.bench.filter(x=>x!==t);p.discard.push(t.name,...t.stack);p.discardEnergy.push(...t.energy);
     if(opp.active)dealDamage(g,1-idx,opp.active,70,{attack:true,attacker:mon,from:idx});}}
 if(eff.includes('相手の手札のオモテをすべて見て、その中からサポートを1枚選び、トラッシュ')){
   const sups=opp.hand.filter(c=>card(c).kind==='サポート');
   if(sups.length){const c=idx===0&&targetMon?targetMon:sups[0];
     if(typeof c==='string'){opp.hand.splice(opp.hand.indexOf(c),1);opp.discard.push(c);log(g,'相手の '+c+' をトラッシュした');}}}
 if(eff.includes('このワザを2回連続で使う')&&!g._doublePunch){
   g._doublePunch=true;
   if(opp.active)dealDamage(g,1-idx,opp.active,40,{attack:true,attacker:mon,from:idx});
   g._doublePunch=false;}
 checkKO(g);
 if(!g.winner&&!g.pending)endTurn(g,idx);
 else if(g.pending)g._endAfterPending=idx;
}
function evolveMon(g,idx,mon,newName){
 const old=mon.name;mon.stack.push(old);mon.name=newName;mon.evolvedTurn=g.turn;mon.cond=[];
 log(g,old+' → '+newName+' に進化');
 if(newName==='ゲコガシラ'){const p=g.ps[idx];
  if(p.bench.length<3&&p.deck.includes('ゲコガシラ')){p.deck.splice(p.deck.indexOf('ゲコガシラ'),1);
   p.bench.push(newMon('ゲコガシラ',g.turn));shuffle(p.deck);log(g,'ゲコガシラをベンチに出した');}}
 if(newName==='リザード'){const p=g.ps[idx];if(p.active&&card(p.active.name).type==='炎')p.active.energy.push('炎');}
 checkKO(g);
}
function canEvolve(g,idx,mon){
 const p=g.ps[idx];
 if(p.turns<=1&&g.turn<2)return false;
 if(mon.played===g.turn)return false;
 if(mon.evolvedTurn===g.turn)return false;
 if(mon.name==='イーブイ'&&p.active===mon)return true;
 return true;
}

function searchRandom(g,p,filter,n){
 let got=0;for(let i=0;i<n;i++){const cands=p.deck.filter(filter);if(!cands.length)break;
  const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);
  if(p.hand.length<10){p.hand.push(c);got++;}else p.discard.push(c);}
 shuffle(p.deck);return got;}
function switchActive(g,idx,benchMon){
 const p=g.ps[idx];const i=p.bench.indexOf(benchMon);if(i<0)return;
 const old=p.active;p.active=benchMon;p.bench[i]=old;
 if(old)old.cond=[];benchMon.cond=[];benchMon.movedTurn=g.turn;
 log(g,benchMon.name+' をバトル場に出した');}
function useTrainer(g,idx,name,target){
 const p=g.ps[idx],opp=g.ps[1-idx];
 log(g,(idx===0?'あなた':'相手')+'は '+name+' を使った');
 switch(name){
  case '博士の研究': draw(g,p,2);break;
  case 'モンスターボール': searchRandom(g,p,c=>isPoke(c)&&card(c).stage==='たね',1);break;
  case 'カナリィ': searchRandom(g,p,c=>isPoke(c)&&card(c).stage==='たね'&&card(c).type==='雷',2);break;
  case 'シトロン': searchRandom(g,p,c=>['レアコイル','エレザード','シトロンのリュック'].includes(c),2);break;
  case 'ハルカ': {const got=searchRandom(g,p,c=>isPoke(c),2);
    for(let i=0;i<got;i++){const pokes=p.hand.filter(c=>isPoke(c));if(!pokes.length)break;
     const c=pokes[pokes.length-1];p.hand.splice(p.hand.indexOf(c),1);p.deck.push(c);}shuffle(p.deck);break;}
  case 'ルチア': searchRandom(g,p,c=>isPoke(c)&&card(c).stage==='たね'&&card(c).hp<=50,2);break;
  case 'モノマネむすめ': {const n=opp.hand.length;p.deck.push(...p.hand);p.hand=[];shuffle(p.deck);draw(g,p,n);break;}
  case 'マーズ': {const n=Math.max(0,3-opp.points);opp.deck.push(...opp.hand);opp.hand=[];shuffle(opp.deck);draw(g,opp,n);break;}
  case 'レッドカード': opp.deck.push(...opp.hand);opp.hand=[];shuffle(opp.deck);draw(g,opp,3);break;
  case 'セレナの選択': {const top=p.deck.slice(-3);if(!top.length)break;
    if(idx===0){g.pending={kind:'choice',player:0,prompt:'手札に加えるカードを選んでください',
      options:top.map(c=>({label:c,apply:()=>{p.deck.splice(p.deck.indexOf(c),1);if(p.hand.length<10)p.hand.push(c);shuffle(p.deck);}}))};}
    else{const c=top.find(x=>isPoke(x))||top[0];if(c){p.deck.splice(p.deck.indexOf(c),1);if(p.hand.length<10)p.hand.push(c);shuffle(p.deck);}}
    break;}
  case 'アカギ': case 'グリーンの挑発': {const t=target||opp.bench[0];if(t)switchActive(g,1-idx,t);break;}
  case 'ナツメ': case 'むしよけスプレー': {
    if(opp.bench.length){if(1-idx===0){g.pending={kind:'promote2',player:0,prompt:'バトル場に出すポケモンを選んでください',
      options:opp.bench.map(m=>({label:m.name,apply:()=>switchActive(g,0,m)}))};}
     else switchActive(g,1,opp.bench.slice().sort((a,b)=>hpLeft(g,1,b)-hpLeft(g,1,a))[0]);}break;}
  case 'サカキ': p.flags.sakaki=true;break;
  case 'コルニ': p.flags.korni=true;break;
  case 'カンナ': p.flags.kanna=true;break;
  case 'シトロンのリュック': p.flags.backpack=true;break;
  case '若手調査員': p.flags.youngster=true;break;
  case 'スピーダー': p.flags.speeder=true;break;
  case 'エリカ': if(target)target.dmg=Math.max(0,target.dmg-50);break;
  case 'リーリエ': if(target)target.dmg=Math.max(0,target.dmg-60);break;
  case 'ポケモンセンターのお姉さん': if(target){target.dmg=Math.max(0,target.dmg-30);target.cond=[];}break;
  case '当たりつきアイス': if(p.active)p.active.dmg=Math.max(0,p.active.dmg-20);
    if(coin()&&p.hand.length<10){p.hand.push('当たりつきアイス');g._keepCard=true;}break;
  case 'イリマ': {const t=target;if(t){const wasActive=p.active===t;
    if(wasActive)p.active=null;else p.bench=p.bench.filter(m=>m!==t);
    if(p.hand.length<10)p.hand.push(t.name);p.discard.push(...t.stack);if(t.tool)p.discard.push(t.tool);
    p.discardEnergy.push(...t.energy);checkKO(g);}break;}
  case 'フトゥー博士': {const t=target;if(t){const wasActive=p.active===t;
    if(wasActive)p.active=null;else p.bench=p.bench.filter(m=>m!==t);
    p.deck.push(t.name,...t.stack);if(t.tool)p.discard.push(t.tool);p.discardEnergy.push(...t.energy);
    shuffle(p.deck);checkKO(g);}break;}
  case 'ふしぎなアメ': {if(target&&target.mon&&target.card){
    const i=p.hand.indexOf(target.card);if(i>=0)p.hand.splice(i,1);
    evolveMon(g,idx,target.mon,target.card);}break;}
  case 'そうじゅくエキス': {const t=target;if(t){const cands=p.deck.filter(c=>isPoke(c)&&card(c).type==='草'&&card(c).evolvesFrom===baseName(t.name));
    if(cands.length){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);evolveMon(g,idx,t,c);shuffle(p.deck);}}break;}
  case 'ミクリ': {const t=target;if(t){const cands=p.deck.filter(c=>isPoke(c)&&card(c).type==='水'&&card(c).evolvesFrom===baseName(t.name));
    if(cands.length){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);evolveMon(g,idx,t,c);shuffle(p.deck);}}break;}
  case 'フィールドブロアー': {if(target==='stadium'){if(g.stadium){g.ps[g.stadium.owner].discard.push(g.stadium.name);g.stadium=null;}}
    else if(target&&target.tool){target.tool=null;}break;}
  case 'エレキジェネレーター': if(coin()){const t=p.bench.find(m=>card(m.name).type==='雷');if(t)t.energy.push('雷');}break;
  case 'フレイムパッチ': if(p.active&&card(p.active.name).type==='炎'&&p.discardEnergy.includes('炎')){
    p.discardEnergy.splice(p.discardEnergy.indexOf('炎'),1);p.active.energy.push('炎');}break;
  case 'ぎんいろのはね': {const lugia=(p.active&&baseName(p.active.name)==='ルギアex')?p.active:null;
    if(lugia){let n=0;while(n<2&&p.discardEnergy.includes('水')){p.discardEnergy.splice(p.discardEnergy.indexOf('水'),1);lugia.energy.push('水');n++;}}break;}
  case 'エレメンタルつけかえ': {if(p.active){for(const m of p.bench){const i=m.energy.findIndex(e=>['炎','水','雷'].includes(e));
    if(i>=0){p.active.energy.push(m.energy.splice(i,1)[0]);break;}}}break;}
  case 'チリ': {const t=mons(p).find(m=>['ナマズン','パルデアドオー'].includes(baseName(m.name)));
    if(t){t.energy.push('闘','闘');}break;}
  case 'ミツル': {const t=mons(p).find(m=>card(m.name).stage==='2進化');if(t)t.energy.push('無色');break;}
  case 'オーリム博士': {const t=mons(p).find(m=>['ウガツホムラ','ハバタクカミ','コライドンex'].includes(baseName(m.name)))||p.active;
    if(t){const types=[...new Set(p.discardEnergy)].slice(0,3);
     for(const ty of types){p.discardEnergy.splice(p.discardEnergy.indexOf(ty),1);t.energy.push(ty);}}break;}
  default: break;
 }
 checkKO(g);
}
const FUTURE=['ミライドンex','テツノブジン','テツノカイナ','テツノツツミ','テツノワダチ','テツノドクガ','テツノイバラ','テツノカシラ','テツノイサハ','フトゥー博士'];
function trainerTargets(g,idx,name){
 const p=g.ps[idx],opp=g.ps[1-idx];
 switch(name){
  case 'アカギ': return opp.bench.filter(m=>m.dmg>0);
  case 'グリーンの挑発': return mons(p).some(m=>['フシギバナ','リザードン','カメックス','ピジョット'].includes(baseName(m.name)))?opp.bench:[];
  case 'ナツメ': return opp.bench.length?[opp.active]:[];
  case 'むしよけスプレー': return (opp.active&&card(opp.active.name).stage==='たね'&&opp.bench.length)?[opp.active]:[];
  case 'エリカ': return mons(p).filter(m=>card(m.name).type==='草'&&m.dmg>0);
  case 'リーリエ': return mons(p).filter(m=>card(m.name).stage==='2進化'&&m.dmg>0);
  case 'ポケモンセンターのお姉さん': return mons(p).filter(m=>m.dmg>0||m.cond.length);
  case 'イリマ': return mons(p).filter(m=>card(m.name).type==='無色'&&m.dmg>0);
  case 'フトゥー博士': return mons(p).filter(m=>FUTURE.includes(baseName(m.name)));
  case 'そうじゅくエキス': return mons(p).filter(m=>card(m.name).type==='草'&&canEvolve(g,idx,m)&&p.deck.some(c=>isPoke(c)&&card(c).evolvesFrom===baseName(m.name)));
  case 'ミクリ': return mons(p).filter(m=>card(m.name).type==='水'&&card(m.name).hp<=50&&p.deck.some(c=>isPoke(c)&&card(c).evolvesFrom===baseName(m.name)));
  case 'フィールドブロアー': {const list=mons(p).concat(mons(opp)).filter(m=>m.tool);if(g.stadium)list.push('stadium');return list;}
  default: return [null];
 }
}
function trainerUsable(g,idx,name){
 const p=g.ps[idx];const kind=card(name).kind;
 if(kind==='サポート'&&p.usedSupporter)return false;
 if(kind==='グッズ'&&p.itemLock)return false;
 if(name==='モンスターボール'&&!p.deck.length)return false;
 const targets=trainerTargets(g,idx,name);
 if(['アカギ','グリーンの挑発','ナツメ','むしよけスプレー','エリカ','リーリエ','ポケモンセンターのお姉さん','イリマ','フトゥー博士','そうじゅくエキス','ミクリ','フィールドブロアー'].includes(name))
   return targets.length>0;
 return true;
}
function useAbility(g,idx,mon,target){
 const p=g.ps[idx],opp=g.ps[1-idx];mon.abilityUsed=g.turn;
 log(g,mon.name+' の特性 '+(card(mon.name).ability||''));
 switch(mon.name){
  case 'ゲッコウガ': if(target)dealDamage(g,1-idx,target,20,{ability:true,from:idx});break;
  case 'モルフォン': for(const t of mons(opp).slice())if(t.dmg>0)dealDamage(g,1-idx,t,10,{ability:true,from:idx});break;
  case 'イエッサンex': if(p.active)p.active.dmg=Math.max(0,p.active.dmg-20);break;
  case 'ピジョット': draw(g,p,1);break;
  case 'カメックス': mon.energy.push('水');break;
  case 'レアコイル': mon.energy.push('雷');break;
  case 'サザンドラ': mon.energy.push('悪','悪');dealDamage(g,idx,mon,30,{});break;
  case 'セグレイブ': if(p.active&&card(p.active.name).type==='水')p.active.energy.push('水');break;
  case 'パーモット': if(p.active&&card(p.active.name).type==='雷')p.active.energy.push('雷');break;
  case 'ハクリュー': if(p.active&&card(p.active.name).type==='ドラゴン'&&p.discardEnergy.length)
    p.active.energy.push(p.discardEnergy.pop());break;
  case 'ゲッコウガex': if(target)switchActive(g,idx,target);break;
 }
 checkKO(g);
}
function abilityActions(g,idx){
 const p=g.ps[idx],opp=g.ps[1-idx];const out=[];
 for(const mon of mons(p)){
  if(mon.abilityUsed===g.turn)continue;
  const ab=card(mon.name).abilityEffect||'';
  if(!ab.includes('自分の番に1回使える'))continue;
  if(mon.name==='ゲッコウガ')for(const t of mons(opp))out.push({type:'ability',mon,target:t,label:'特性 みずしゅりけん → '+t.name});
  else if(mon.name==='ゲッコウガex'){if(p.active&&card(p.active.name).type==='水')for(const t of p.bench)out.push({type:'ability',mon,target:t,label:'特性 → '+t.name+' と入れ替え'});}
  else if(mon.name==='ハクリュー'){if(p.bench.includes(mon)&&p.active&&card(p.active.name).type==='ドラゴン'&&p.discardEnergy.length)out.push({type:'ability',mon,label:'特性 ドラゴンの祝福'});}
  else if(mon.name==='セグレイブ'){if(p.active&&card(p.active.name).type==='水')out.push({type:'ability',mon,label:'特性 アイスメーカー'});}
  else if(mon.name==='パーモット'){if(p.active&&card(p.active.name).type==='雷')out.push({type:'ability',mon,label:'特性 エレキメイキング'});}
  else out.push({type:'ability',mon,label:'特性 '+(card(mon.name).ability||mon.name)});
 }
 return out;
}

function legalActions(g,idx){
 const p=g.ps[idx],opp=g.ps[1-idx];const out=[];
 if(g.winner!==null||g.pending)return out;
 // ベンチに出す
 if(p.bench.length<3)for(const c of [...new Set(p.hand)]){
   if(isPoke(c)&&card(c).stage==='たね')out.push({type:'bench',card:c,label:c+' をベンチに出す'});
   if(c==='ずがいのカセキ'&&!p.itemLock)out.push({type:'bench',card:c,label:'ずがいのカセキ をベンチに出す'});}
 // 進化
 for(const c of [...new Set(p.hand)])if(isPoke(c)&&card(c).evolvesFrom)
   for(const mon of mons(p))if(baseName(mon.name)===card(c).evolvesFrom&&canEvolve(g,idx,mon))
     out.push({type:'evolve',card:c,mon,label:mon.name+' → '+c+' に進化'});
 // エネルギー付け
 if(!p.attached&&p.zone&&!(g.turn===0&&idx===g.first))
   for(const mon of mons(p))out.push({type:'attach',mon,label:p.zone+'エネルギーを '+mon.name+' につける'});
 // トレーナーズ
 for(const c of [...new Set(p.hand)]){
   if(isPoke(c))continue;const kind=card(c).kind;
   if(kind==='どうぐ'){if(p.itemLock)continue;
     for(const mon of mons(p))if(!mon.tool)out.push({type:'tool',card:c,mon,label:c+' を '+mon.name+' につける'});}
   else if(kind==='スタジアム'){if(p.itemLock||p.usedStadium)continue;
     if(g.stadium&&g.stadium.name===c)continue;
     out.push({type:'stadium',card:c,label:'スタジアム '+c+' を出す'});}
   else if(kind==='グッズ'||kind==='サポート'){
     if(c==='ふしぎなアメ'){if(p.itemLock)continue;
       for(const mon of mons(p))if(card(mon.name).stage==='たね'&&canEvolve(g,idx,mon))
         for(const evo of [...new Set(p.hand)])if(isPoke(evo)&&card(evo).stage==='2進化'&&
           card(card(evo).evolvesFrom)&&card(card(evo).evolvesFrom).evolvesFrom===baseName(mon.name))
           out.push({type:'trainer',card:c,target:{mon,card:evo},label:'ふしぎなアメ: '+mon.name+' → '+evo});
       continue;}
     if(!trainerUsable(g,idx,c))continue;
     for(const t of trainerTargets(g,idx,c))
       out.push({type:'trainer',card:c,target:t,label:c+(t&&t.name?' → '+t.name:t==='stadium'?' → スタジアム':'')+' を使う'});
   }}
 // 特性
 out.push(...abilityActions(g,idx));
 // スタジアム効果
 if(g.stadium&&!p.flags.stadiumUsed){
   if(g.stadium.name==='あまくかおる森'&&p.deck.some(c=>isPoke(c)&&card(c).stage==='たね'&&card(c).type==='草'))
     out.push({type:'stadiumEffect',label:'あまくかおる森: 草のたねを手札に加える'});
   if(g.stadium.name==='にじいろの洞窟'&&p.zone)
     out.push({type:'stadiumEffect',label:'にじいろの洞窟: エネルギーを出し直す'});}
 // にげる
 if(p.active&&p.bench.length&&!p.retreated&&!p.active.cantRetreat&&
    !p.active.cond.includes('ねむり')&&!p.active.cond.includes('マヒ')&&
    p.active.energy.length>=retreatCost(g,idx,p.active))
   for(const t of p.bench)out.push({type:'retreat',target:t,label:'にげる → '+t.name});
 // 攻撃
 if(p.active&&!p.active.cond.includes('ねむり')&&!p.active.cond.includes('マヒ'))
   for(const atk of card(p.active.name).attacks)if(canPay(p.active,atk.cost)){
     const eff=atk.effect||'';
     if(eff.includes('相手のポケモン1匹に130ダメージ'))
       for(const t of mons(opp))out.push({type:'attack',atk,target:t,label:'ワザ '+atk.name+' → '+t.name});
     else if(/相手のベンチポケモン1匹に\d+ダメージ/.test(eff)&&!eff.includes('にも')){
       if(opp.bench.length)for(const t of opp.bench)out.push({type:'attack',atk,target:t,label:'ワザ '+atk.name+' → '+t.name});}
     else if(/相手のベンチポケモン1匹にも\d+ダメージ/.test(eff)&&opp.bench.length)
       for(const t of opp.bench)out.push({type:'attack',atk,target:t,label:'ワザ '+atk.name+'（ベンチは '+t.name+'）'});
     else out.push({type:'attack',atk,label:'ワザ '+atk.name+'（'+attackDamageCalc(g,idx,p.active,atk)+'ダメージ）'});
   }
 out.push({type:'end',label:'番を終わる'});
 return out;
}
function applyAction(g,idx,action){
 const p=g.ps[idx];
 if(action.type==='bench'){p.hand.splice(p.hand.indexOf(action.card),1);
   const mon=newMon(action.card,g.turn);p.bench.push(mon);
   log(g,(idx===0?'あなた':'相手')+'は '+action.card+' をベンチに出した');
   if((action.card==='ミライドンex'||action.card==='コライドンex')&&p.active){
     const all=[];for(const m of mons(p)){all.push(...m.energy);m.energy=[];}
     switchActive(g,idx,mon);mon.energy.push(...all);
     log(g,action.card+' の特性で入れ替わり、エネルギーを集めた');}}
 else if(action.type==='evolve'){p.hand.splice(p.hand.indexOf(action.card),1);evolveMon(g,idx,action.mon,action.card);}
 else if(action.type==='attach'){action.mon.energy.push(p.zone);p.attached=true;
   log(g,(idx===0?'あなた':'相手')+'は '+p.zone+'エネルギーを '+action.mon.name+' につけた');
   if(action.mon.name==='ダークライex'&&p.zone==='悪'&&g.ps[1-idx].active)
     dealDamage(g,1-idx,g.ps[1-idx].active,20,{ability:true,from:idx});
   if(action.mon.name==='リザードン'&&p.zone==='炎'&&g.ps[1-idx].active)
     dealDamage(g,1-idx,g.ps[1-idx].active,30,{ability:true,from:idx});}
 else if(action.type==='tool'){p.hand.splice(p.hand.indexOf(action.card),1);action.mon.tool=action.card;
   log(g,action.card+' を '+action.mon.name+' につけた');checkKO(g);}
 else if(action.type==='stadium'){p.hand.splice(p.hand.indexOf(action.card),1);
   if(g.stadium)g.ps[g.stadium.owner].discard.push(g.stadium.name);
   g.stadium={name:action.card,owner:idx};p.usedStadium=true;
   log(g,'スタジアム '+action.card+' を出した');checkKO(g);}
 else if(action.type==='stadiumEffect'){p.flags.stadiumUsed=true;
   if(g.stadium.name==='あまくかおる森')searchRandom(g,p,c=>isPoke(c)&&card(c).stage==='たね'&&card(c).type==='草',1);
   if(g.stadium.name==='にじいろの洞窟'){p.zone=p.nextZone;p.nextZone=pick(p.energyTypes);log(g,'エネルギーは '+p.zone+' になった');}}
 else if(action.type==='trainer'){const kind=card(action.card).kind;
   p.hand.splice(p.hand.indexOf(action.card),1);
   if(kind==='サポート')p.usedSupporter=true;
   g._keepCard=false;useTrainer(g,idx,action.card,action.target);
   if(!g._keepCard)p.discard.push(action.card);}
 else if(action.type==='ability')useAbility(g,idx,action.mon,action.target);
 else if(action.type==='retreat'){const cost=retreatCost(g,idx,p.active);
   discardEnergy(g,idx,p.active,cost);p.retreated=true;
   log(g,p.active.name+' はにげた');switchActive(g,idx,action.target);}
 else if(action.type==='attack'){doAttack(g,idx,p.active,action.atk,action.target);return;}
 else if(action.type==='end'){endTurn(g,idx);return;}
 checkKO(g);
}
function startTurn(g,idx){
 const p=g.ps[idx];g.current=idx;p.turns++;
 p.usedSupporter=false;p.usedStadium=false;p.attached=false;p.retreated=false;
 p.flags={youngster:p.flags.youngster};
 if(!(g.turn===0&&idx===g.first)){draw(g,p,1);}
 p.zone=p.nextZone;p.nextZone=pick(p.energyTypes);
 const noEnergy=(g.turn===0&&idx===g.first);
 log(g,'--- '+(idx===0?'あなた':'相手')+'の番（'+p.turns+'ターン目）'+(noEnergy?'エネルギーなし（先攻1ターン目）':'エネルギー: '+p.zone)+' ---');
 if(p.active&&p.active.cond.includes('ねむり')&&coin()){p.active.cond=p.active.cond.filter(c=>c!=='ねむり');log(g,p.active.name+' は目を覚ました');}
}
function endTurn(g,idx){
 const p=g.ps[idx],opp=g.ps[1-idx];
 // 番の終わり効果
 if(p.active&&['エンテイex','スイクンex','ライコウex'].includes(p.active.name))draw(g,p,1);
 if(p.turns===1&&idx!==g.first){const z=mons(p).find(m=>m.name==='ゼラオラ');if(z)z.energy.push('雷');}
 if(g.stadium&&g.stadium.name==='いやしの海辺')
   for(const m of mons(p))if(m.energy.includes('水'))m.dmg=Math.max(0,m.dmg-20);
 if(g.stadium&&g.stadium.name==='ハイキングコース')while(p.hand.length<3&&p.deck.length)draw(g,p,1);
 if(p.active&&p.active.tool==='いんちきバリ'&&card(p.active.name).type==='悪'&&opp.active)
   dealDamage(g,1-idx,opp.active,10,{ability:true,from:idx});
 // ポケモンチェック
 for(let owner=0;owner<2;owner++){const pl=g.ps[owner];
   if(pl.active){
     if(pl.active.cond.includes('どく'))dealDamage(g,owner,pl.active,10,{});
     if(pl.active&&pl.active.cond.includes('やけど')){dealDamage(g,owner,pl.active,20,{});
       if(pl.active&&coin())pl.active.cond=pl.active.cond.filter(c=>c!=='やけど');}
     if(pl.active&&pl.active.cond.includes('ねむり')&&coin())pl.active.cond=pl.active.cond.filter(c=>c!=='ねむり');
   }}
 if(p.active&&p.active.name==='フライゴンex')
   for(const t of mons(opp).slice())dealDamage(g,1-idx,t,10,{ability:true,from:idx});
 for(const m of mons(p))if(m.name==='ダークライ'&&opp.active&&opp.active.cond.includes('ねむり'))
   dealDamage(g,1-idx,opp.active,20,{ability:true,from:idx});
 const cat=mons(opp).find(m=>m.name==='キャタピー');
 if(cat&&opp.active===cat){const cands=opp.deck.filter(c=>isPoke(c)&&card(c).evolvesFrom==='キャタピー');
   if(cands.length){const c=pick(cands);opp.deck.splice(opp.deck.indexOf(c),1);evolveMon(g,1-idx,cat,c);shuffle(opp.deck);}}
 // 状態リセット
 if(p.active){p.active.debuff=0;p.active.dmgRed=0;p.active.counter=0;p.active.coinFail=false;p.active.cantRetreat=false;
   p.active.cond=p.active.cond.filter(c=>c!=='マヒ');}
 p.itemLock=false;g.revenge[idx]=false;
 for(const m of mons(opp))if(m.tool==='ジャイアントボム'){m.tool=null;opp.discard.push('ジャイアントボム');}
 checkKO(g);
 if(g.winner!==null)return;
 if(g.pending){g._nextTurn=1-idx;return;}
 g.turn++;startTurn(g,1-idx);
}
function stateSummary(g,idx){
 const f=(pl,owner)=>({points:pl.points,hand:owner===idx?pl.hand.slice():pl.hand.length,deck:pl.deck.length,
   active:pl.active?{name:pl.active.name,hpLeft:hpLeft(g,owner,pl.active),energy:pl.active.energy.slice(),cond:pl.active.cond.slice(),tool:pl.active.tool}:null,
   bench:pl.bench.map(m=>({name:m.name,hpLeft:hpLeft(g,owner,m),energy:m.energy.slice(),cond:m.cond.slice(),tool:m.tool}))});
 return {turn:g.turn,current:g.current,stadium:g.stadium?g.stadium.name:null,self:f(g.ps[idx],idx),opp:f(g.ps[1-idx],1-idx)};
}

/* AI: 既存シミュレーションの原則を簡略化した貪欲判断 */
// 効果が発揮されないトレーナーズは使わない（手札の浪費防止）
function aiTrainerUseful(g,idx,a){
 const p=g.ps[idx],opp=g.ps[1-idx],name=a.card;
 const deckHas=f=>p.deck.some(f);
 switch(name){
  case '当たりつきアイス': return !!(p.active&&p.active.dmg>0);
  case '博士の研究': case 'セレナの選択': return p.deck.length>0&&p.hand.length<10;
  case 'モンスターボール': return p.hand.length<10&&deckHas(c=>isPoke(c)&&card(c).stage==='たね');
  case 'カナリィ': return p.hand.length<10&&deckHas(c=>isPoke(c)&&card(c).stage==='たね'&&card(c).type==='雷');
  case 'シトロン': return p.hand.length<10&&deckHas(c=>['レアコイル','エレザード','シトロンのリュック'].includes(c));
  case 'ルチア': return p.hand.length<10&&deckHas(c=>isPoke(c)&&card(c).stage==='たね'&&card(c).hp<=50);
  case 'ハルカ': return p.hand.length<10&&deckHas(c=>isPoke(c));
  case 'モノマネむすめ': return opp.hand.length>p.hand.length;
  case 'マーズ': return opp.hand.length>Math.max(0,3-opp.points);
  case 'レッドカード': return opp.hand.length>=4;
  case 'エレキジェネレーター': return p.bench.some(m=>card(m.name).type==='雷');
  case 'フレイムパッチ': return !!(p.active&&card(p.active.name).type==='炎'&&p.discardEnergy.includes('炎'));
  case 'ぎんいろのはね': return !!(p.active&&baseName(p.active.name)==='ルギアex'&&p.discardEnergy.includes('水'));
  case 'エレメンタルつけかえ': return !!(p.active&&p.bench.some(m=>m.energy.some(e=>['炎','水','雷'].includes(e))));
  case 'チリ': return mons(p).some(m=>['ナマズン','パルデアドオー'].includes(baseName(m.name)));
  case 'ミツル': return mons(p).some(m=>card(m.name).stage==='2進化');
  case 'オーリム博士': return p.discardEnergy.length>0&&mons(p).some(m=>['ウガツホムラ','ハバタクカミ','コライドンex'].includes(baseName(m.name)));
  case 'スピーダー': return !!(p.active&&p.bench.length&&retreatCost(g,idx,p.active)>0&&p.active.energy.length===retreatCost(g,idx,p.active)-1);
  case 'フィールドブロアー': return a.target==='stadium'?(!!g.stadium&&g.stadium.owner!==idx):!!(a.target&&mons(opp).includes(a.target)&&a.target.tool);
  default: return true;
 }
}
function aiAbilityUseful(g,idx,a){
 const p=g.ps[idx],opp=g.ps[1-idx];
 switch(a.mon.name){
  case 'イエッサンex': return !!(p.active&&p.active.dmg>0);
  case 'ピジョット': return p.deck.length>0&&p.hand.length<10;
  case 'モルフォン': return mons(opp).some(m=>m.dmg>0);
  case 'サザンドラ': return hpLeft(g,idx,a.mon)>30;
  default: return true;
 }
}
function aiToolUseful(g,idx,a){
 const p=g.ps[idx],mon=a.mon,c=card(mon.name);
 switch(a.card){
  case 'しんかのきせき': case '小さなふうせん': return c.stage==='たね';
  case 'リーフマント': return c.type==='草';
  case 'ウォーターボート': return c.type==='水';
  case 'でんきだま': return baseName(mon.name)==='ピカチュウex';
  case 'いんちきバリ': return c.type==='悪';
  case 'まもりのポンチョ': return p.bench.includes(mon);
  case 'ジャイアントボム': case 'ゴツゴツメット': return p.active===mon;
  default: return true;
 }
}
function aiChoose(g,idx,actions){
 const p=g.ps[idx],opp=g.ps[1-idx];
 const byType=t=>actions.filter(a=>a.type===t);
 // 特性（ダメージ・ドロー・加速）
 const ab=byType('ability').filter(a=>aiAbilityUseful(g,idx,a));if(ab.length)return ab[0];
 // 進化
 const ev=byType('evolve');if(ev.length)return ev.sort((a,b)=>card(b.card).hp-card(a.card).hp)[0];
 // ベンチ（ミライドン/コライドンは温存、リーシャンは前に）
 const bench=byType('bench').filter(a=>!['ミライドンex','コライドンex'].includes(a.card));
 if(bench.length&&(p.bench.length<2||bench.some(a=>a.card==='リーシャン')))
   return bench.sort((a,b)=>(b.card==='リーシャン')-(a.card==='リーシャン'))[0];
 // サポート・グッズ
 const tr=byType('trainer').filter(a=>aiTrainerUseful(g,idx,a));
 const priority=['博士の研究','モンスターボール','カナリィ','シトロン','ルチア','ハルカ','セレナの選択','モノマネむすめ','マーズ','レッドカード','ふしぎなアメ','そうじゅくエキス','ミクリ','エレキジェネレーター','フレイムパッチ','ぎんいろのはね','エレメンタルつけかえ','チリ','ミツル','オーリム博士','スピーダー','フィールドブロアー','当たりつきアイス'];
 for(const name of priority){const a=tr.find(x=>x.card===name);if(a){
   if(name==='モノマネむすめ'&&opp.hand.length<=p.hand.length)continue;
   if(name==='マーズ'&&opp.hand.length<=3)continue;
   return a;}}
 // アカギ/グリーン: KOできる相手を引っ張る
 for(const name of ['アカギ','グリーンの挑発']){const cands=tr.filter(x=>x.card===name);
   if(cands.length&&p.active){const bestAtk=Math.max(0,...card(p.active.name).attacks.filter(a=>canPay(p.active,a.cost)).map(a=>attackDamageCalc(g,idx,p.active,a)));
     const ko=cands.find(a=>bestAtk>=hpLeft(g,1-idx,a.target));if(ko)return ko;}}
 const heal=tr.find(x=>['エリカ','リーリエ','ポケモンセンターのお姉さん'].includes(x.card)&&x.target&&x.target.dmg>=40);
 if(heal)return heal;
 // ダメージ追加系は、追加でKOに届く時だけ使う
 if(p.active&&opp.active&&!p.usedSupporter){
   const bestAtk=Math.max(0,...card(p.active.name).attacks.filter(a=>canPay(p.active,a.cost)).map(a=>attackDamageCalc(g,idx,p.active,a)));
   const buffs=[['サカキ',10,true],['コルニ',30,card(p.active.name).type==='闘'&&isEx(opp.active.name)],
     ['カンナ',30,['ジュゴン','パルシェン','ラプラス'].includes(baseName(p.active.name))],
     ['シトロンのリュック',20,['レアコイル','エレザード'].includes(baseName(p.active.name))]];
   for(const [name,bonus,ok] of buffs){const a=tr.find(x=>x.card===name);
     if(a&&ok&&bestAtk>0&&bestAtk<hpLeft(g,1-idx,opp.active)&&bestAtk+bonus>=hpLeft(g,1-idx,opp.active))return a;}}
 const stadium=byType('stadium');if(stadium.length&&!g.stadium)return stadium[0];
 const se=byType('stadiumEffect').filter(a=>{
   if(g.stadium.name==='あまくかおる森')return p.hand.length<10;
   if(g.stadium.name==='にじいろの洞窟'){
     if(p.attached||(g.turn===0&&idx===g.first))return false;
     if(!p.active)return true;
     const need=new Set();
     for(const atk of card(p.active.name).attacks)for(const [t,n] of Object.entries(atk.cost))
       if(t!=='無色'&&p.active.energy.filter(e=>e===t).length<n)need.add(t);
     return !need.has(p.zone);}
   return true;});
 if(se.length)return se[0];
 const tool=byType('tool').filter(a=>aiToolUseful(g,idx,a));
 if(tool.length)return tool.sort((a,b)=>(b.mon===p.active)-(a.mon===p.active))[0];
 // エネルギー付け: ワザに近いポケモン優先
 const at=byType('attach');
 if(at.length){const score=m=>{const atks=card(m.name).attacks;if(!atks.length)return -1;
    const need=Math.min(...atks.map(a=>Object.values(a.cost).reduce((x,y)=>x+y,0)));
    return (m===p.active?20:0)+(card(m.name).attacks.some(a=>a.base>0)?30:0)+Math.min(m.energy.length,need)*20+(canPay(m,atks[atks.length-1].cost)?-30:0)+card(m.name).hp/10;};
   return at.sort((a,b)=>score(b.mon)-score(a.mon))[0];}
 // にげる: 前が弱く、ベンチに攻撃できるポケモンがいる
 const ret=byType('retreat');
 if(ret.length&&p.active){const canAtk=m=>card(m.name).attacks.some(a=>canPay(m,a.cost)&&attackDamageCalc(g,idx,m,a)>0);
   const ready=ret.filter(a=>canAtk(a.target));
   if(ready.length&&(!canAtk(p.active)||hpLeft(g,idx,p.active)<=30)&&p.active.name!=='リーシャン')return ready[0];}
 // 攻撃: 最大ダメージ（KO優先）
 const attacks=byType('attack');
 if(attacks.length){const score=a=>{let s=a.target?60:attackDamageCalc(g,idx,p.active,a.atk);
    if(opp.active&&attackDamageCalc(g,idx,p.active,a.atk)>=hpLeft(g,1-idx,opp.active))s+=1000;
    if(a.target&&a.atk.base>=hpLeft(g,1-idx,a.target))s+=500;return s;};
   const best=attacks.sort((a,b)=>score(b)-score(a))[0];
   if(score(best)>0)return best;}
 // 残りのベンチ・トレーナー
 if(bench.length)return bench[0];
 const nat=tr.find(x=>x.card==='ナツメ'||x.card==='むしよけスプレー');
 if(nat&&opp.active&&opp.active.energy.length>=2)return nat;
 return actions.find(a=>a.type==='end');
}
function aiPlayTurn(g,idx){
 let guard=0;
 while(g.winner===null&&g.current===idx&&guard++<60){
   if(g.pending){ // AIの選択（昇格など）は自動
     if(g.pending.player===idx){g.pending.options[0].apply();g.pending=null;checkKO(g);continue;}
     break;}
   const actions=legalActions(g,idx);
   const a=aiChoose(g,idx,actions);
   applyAction(g,idx,a);
   if(a.type==='attack'||a.type==='end')break;
 }
 if(g.pending&&g.pending.player!==idx)return;
 if(g._endAfterPending!==undefined&&!g.pending){const i=g._endAfterPending;delete g._endAfterPending;endTurn(g,i);}
 if(g._nextTurn!==undefined&&!g.pending){const n=g._nextTurn;delete g._nextTurn;g.turn++;startTurn(g,n);}
}
if(typeof module!=='undefined')module.exports={setData,setRng,newGame,aiSetup,humanSetup,startTurn,legalActions,applyAction,aiPlayTurn,stateSummary,hpLeft,card,mons,checkKO};
