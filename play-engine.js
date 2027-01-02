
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
function typesOf(mon){const c=card(typeof mon==='string'?mon:mon.name);return c.types||[c.type];}
function hasType(mon,t){return typesOf(mon).includes(t);}
// 化石（グッズ扱いでベンチに出し、自分の番にトラッシュできる）。将来の化石追加はここへ足す。
const FOSSILS=new Set(['ずがいのカセキ']);
function isFossil(name){return FOSSILS.has(baseName(name));}
function isBasicPoke(name){return isPoke(name)&&card(name).stage==='たね'&&!isFossil(name);}
// ふしぎなアメ用: 中間進化がデータ未収録の系統（たね→2進化）
const CANDY_BASE={'カメックス':'ゼニガメ','セグレイブ':'セビエ','パーモット':'パモ','サザンドラ':'モノズ','ゲンガー':'ゴース','フライゴンex':'ナックラー','トゲキッス':'トゲピー'};
function candyBaseOf(evoName){const c=card(evoName);if(!c||c.stage!=='2進化')return null;
 if(CANDY_BASE[baseName(evoName)])return CANDY_BASE[baseName(evoName)];
 const mid=card(c.evolvesFrom);return mid?baseName(mid.evolvesFrom||''):null;}
function clearAttackEffects(mon){mon.debuff=0;mon.dmgRed=0;mon.counter=0;mon.coinFail=false;mon.cantRetreat=false;
 mon.debuffUntil=-99;mon.dmgRedUntil=-99;mon.counterUntil=-99;mon.coinFailUntil=-99;mon.cantRetreatUntil=-99;}
function cureByOgerpon(g,owner){const pl=g.ps[owner];
 if(!mons(pl).some(m=>m.name==='オーガポンみどりのめんex'))return;
 for(const m of mons(pl))if(m.energy.length)m.cond=[];}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function coin(){return rng()<0.5;}
function pick(a){return a[Math.floor(rng()*a.length)];}

function newMon(name,turn){return {name,dmg:0,energy:[],tool:null,cond:[],played:turn,evolvedTurn:-99,stack:[],cantRetreat:false,debuff:0,dmgRed:0,counter:0,coinFail:false,movedTurn:-99,abilityUsed:-99};}
function newPlayer(deckDef){const deck=[];for(const [c,n] of Object.entries(deckDef.cards))for(let i=0;i<n;i++)deck.push(c);
 return {deckName:deckDef.name,energyTypes:deckDef.energy,deck,hand:[],active:null,bench:[],discard:[],discardEnergy:[],points:0,turns:0,itemLock:false,usedSupporter:false,usedStadium:false,attached:false,retreated:false,zone:null,nextZone:null,flags:{}};}
function mons(p){return (p.active?[p.active]:[]).concat(p.bench);}
function maxHp(g,owner,mon){let hp=card(mon.name).hp;if(mon.tool==='大きなマント')hp+=20;if(mon.tool==='リーフマント'&&hasType(mon,'草'))hp+=30;
 if(g.stadium&&g.stadium.name==='はじまりの平原'&&card(mon.name).stage==='たね')hp+=20;return hp;}
function hpLeft(g,owner,mon){return maxHp(g,owner,mon)-mon.dmg;}
function draw(g,p,n){let d=0;for(let i=0;i<n;i++){if(!p.deck.length||p.hand.length>=10)break;p.hand.push(p.deck.pop());d++;}return d;}
function log(g,s){g.log.push(s);}

function newGame(deckA,deckB,humanFirst){
 const g={ps:[newPlayer(deckA),newPlayer(deckB)],turn:0,current:humanFirst?0:1,first:humanFirst?0:1,winner:null,stadium:null,log:[],record:[],aiThoughts:[],pending:null,phase:'setup',revenge:[false,false],startedAt:new Date().toISOString()};
 for(const p of g.ps){shuffle(p.deck);p.hand=p.deck.splice(0,5);
  if(!p.hand.some(c=>isBasicPoke(c))){
   const bi=p.deck.findIndex(c=>isBasicPoke(c));
   if(bi>=0){const hi=Math.floor(rng()*p.hand.length);[p.hand[hi],p.deck[bi]]=[p.deck[bi],p.hand[hi]];shuffle(p.deck);}}
  // 開始時に抽選するのは「次のエネルギー」予告（nextZone）だけ。
  // 先攻1ターン目は発生なしで予告が残り、後攻1ターン目に予告分が発生する。
  // 使われないまま上書きされる余分な抽選（旧zone）はしない。
  p.zone=null;p.nextZone=pick(p.energyTypes);}
 return g;
}
function aiSetup(g,idx){const p=g.ps[idx];const basics=p.hand.filter(c=>isBasicPoke(c));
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
 if(mon.tool==='ウォーターボート'&&hasType(mon,'水'))c-=1;
 if(g.stadium&&g.stadium.name==='ふしぎな広場'&&hasType(mon,'超'))c-=2;
 if(hasType(mon,'悪'))c-=g.ps[idx].bench.filter(m=>m.name==='オトシドリ').length;
 if(g.ps[idx].flags.speeder)c-=1;
 return Math.max(0,c);}
function discardEnergy(g,idx,mon,n,type){let removed=0;
 while(removed<n){
  const cands=mon.energy.map((e,i)=>({e,i})).filter(x=>!type||x.e===type);
  if(!cands.length)break;
  // タイプ指定なしの破棄（にげるコスト等）は、ワザに必要でない色から捨てる
  cands.sort((a,b)=>energyNeedScore(g,idx,mon,a.e)-energyNeedScore(g,idx,mon,b.e));
  const i=cands[0].i;
  g.ps[idx].discardEnergy.push(mon.energy.splice(i,1)[0]);removed++;}
 return removed;}

function promoteScore(g,owner,mon){let sc=hpLeft(g,owner,mon)+mon.energy.length*15;
 if(card(mon.name).attacks.some(a=>canPay(mon,a.cost)&&(a.base>0||a.effect)))sc+=40;
 if(mon.name==='リーシャン')sc+=25; // グッズ封じを前に置く
 sc-=(card(mon.name).points||1)*10;return sc;}
function checkKO(g){
 if(g._checkingKO)return;g._checkingKO=true;
 try{
  cureByOgerpon(g,0);cureByOgerpon(g,1);
  let guard=0;
  while(guard++<20){
   let found=false;
   for(let owner=0;owner<2;owner++){const p=g.ps[owner];
    for(const mon of mons(p).slice()){
     if(!mons(p).includes(mon))continue;
     if(hpLeft(g,owner,mon)<=0){
      found=true;
      const wasActive=p.active===mon;
      const koBy=mon._koByAttack;mon._koByAttack=null;
      if(wasActive)p.active=null;else p.bench=p.bench.filter(m=>m!==mon);
      p.discard.push(mon.name,...mon.stack);if(mon.tool)p.discard.push(mon.tool);
      p.discardEnergy.push(...mon.energy);mon.energy=[]; // 二重計上防止
      const pts=card(mon.name).points||1;g.ps[1-owner].points+=pts;
      log(g,mon.name+' きぜつ（'+(1-owner===0?'あなた':'相手')+' +'+pts+'pt）');
      // ワザのダメージできぜつした場合のみ発動（どく・やけど・自傷・特性では発動しない）
      if(mon.tool==='しあわせタマゴ'&&koBy&&koBy.from===1-owner){const need=5-p.hand.length;if(need>0)draw(g,p,need);}
      if(hasType(mon,'悪')&&koBy&&koBy.from===1-owner)g.revenge[owner]=true;
      if(mon.name==='ナマコブシ'&&wasActive&&koBy&&koBy.attacker&&mons(g.ps[1-owner]).includes(koBy.attacker)){
        dealDamage(g,1-owner,koBy.attacker,50,{ability:true});}
     }}}
   if(!found)break;
  }
  resolveWinner(g);
  for(let owner=0;owner<2;owner++){const p=g.ps[owner];
   if(!p.active&&p.bench.length&&g.winner===null&&!(g.pending&&g.pending.kind==='promote'&&g.pending.player===owner)){
    if(owner===0&&!g._aiVsAi){g.pending={kind:'promote',player:0,prompt:'バトル場に出すポケモンを選んでください',
      options:p.bench.map((m,i)=>({label:m.name+'（HP残り'+hpLeft(g,0,m)+'）',apply:()=>{const j=p.bench.indexOf(m);if(j<0)return;p.active=p.bench.splice(j,1)[0];p.active.cond=[];clearAttackEffects(p.active);p.active.movedTurn=g.turn;log(g,m.name+' をバトル場に出した');}}))};}
    else{let best=0;for(let i=1;i<p.bench.length;i++)if(promoteScore(g,owner,p.bench[i])>promoteScore(g,owner,p.bench[best]))best=i;
     p.active=p.bench.splice(best,1)[0];p.active.cond=[];clearAttackEffects(p.active);p.active.movedTurn=g.turn;log(g,(owner===0?'あなた':'相手')+'は '+p.active.name+' をバトル場に出した');}}}
 }finally{g._checkingKO=false;}
}
// 同時きぜつの勝敗: 満たした勝利条件（3ポイント／相手の場ゼロ）の数が
// 多い方の勝ち、同数なら引き分け。ダメージ処理が逐次でも（自傷・反撃・
// ベンチ追加ダメージ等で後から条件が増えても）判定し直せるよう、
// 確定済み（投了・ターン上限）でない限り毎回数え直して更新する。
function resolveWinner(g){if(g._winnerLocked)return;
 if(g.phase==='setup')return;
 const cond=[0,0];
 for(let i=0;i<2;i++){if(g.ps[i].points>=3)cond[i]++;
  if(!g.ps[1-i].active&&!g.ps[1-i].bench.length)cond[i]++;}
 if(!cond[0]&&!cond[1])return;
 const w=(cond[0]&&cond[1])?(cond[0]===cond[1]?'draw':(cond[0]>cond[1]?0:1)):(cond[0]?0:1);
 if(g.winner!==w){g.winner=w;
  log(g,w==='draw'?'引き分け':(w===0?'あなたの勝ち':'相手の勝ち'));}}
// ワザダメージへの追加（サカキ等）と弱点。弱点+20はバトル場の対象のみで、
// ベンチへの狙撃・追加ダメージには付かない（フーパ「デビルハンド」含む）。
function attackBonus(g,idx,mon,target){
 const opp=g.ps[1-idx];let bonus=0;const isActiveTarget=opp.active===target;
 if(mon.debuff)bonus-=mon.debuff;
 const f=g.ps[idx].flags;
 if(f.sakaki&&isActiveTarget)bonus+=10;
 if(f.korni&&hasType(mon,'闘')&&isActiveTarget&&isEx(target.name))bonus+=30;
 if(f.kanna&&['ジュゴン','パルシェン','ラプラス'].includes(baseName(mon.name)))bonus+=30;
 if(f.backpack&&['レアコイル','エレザード'].includes(baseName(mon.name)))bonus+=20;
 if(mon.tool==='でんきだま'&&baseName(mon.name)==='ピカチュウex'&&isActiveTarget)bonus+=30;
 if(isActiveTarget&&card(mon.name).stage==='たね')
   bonus+=30*mons(g.ps[idx]).filter(x=>x.name==='トゲキッス').length;
 if(isActiveTarget&&hasType(mon,'闘'))
   bonus+=20*mons(g.ps[idx]).filter(x=>x.name==='ルカリオ').length;
 if(g.stadium&&g.stadium.name==='トレーニングエリア'&&card(mon.name).stage==='1進化'&&isActiveTarget)bonus+=10;
 if(g.stadium&&g.stadium.name==='いにしえの闘技場'&&hasType(mon,'闘')&&isActiveTarget&&isEx(target.name))bonus+=20;
 if(isActiveTarget&&weaknessOf(target)&&typesOf(mon).includes(weaknessOf(target)))bonus+=20;
 return bonus;
}
function reductionEstimate(g,owner,mon){
 let r=0;
 if(mon.tool==='しんかのきせき'&&card(mon.name).stage==='たね')r+=20;
 if(mon.name==='ツボツボex')r+=20;
 if(mon.dmgRed)r+=mon.dmgRed;
 if(g.ps[owner].flags.youngster&&card(mon.name).stage==='たね')r+=20;
 return r;}
function dealDamage(g,owner,mon,amount,opts){
 opts=opts||{};if(!mon)return 0;
 if(opts.attack&&mon.name==='オドリドリ'&&opts.attacker&&isEx(opts.attacker.name)){log(g,'オドリドリはexのワザダメージを受けない');return 0;}
 if((opts.attack||opts.ability)&&g.stadium&&g.stadium.name==='しずんだ神殿'&&g.ps[owner].bench.includes(mon)&&opts.from!==owner){return 0;}
 if((opts.attack||opts.ability)&&mon.tool==='まもりのポンチョ'&&g.ps[owner].bench.includes(mon)){return 0;}
 let amt=amount;
 if(opts.attack&&amt<=0)return 0; // 0ダメージのワザに弱点・加算は乗らない
 if(opts.attack&&opts.attacker&&!opts.noBonus)amt+=attackBonus(g,opts.from,opts.attacker,mon);
 if(amt<=0)return 0;
 if(opts.attack){if(mon.tool==='しんかのきせき'&&card(mon.name).stage==='たね')amt-=20;
  if(mon.name==='ツボツボex')amt-=20;
  if(mon.dmgRed)amt-=mon.dmgRed;
  if(g.ps[owner].flags.youngster&&card(mon.name).stage==='たね')amt-=20;
  if(mon.name==='ニャース'&&coin()){log(g,'ニャースはダメージを受けなかった');return 0;}}
 amt=Math.max(0,amt);
 if(amt>0&&opts.attack&&hpLeft(g,owner,mon)-amt<=0)
   mon._koByAttack={attacker:opts.attacker,from:opts.from};
 mon.dmg+=amt;
 if(amt>0)log(g,mon.name+' に '+amt+'ダメージ（残りHP '+Math.max(0,hpLeft(g,owner,mon))+'）');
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
 if(mon.tool==='クリアヴェール')return;
 if(mons(g.ps[owner]).some(m=>m.name==='オーガポンみどりのめんex')&&mon.energy.length)return;
 // ねむり・マヒ・こんらんはどれか1つだけ（後から受けたもので上書き）
 if(['ねむり','マヒ','こんらん'].includes(cond))
   mon.cond=mon.cond.filter(c=>!['ねむり','マヒ','こんらん'].includes(c));
 if(!mon.cond.includes(cond)){mon.cond.push(cond);log(g,mon.name+' は '+cond+' になった');}}
// raw=true: 実行用（コインを実際に振り、追加/弱点はdealDamage側で付ける）
// raw=false: 評価・表示用（コインは期待値、追加/弱点込みで対象への見込みダメージ）
function attackDamageCalc(g,idx,mon,atk,target,raw){
 const opp=g.ps[1-idx];let dmg=atk.base;const eff=atk.effect||'';
 const tgt=target||opp.active;
 const m=eff.match(/コインを(\d)回投げ、オモテの数×(\d+)ダメージ/);
 if(m){if(raw){dmg=0;for(let i=0;i<+m[1];i++)if(coin())dmg+=+m[2];}else dmg=+m[1]*+m[2]/2;}
 let mm;
 if((mm=eff.match(/コインを1回投げオモテなら、(\d+)ダメージ追加/)))dmg+=raw?(coin()?+mm[1]:0):+mm[1]/2;
 if((mm=eff.match(/ダメージがのっているなら、(\d+)ダメージ追加/))&&mon.dmg>0)dmg+=+mm[1];
 if((mm=eff.match(/自分のベンチポケモンの数×(\d+)ダメージ追加/)))dmg+=g.ps[idx].bench.length*+mm[1];
 if((mm=eff.match(/自分のベンチの悪ポケモンの数×(\d+)ダメージ/)))dmg=g.ps[idx].bench.filter(x=>hasType(x,'悪')).length*+mm[1];
 if((mm=eff.match(/おたがいのベンチポケモンの数×(\d+)ダメージ/)))dmg=(g.ps[0].bench.length+g.ps[1].bench.length)*+mm[1];
 if((mm=eff.match(/自分がとったポイントの数×(\d+)ダメージ追加/)))dmg+=g.ps[idx].points*+mm[1];
 if((mm=eff.match(/相手のバトルポケモンのエネルギーの数×(\d+)ダメージ追加/))&&opp.active)dmg+=opp.active.energy.length*+mm[1];
 if((mm=eff.match(/相手のポケモン全員についているエネルギーの数×(\d+)ダメージ追加/)))dmg+=mons(opp).reduce((a,x)=>a+x.energy.length,0)*+mm[1];
 if((mm=eff.match(/自分のポケモン全員についている超エネルギーの数×(\d+)ダメージ追加/)))dmg+=mons(g.ps[idx]).reduce((a,x)=>a+x.energy.filter(e=>e==='超').length,0)*+mm[1];
 if((mm=eff.match(/自分のポケモン全員の「ポケモンのどうぐ」の数×(\d+)ダメージ/)))dmg=mons(g.ps[idx]).filter(x=>x.tool).length*+mm[1];
 if((mm=eff.match(/このポケモンの雷エネルギーの数×(\d+)ダメージ追加/)))dmg+=mon.energy.filter(e=>e==='雷').length*+mm[1];
 if((mm=eff.match(/スタジアムが出ているなら、(\d+)ダメージ追加/))&&g.stadium)dmg+=+mm[1];
 if((mm=eff.match(/相手のバトルポケモンが「ポケモンex」なら、(\d+)ダメージ追加/))&&tgt&&isEx(tgt.name))dmg+=+mm[1];
 if((mm=eff.match(/相手のバトルポケモンがたねポケモンなら、(\d+)ダメージ追加/))&&tgt&&card(tgt.name).stage==='たね')dmg+=+mm[1];
 if((mm=eff.match(/相手のバトルポケモンが特性を持っているなら、(\d+)ダメージ追加/))&&tgt&&card(tgt.name).ability)dmg+=+mm[1];
 if((mm=eff.match(/追加で(.+?)エネルギーが(\d+)個ついているなら、(\d+)ダメージ追加/))){
   if(mon.energy.filter(e=>e===mm[1]).length>=((atk.cost[mm[1]]||0)+ +mm[2]))dmg+=+mm[3];}
 if((mm=eff.match(/おたがいのバトルポケモンのエネルギーが5個以上なら、(\d+)ダメージ追加/))&&opp.active&&mon.energy.length+opp.active.energy.length>=5)dmg+=+mm[1];
 if(eff.includes('前の相手の番に、自分の悪ポケモンがワザのダメージできぜつしていたなら、80ダメージ追加')&&g.revenge[idx])dmg+=80;
 if(eff.includes('その中のトレーナーズの枚数×40ダメージ'))
   // 実行時のみ実枚数。評価・表示では相手手札の中身を見ず期待値
   // （手札1枚あたりトレーナーズ約0.4枚として16ダメージ）。
   dmg=raw?opp.hand.filter(c=>!isPoke(c)).length*40:opp.hand.length*16;
 if(eff.includes('トラッシュしたエネルギーの数×50ダメージ'))dmg=mon.energy.filter(e=>e==='炎'||e==='雷').length*50;
 if(eff.includes('相手のポケモンをランダムに6回選び'))dmg=0;
 if(eff.includes('相手のベンチポケモン1匹に')&&!eff.includes('にも'))dmg=0;
 if(eff.includes('相手のポケモン1匹に130ダメージ'))dmg=0;
 if(eff.includes('相手のベンチポケモンを1匹選び、バトルポケモンと入れ替える'))dmg=0;
 // ビークインex: 追加70は同じダメージに合算する（軽減・反撃を二重にしない）
 if(eff.includes('のぞむなら、自分のベンチの草タイプのたねポケモンを1匹選び、トラッシュ')&&tgt){
   const fodder=g.ps[idx].bench.find(x=>hasType(x,'草')&&card(x.name).stage==='たね');
   const est=dmg+attackBonus(g,idx,mon,tgt)-reductionEstimate(g,1-idx,tgt);
   if(fodder&&est<hpLeft(g,1-idx,tgt)&&est+70>=hpLeft(g,1-idx,tgt))dmg+=70;}
 if(!raw&&tgt&&dmg>0)dmg+=attackBonus(g,idx,mon,tgt);
 return Math.max(0,dmg);
}

function snipeTargets(g,idx,amount,benchOnly){
 const opp=g.ps[1-idx];const list=benchOnly?opp.bench:mons(opp);
 return list.map(m=>({mon:m,label:m.name+' に'+amount+'ダメージ'}));}
function energyNeedScore(g,idx,mon,type){
 const c=card(mon.name);if(!c.attacks||!c.attacks.length)return -100;
 if(isFossil(mon.name))return -100;
 let best=-50;
 for(const atk of c.attacks){
  const totalCost=Object.values(atk.cost).reduce((a,b)=>a+b,0);
  const coloredNeed=type&&atk.cost[type]?Math.max(0,atk.cost[type]-mon.energy.filter(e=>e===type).length):0;
  const totalNeed=Math.max(0,totalCost-mon.energy.length);
  let sc=0;
  if(coloredNeed>0)sc+=60;               // その色がワザに必要
  else if(type&&atk.cost[type])sc+=5;    // 色は足りている
  else if(Object.keys(atk.cost).every(t=>t==='無色'))sc+=25; // 無色ワザの燃料
  else if(type)sc-=20;                   // その色はワザに使わない
  if(totalNeed>0)sc+=30;else sc-=25;     // すでに撃てるなら過剰
  if(totalNeed===1)sc+=35;               // あと1個で撃てる
  if(atk.base>0)sc+=20;
  // 進化先が手札にあるたねは育てる価値がある
  if(g.ps[idx].hand.some(h=>isPoke(h)&&card(h).evolvesFrom===baseName(mon.name)))sc+=15;
  if(mon.name==='リーシャン')sc-=40;
  if(totalCost===0)sc-=50; // 0エネワザのみのポケモンに付けても意味がない
  if(totalNeed===0&&coloredNeed===0&&!(atk.effect||'').match(/エネルギーの数×|追加で.+エネルギーが/))sc-=45; // 撃てるのに過剰に付けない
  best=Math.max(best,sc);
 }
 if(g.ps[idx].active===mon)best+=15;
 return best;
}
function finishAttack(g,idx){
 checkKO(g);
 if(g.winner===null&&!g.pending)endTurn(g,idx);
 else if(g.pending&&g._endAfterPending===undefined&&!g._afterPending)g._endAfterPending=idx;
}
function runPendingContinuations(g){
 let guard=0;
 while(!g.pending&&guard++<10){
  if(g._afterPending){const f=g._afterPending;g._afterPending=null;f();continue;}
  if(g._endAfterPending!==undefined){const i=g._endAfterPending;delete g._endAfterPending;endTurn(g,i);continue;}
  if(g._nextTurn!==undefined){const n=g._nextTurn;delete g._nextTurn;g.turn++;startTurn(g,n);continue;}
  break;
 }
}
// フーパ「デビルハンド」: ランダム6回×20をヒットごとに処理する（simと統一）。
// - 軽減（きせき／ツボツボex／dmgRed／若手調査員）とニャースのコインはヒットごと
// - デバフはワザ全体で消費する（ヒットごとに引かない）
// - 弱点+20はバトル場分に対してワザ全体で1回だけ（ベンチには付かない）。
//   バトル場へ実際にダメージが通った場合のみ、軽減後の合計に加える
// - サカキ／トゲキッス等のバトル場への加算も最初のバトル場ヒットに1回だけ
// - ゴツゴツメットはバトル場ヒットごと、ジャイアントボムはバトル場への
//   合計（弱点込み）120以上で80、カウンターは1回。反撃は合計して最後に受ける
// - きぜつ判定は6回終わってから（倒れたポケモンも残りの抽選対象に入る）
function doDevilishHands(g,idx,mon){
 const p=g.ps[idx],opp=g.ps[1-idx];
 const activeBefore=opp.active;
 const activeHpBefore=activeBefore?hpLeft(g,1-idx,activeBefore):0;
 let debuffLeft=mon.debuff||0;
 // attackBonusからデバフ（別途消費）と弱点（最後に1回）を除いた加算分
 let extra=0;
 if(activeBefore){extra=attackBonus(g,idx,mon,activeBefore)+(mon.debuff||0);
  if(weaknessOf(activeBefore)&&typesOf(mon).includes(weaknessOf(activeBefore)))extra-=20;}
 let extraApplied=false,activeDealt=0,counter=0,namakoCountered=false;
 for(let i=0;i<6;i++){
  const list=mons(opp);if(!list.length)break;
  const t=pick(list);const isActive=t===activeBefore;
  let hit=20;
  if(debuffLeft){const cut=Math.min(hit,debuffLeft);hit-=cut;debuffLeft-=cut;}
  if(isActive&&!extraApplied){hit+=extra;extraApplied=true;}
  if(!isActive&&((g.stadium&&g.stadium.name==='しずんだ神殿')||t.tool==='まもりのポンチョ'))hit=0;
  if(t.name==='オドリドリ'&&isEx(mon.name))hit=0;
  if(hit>0){
   if(t.tool==='しんかのきせき'&&card(t.name).stage==='たね')hit-=20;
   if(t.name==='ツボツボex')hit-=20;
   if(t.dmgRed)hit-=t.dmgRed;
   if(opp.flags.youngster&&card(t.name).stage==='たね')hit-=20;
   if(t.name==='ニャース'&&coin()){log(g,'ニャースはダメージを受けなかった');hit=0;}
  }
  hit=Math.max(0,hit);
  if(hit<=0){log(g,t.name+' にはダメージが通らなかった');continue;}
  const hpBefore=hpLeft(g,1-idx,t);
  t.dmg+=hit;
  if(hpLeft(g,1-idx,t)<=0)t._koByAttack={attacker:mon,from:idx};
  log(g,t.name+' に '+hit+'ダメージ（残りHP '+Math.max(0,hpLeft(g,1-idx,t))+'）');
  if(isActive){activeDealt+=hit;
   if(t.tool==='ゴツゴツメット')counter+=20;
   if(t.name==='ナマコブシ'&&!namakoCountered&&hit>=hpBefore){counter+=50;namakoCountered=true;}}
 }
 if(activeBefore&&activeDealt>0&&weaknessOf(activeBefore)&&typesOf(mon).includes(weaknessOf(activeBefore))){
  activeBefore.dmg+=20;activeDealt+=20;
  if(hpLeft(g,1-idx,activeBefore)<=0)activeBefore._koByAttack={attacker:mon,from:idx};
  log(g,activeBefore.name+' に弱点で +20ダメージ（残りHP '+Math.max(0,hpLeft(g,1-idx,activeBefore))+'）');
  if(activeBefore.name==='ナマコブシ'&&!namakoCountered&&activeDealt>=activeHpBefore){counter+=50;namakoCountered=true;}
 }
 if(activeBefore&&activeDealt>0){
  if(activeBefore.tool==='ジャイアントボム'&&activeDealt>=120)counter+=80;
  if(activeBefore.counter)counter+=activeBefore.counter;
 }
 if(counter>0&&mons(p).includes(mon))dealDamage(g,idx,mon,counter,{ability:true});
 else checkKO(g);
}
function doAttack(g,idx,mon,atk,targetMon){
 const p=g.ps[idx],opp=g.ps[1-idx];const eff=atk.effect||'';
 log(g,(idx===0?'あなた':'相手')+'の '+mon.name+' の '+atk.name);
 if(mon.cond.includes('ねむり')||mon.cond.includes('マヒ')){log(g,'ワザを使えなかった');return;}
 if(mon.cond.includes('こんらん')&&!coin()){log(g,'こんらんしてワザは失敗した');endTurn(g,idx);return;}
 if(mon.coinFail&&!coin()){log(g,'ワザは失敗した');endTurn(g,idx);return;}
 if(eff.includes('この番にこのポケモンがベンチからバトル場に出ていないなら、このワザは失敗')&&mon.movedTurn!==g.turn){
   log(g,'ワザは失敗した');endTurn(g,idx);return;}
 const beforeActive=opp.active;
 const dmg=attackDamageCalc(g,idx,mon,atk,beforeActive,true);
 let mm;
 // ビークインex: 合算ダメージに含めた場合のみベンチをトラッシュ（ダメージ前に処理）
 if(eff.includes('のぞむなら、自分のベンチの草タイプのたねポケモンを1匹選び、トラッシュ')&&beforeActive){
   const t=p.bench.find(x=>hasType(x,'草')&&card(x.name).stage==='たね');
   const est=(dmg-70)+attackBonus(g,idx,mon,beforeActive)-reductionEstimate(g,1-idx,beforeActive);
   if(t&&est<hpLeft(g,1-idx,beforeActive)&&est+70>=hpLeft(g,1-idx,beforeActive)){
     p.bench=p.bench.filter(x=>x!==t);p.discard.push(t.name,...t.stack);if(t.tool)p.discard.push(t.tool);
     p.discardEnergy.push(...t.energy);log(g,t.name+' をトラッシュして70ダメージ追加');}}
 // 対象指定系（固定値でも弱点・追加・軽減はdealDamage側で適用）
 if(eff.includes('相手のポケモン1匹に130ダメージ')){
   discardEnergy(g,idx,mon,99,'水');
   const t=targetMon||opp.active;if(t)dealDamage(g,1-idx,t,130,{attack:true,attacker:mon,from:idx});
 } else if((mm=eff.match(/相手のベンチポケモン1匹に(\d+)ダメージ/))&&!eff.includes('にも')){
   const t=targetMon||opp.bench.slice().sort((a,b)=>hpLeft(g,1-idx,a)-hpLeft(g,1-idx,b))[0];
   if(t)dealDamage(g,1-idx,t,+mm[1],{attack:true,attacker:mon,from:idx});
 } else if(eff.includes('相手のポケモンをランダムに6回選び')){
   doDevilishHands(g,idx,mon);
 } else if(eff.includes('相手のベンチポケモンを1匹選び、バトルポケモンと入れ替える。入れ替えた場合')){
   const t=targetMon&&opp.bench.includes(targetMon)?targetMon:opp.bench[0];
   if(t&&t.tool==='クリアヴェール')log(g,'クリアヴェールでワザの効果を受けない');
   else if(t&&opp.active){const i=opp.bench.indexOf(t);const old=opp.active;
     opp.bench[i]=old;opp.active=t;old.cond=[];clearAttackEffects(old);
     t.cond=[];clearAttackEffects(t);t.movedTurn=g.turn;
     log(g,t.name+' をバトル場に引き出した');
     dealDamage(g,1-idx,t,40,{attack:true,attacker:mon,from:idx});}
 } else if(opp.active){
   dealDamage(g,1-idx,opp.active,dmg,{attack:true,attacker:mon,from:idx});
   if(eff.includes('このワザのダメージで相手のポケモンがきぜつしたなら、このポケモンにも50ダメージ')
      &&beforeActive&&!mons(opp).includes(beforeActive))
     dealDamage(g,idx,mon,50,{});
 }
 // 追加ダメージ（ベンチ）
 if((mm=eff.match(/相手のベンチポケモン1匹にも(\d+)ダメージ/))){
   const t=targetMon&&opp.bench.includes(targetMon)?targetMon:opp.bench.slice().sort((a,b)=>hpLeft(g,1-idx,a)-hpLeft(g,1-idx,b))[0];
   if(t)dealDamage(g,1-idx,t,+mm[1],{attack:true,attacker:mon,from:idx});}
 if((mm=eff.match(/相手のベンチポケモン全員にも(\d+)ダメージ/)))
   for(const t of opp.bench.slice())dealDamage(g,1-idx,t,+mm[1],{attack:true,attacker:mon,from:idx});
 if((mm=eff.match(/自分のベンチポケモン全員にも(\d+)ダメージ/)))
   for(const t of p.bench.slice())dealDamage(g,idx,t,+mm[1],{});
 // 自傷（文頭のもののみ。ラムパルドの条件付き自傷と二重にしない）
 if((mm=eff.match(/(?:^|。)このポケモンにも(\d+)ダメージ。/)))dealDamage(g,idx,mon,+mm[1],{});
 if((mm=eff.match(/このポケモンのHPを(\d+)回復/)))mon.dmg=Math.max(0,mon.dmg-+mm[1]);
 // エネルギー破棄（汎用処理のみ。個別分岐と二重にしない）
 if(eff.includes('炎エネルギーと雷エネルギーをすべてトラッシュ')){discardEnergy(g,idx,mon,99,'炎');discardEnergy(g,idx,mon,99,'雷');}
 else if(eff.includes('エネルギーをすべてトラッシュ')&&!eff.includes('水エネルギー'))
   discardEnergy(g,idx,mon,99);
 if((mm=eff.match(/このポケモンから(.+?)エネルギーを(\d+)個トラッシュ/)))discardEnergy(g,idx,mon,+mm[2],mm[1]);
 if(eff.includes('エネルギーをランダムに1個トラッシュ')&&mon.energy.length){
   const i=Math.floor(Math.random()*mon.energy.length);
   p.discardEnergy.push(mon.energy.splice(i,1)[0]);}
 if(eff.includes('次の相手の番、相手は手札からグッズを出して使えない'))opp.itemLock=true;
 // 相手バトルポケモンへのワザ効果（クリアヴェールで防がれる。きぜつして交代した先には付かない）
 const effTarget=(opp.active&&opp.active===beforeActive&&beforeActive.tool!=='クリアヴェール')?opp.active:null;
 if(eff.includes('次の相手の番、このワザを受けたポケモンはにげられない')&&effTarget){effTarget.cantRetreat=true;effTarget.cantRetreatUntil=g.turn+1;}
 if((mm=eff.match(/次の相手の番、このワザを受けたポケモンが使うワザのダメージを-(\d+)する/))&&effTarget){effTarget.debuff=+mm[1];effTarget.debuffUntil=g.turn+1;}
 if(eff.includes('次の相手の番、このワザを受けたポケモンがワザを使うとき')&&effTarget){effTarget.coinFail=true;effTarget.coinFailUntil=g.turn+1;}
 if(eff.includes('次の相手の番、このポケモンがワザのダメージを受けたとき、ワザを使ったポケモンに40ダメージ')){mon.counter=40;mon.counterUntil=g.turn+1;}
 if(eff.includes('エネルギーを2個トラッシュ。次の相手の番、このポケモンが受けるワザのダメージを-30する')){discardEnergy(g,idx,mon,2);mon.dmgRed=30;mon.dmgRedUntil=g.turn+1;}
 // 状態異常（addCond側でクリアヴェール/オーガポン/ザングース/上書きを処理）
 if(effTarget){
  if(eff.includes('どくとねむり')){addCond(g,1-idx,effTarget,'どく');addCond(g,1-idx,effTarget,'ねむり');}
  else if(eff.includes('をどくにする'))addCond(g,1-idx,effTarget,'どく');
  if(eff.includes('をねむりにする')&&!eff.includes('どくとねむり'))addCond(g,1-idx,effTarget,'ねむり');
  if(eff.includes('やけどとこんらん')){addCond(g,1-idx,effTarget,'やけど');addCond(g,1-idx,effTarget,'こんらん');}
  if(eff.includes('スタジアムが出ているなら、相手のバトルポケモンをやけどにする')&&g.stadium)addCond(g,1-idx,effTarget,'やけど');
  if(eff.includes('コインを1回投げオモテなら、相手のバトルポケモンをマヒにする')&&coin())addCond(g,1-idx,effTarget,'マヒ');
 }
 // エネルギー加速・ドロー等
 if((mm=eff.match(/エネルギーゾーンから(.+?)エネルギーを1個出し、ベンチ(?:の(.+?))?ポケモンにつける/))){
   const kind=mm[2]||'';
   const targets=p.bench.filter(x=>kind==='たね'?card(x.name).stage==='たね':kind===''||hasType(x,kind));
   const t=targetMon&&targets.includes(targetMon)?targetMon:
     targets.slice().sort((a,b)=>energyNeedScore(g,idx,b,mm[1])-energyNeedScore(g,idx,a,mm[1]))[0];
   if(t){t.energy.push(mm[1]);log(g,t.name+' に'+mm[1]+'エネルギーをつけた');}}
 if(eff.includes('自分のベンチポケモンを2匹選ぶ')){
   const ts=p.bench.slice().sort((a,b)=>energyNeedScore(g,idx,b,'超')-energyNeedScore(g,idx,a,'超')).slice(0,2);
   for(const t of ts)t.energy.push('超');}
 if(eff.includes('おたがいは、それぞれ山札を1枚引く')){draw(g,p,1);draw(g,opp,1);}
 if(eff.includes('自分の山札を1枚引く'))draw(g,p,1);
 if(eff.includes('自分の山札を上から1枚トラッシュ')&&p.deck.length)p.discard.push(p.deck.pop());
 if(eff.includes('自分の山札から無色ポケモンをランダムに1枚')){
   if(p.hand.length<10){const cands=p.deck.filter(c=>isPoke(c)&&hasType(c,'無色')&&!isFossil(c));
     if(cands.length){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);p.hand.push(c);shuffle(p.deck);}}}
 if(eff.includes('自分の山札からこのポケモンから進化するカードをランダムに1枚')){
   const cands=p.deck.filter(c=>isPoke(c)&&card(c).evolvesFrom===baseName(mon.name));
   if(cands.length&&p.active===mon){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);evolveMon(g,idx,mon,c);shuffle(p.deck);}}
 if(eff.includes('相手の手札のオモテをすべて見て、その中からサポートを1枚選び、トラッシュ')){
   const sups=[...new Set(opp.hand.filter(c=>card(c).kind==='サポート'))];
   const trashSup=c=>{const i=opp.hand.indexOf(c);if(i>=0){opp.hand.splice(i,1);opp.discard.push(c);log(g,'相手の '+c+' をトラッシュした');}};
   if(sups.length&&idx===0&&!g._aiVsAi){
     const ask=()=>{
       g.pending={kind:'choice',player:0,prompt:'トラッシュするサポートを選んでください',
         options:sups.map(c=>({label:c,apply:()=>trashSup(c)}))};
       g._afterPending=()=>finishAttack(g,idx);};
     checkKO(g);
     if(g.pending){g._afterPending=ask;return;} // 昇格選択が先
     ask();return;
   }else if(sups.length){
     const rank=['博士の研究','モノマネむすめ','マーズ','アカギ','ナツメ','セレナの選択','若手調査員','イリマ'];
     trashSup(sups.slice().sort((a,b)=>(rank.indexOf(a)<0?99:rank.indexOf(a))-(rank.indexOf(b)<0?99:rank.indexOf(b)))[0]);}}
 if(eff.includes('このワザを2回連続で使う')){
   const second=()=>{
     if(g.winner===null&&p.active===mon&&opp.active)
       dealDamage(g,1-idx,opp.active,40,{attack:true,attacker:mon,from:idx});
     finishAttack(g,idx);};
   checkKO(g);
   if(g.pending){g._afterPending=second;return;}
   second();return;}
 finishAttack(g,idx);
}
function evolveMon(g,idx,mon,newName){
 const old=mon.name;mon.stack.push(old);mon.name=newName;mon.evolvedTurn=g.turn;mon.cond=[];
 clearAttackEffects(mon);
 log(g,old+' → '+newName+' に進化');
 const pl=g.ps[idx];
 // 任意の進化時特性（ゲコガシラ複製・リザード加速）
 if(newName==='ゲコガシラ'&&pl.bench.length<3&&(idx===0&&!g._aiVsAi||pl.deck.includes('ゲコガシラ'))){
  const doCopy=()=>{const i=pl.deck.indexOf('ゲコガシラ');if(i<0||pl.bench.length>=3)return;
   pl.deck.splice(i,1);pl.bench.push(newMon('ゲコガシラ',g.turn));shuffle(pl.deck);log(g,'ゲコガシラをベンチに出した');};
  if(idx===0&&!g._aiVsAi&&!g.pending)
   g.pending={kind:'choice',player:0,prompt:'ゲコガシラの特性で山札からゲコガシラをベンチに出しますか？',
     options:[{label:'出す',apply:doCopy},{label:'出さない',apply:()=>{}}]};
  else if(!(pl.bench.length===2&&pl.hand.some(c=>c==='ミライドンex'||c==='コライドンex')))doCopy();
 }
 if(newName==='リザード'&&pl.active&&hasType(pl.active,'炎')){
  const doAccel=()=>{pl.active.energy.push('炎');log(g,pl.active.name+' に炎エネルギーをつけた');};
  if(idx===0&&!g._aiVsAi&&!g.pending)
   g.pending={kind:'choice',player:0,prompt:'リザードの特性でバトル場の炎ポケモンに炎エネルギーをつけますか？',
     options:[{label:'つける',apply:doAccel},{label:'つけない',apply:()=>{}}]};
  else if(energyNeedScore(g,idx,pl.active,'炎')>-20)doAccel();
 }
 checkKO(g);
}
function canEvolve(g,idx,mon){
 const p=g.ps[idx];
 if(mon.evolvedTurn===g.turn)return false;
 // イーブイ「ブーストしんか」: バトル場なら最初の番・出した番でも進化できる
 if(mon.name==='イーブイ'&&p.active===mon)return true;
 if(p.turns<=1)return false;
 if(mon.played===g.turn)return false;
 return true;
}
function searchRandom(g,p,filter,n){
 let got=0;for(let i=0;i<n;i++){if(p.hand.length>=10)break; // 入らない分は山札に残る
  const cands=p.deck.filter(filter);if(!cands.length)break;
  const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);p.hand.push(c);got++;}
 shuffle(p.deck);return got;}
function switchActive(g,idx,benchMon){
 const p=g.ps[idx];const i=p.bench.indexOf(benchMon);if(i<0)return;
 const old=p.active;p.active=benchMon;
 if(old){p.bench[i]=old;old.cond=[];clearAttackEffects(old);}else p.bench.splice(i,1);
 benchMon.cond=[];clearAttackEffects(benchMon);benchMon.movedTurn=g.turn;
 log(g,benchMon.name+' をバトル場に出した');}

function cardKeepScore(g,idx,c){
 const p=g.ps[idx];
 if(isPoke(c)){
  if(mons(p).some(m=>card(c).evolvesFrom===baseName(m.name)))return 80;
  if(card(c).stage==='たね'&&p.bench.length<3)return 50;
  if(isEx(c))return 45;
  return 30;
 }
 const kind=card(c).kind;
 if(kind==='サポート')return 60;
 if(kind==='スタジアム')return 35;
 return 40;
}
function useTrainer(g,idx,name,target){
 const p=g.ps[idx],opp=g.ps[1-idx];
 log(g,(idx===0?'あなた':'相手')+'は '+name+' を使った');
 switch(name){
  case '博士の研究': draw(g,p,2);break;
  case 'モンスターボール': searchRandom(g,p,c=>isBasicPoke(c),1);break;
  case 'カナリィ': searchRandom(g,p,c=>isBasicPoke(c)&&hasType(c,'雷'),2);break;
  case 'シトロン': searchRandom(g,p,c=>['レアコイル','エレザード','シトロンのリュック'].includes(c),2);break;
  case 'ハルカ': {const got=searchRandom(g,p,c=>isPoke(c)&&!isFossil(c),2);
    const returnOne=()=>{
      const pokes=[...new Set(p.hand.filter(c=>isPoke(c)&&!isFossil(c)))];if(!pokes.length)return;
      if(idx===0&&!g._aiVsAi){
        g.pending={kind:'choice',player:0,prompt:'山札にもどすポケモンを選んでください',
          options:pokes.map(c=>({label:c,apply:()=>{p.hand.splice(p.hand.indexOf(c),1);p.deck.push(c);shuffle(p.deck);}}))};
      }else{
        const c=pokes.slice().sort((a,b)=>cardKeepScore(g,idx,a)-cardKeepScore(g,idx,b))[0];
        p.hand.splice(p.hand.indexOf(c),1);p.deck.push(c);shuffle(p.deck);}};
    if(got===2&&idx===0&&!g._aiVsAi){returnOne();
      const first=g.pending;g._afterPending=()=>{returnOne();};
    }else for(let i=0;i<got;i++)returnOne();
    break;}
  case 'ルチア': searchRandom(g,p,c=>isBasicPoke(c)&&card(c).hp<=50,2);break;
  case 'モノマネむすめ': {const n=opp.hand.length;p.deck.push(...p.hand);p.hand=[];shuffle(p.deck);draw(g,p,n);break;}
  case 'マーズ': {const n=Math.max(0,3-opp.points);opp.deck.push(...opp.hand);opp.hand=[];shuffle(opp.deck);draw(g,opp,n);break;}
  case 'レッドカード': opp.deck.push(...opp.hand);opp.hand=[];shuffle(opp.deck);draw(g,opp,3);break;
  case 'セレナの選択': {const top=p.deck.slice(-3);if(!top.length)break;
    if(idx===0&&!g._aiVsAi){g.pending={kind:'choice',player:0,prompt:'手札に加えるカードを選んでください',
      options:top.map(c=>({label:c,apply:()=>{if(p.hand.length<10){p.deck.splice(p.deck.indexOf(c),1);p.hand.push(c);}shuffle(p.deck);}}))};}
    else{const c=top.slice().sort((a,b)=>cardKeepScore(g,idx,b)-cardKeepScore(g,idx,a))[0];
      if(c&&p.hand.length<10){p.deck.splice(p.deck.indexOf(c),1);p.hand.push(c);shuffle(p.deck);}}
    break;}
  case 'アカギ': case 'グリーンの挑発': {const t=target||opp.bench[0];if(t)switchActive(g,1-idx,t);break;}
  case 'ナツメ': case 'むしよけスプレー': {
    if(opp.bench.length){if(1-idx===0&&!g._aiVsAi){g.pending={kind:'promote2',player:0,prompt:'バトル場に出すポケモンを選んでください',
      options:opp.bench.map(m=>({label:m.name,apply:()=>switchActive(g,0,m)}))};}
     else switchActive(g,1-idx,opp.bench.slice().sort((a,b)=>promoteScore(g,1-idx,b)-promoteScore(g,1-idx,a))[0]);}break;}
  case 'サカキ': p.flags.sakaki=true;break;
  case 'コルニ': p.flags.korni=true;break;
  case 'カンナ': p.flags.kanna=true;break;
  case 'シトロンのリュック': p.flags.backpack=true;break;
  case '若手調査員': p.flags.youngster=true;break;
  case 'スピーダー': p.flags.speeder=true;break;
  case 'エリカ': if(target){const h=Math.min(50,target.dmg);target.dmg-=h;log(g,target.name+' のHPを '+h+' 回復した');}break;
  case 'リーリエ': if(target){const h=Math.min(60,target.dmg);target.dmg-=h;log(g,target.name+' のHPを '+h+' 回復した');}break;
  case 'ポケモンセンターのお姉さん': if(target){const h=Math.min(30,target.dmg);target.dmg-=h;target.cond=[];log(g,target.name+' のHPを '+h+' 回復し、特殊状態が治った');}break;
  case '当たりつきアイス': {const healed=p.active&&p.active.dmg>0;
    if(healed)p.active.dmg=Math.max(0,p.active.dmg-20);
    // 実際に回復した場合のみコインを投げる
    if(healed&&coin()&&p.hand.length<10){p.hand.push('当たりつきアイス');g._keepCard=true;}break;}
  case 'イリマ': {const t=target;if(t){const wasActive=p.active===t;
    if(wasActive)p.active=null;else p.bench=p.bench.filter(m=>m!==t);
    // 手札上限を超える対象は選べない（trainerTargetsで除外済み）ので全て手札へ
    p.hand.push(t.name,...t.stack);if(t.tool)p.discard.push(t.tool);
    p.discardEnergy.push(...t.energy);checkKO(g);}break;}
  case 'フトゥー博士': {const t=target;if(t){const wasActive=p.active===t;
    if(wasActive)p.active=null;else p.bench=p.bench.filter(m=>m!==t);
    p.deck.push(t.name,...t.stack);if(t.tool)p.discard.push(t.tool);p.discardEnergy.push(...t.energy);
    shuffle(p.deck);checkKO(g);}break;}
  case 'ふしぎなアメ': {if(target&&target.mon&&target.card){
    const i=p.hand.indexOf(target.card);if(i>=0)p.hand.splice(i,1);
    evolveMon(g,idx,target.mon,target.card);}break;}
  case 'そうじゅくエキス': {const t=target;if(t){const cands=p.deck.filter(c=>isPoke(c)&&hasType(c,'草')&&card(c).evolvesFrom===baseName(t.name));
    if(cands.length){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);evolveMon(g,idx,t,c);shuffle(p.deck);}}break;}
  case 'ミクリ': {const t=target;if(t){const cands=p.deck.filter(c=>isPoke(c)&&hasType(c,'水')&&card(c).evolvesFrom===baseName(t.name));
    if(cands.length){const c=pick(cands);p.deck.splice(p.deck.indexOf(c),1);evolveMon(g,idx,t,c);shuffle(p.deck);}}break;}
  case 'フィールドブロアー': {if(target==='stadium'){if(g.stadium){g.ps[g.stadium.owner].discard.push(g.stadium.name);g.stadium=null;}}
    else if(target&&target.tool){const owner=mons(p).includes(target)?idx:1-idx;
      g.ps[owner].discard.push(target.tool);target.tool=null;}break;}
  case 'エレキジェネレーター': if(coin()){const t=(target&&p.bench.includes(target))?target:
      p.bench.filter(m=>hasType(m,'雷')).sort((a,b)=>energyNeedScore(g,idx,b,'雷')-energyNeedScore(g,idx,a,'雷'))[0];
    if(t)t.energy.push('雷');}break;
  case 'フレイムパッチ': if(p.active&&hasType(p.active,'炎')&&p.discardEnergy.includes('炎')){
    p.discardEnergy.splice(p.discardEnergy.indexOf('炎'),1);p.active.energy.push('炎');}break;
  case 'ぎんいろのはね': {const lugia=(p.active&&baseName(p.active.name)==='ルギアex')?p.active:null;
    if(lugia){let n=0;while(n<2&&p.discardEnergy.includes('水')){p.discardEnergy.splice(p.discardEnergy.indexOf('水'),1);lugia.energy.push('水');n++;}}break;}
  case 'エレメンタルつけかえ': {if(p.active){
    // バトルポケモンが必要とする色を優先し、ベンチの余剰から剥がす
    let best=null;
    for(const m of p.bench)for(const e of m.energy){if(!['炎','水','雷'].includes(e))continue;
      const sc=energyNeedScore(g,idx,p.active,e)-energyNeedScore(g,idx,m,e);
      if(!best||sc>best.sc)best={m,e,sc};}
    if(best){p.active.energy.push(best.m.energy.splice(best.m.energy.indexOf(best.e),1)[0]);}}break;}
  case 'チリ': {const t=(target&&mons(p).includes(target))?target:
      mons(p).filter(m=>['ナマズン','パルデアドオー'].includes(baseName(m.name)))
        .sort((a,b)=>energyNeedScore(g,idx,b,'闘')-energyNeedScore(g,idx,a,'闘'))[0];
    if(t)t.energy.push('闘','闘');break;}
  case 'ミツル': {const t=(target&&mons(p).includes(target))?target:
      mons(p).filter(m=>card(m.name).stage==='2進化')
        .sort((a,b)=>energyNeedScore(g,idx,b,'無色')-energyNeedScore(g,idx,a,'無色'))[0];
    if(t)t.energy.push('無色');break;}
  case 'オーリム博士': {const t=(target&&mons(p).includes(target))?target:
      mons(p).filter(m=>['ウガツホムラ','ハバタクカミ','コライドンex'].includes(baseName(m.name)))
        .sort((a,b)=>energyNeedScore(g,idx,b,null)-energyNeedScore(g,idx,a,null))[0];
    if(t){const types=[...new Set(p.discardEnergy)].slice(0,3);
     for(const ty of types){p.discardEnergy.splice(p.discardEnergy.indexOf(ty),1);t.energy.push(ty);}}break;}
  default: break;
 }
 checkKO(g);
}
const FUTURE=['ミライドンex','テツノブジン','テツノカイナ','テツノツツミ','テツノワダチ','テツノドクガ','テツノイバラ','テツノカシラ','テツノイサハ'];
const ANCIENT=['ウガツホムラ','ハバタクカミ','コライドンex'];
function trainerTargets(g,idx,name){
 const p=g.ps[idx],opp=g.ps[1-idx];
 switch(name){
  case 'アカギ': return opp.bench.filter(m=>m.dmg>0);
  case 'グリーンの挑発': return mons(p).some(m=>['フシギバナ','リザードン','カメックス','ピジョット'].includes(baseName(m.name)))?opp.bench:[];
  case 'ナツメ': return opp.bench.length&&opp.active?[opp.active]:[];
  case 'むしよけスプレー': return (opp.active&&card(opp.active.name).stage==='たね'&&opp.bench.length)?[opp.active]:[];
  case 'エリカ': return mons(p).filter(m=>hasType(m,'草')&&m.dmg>0);
  case 'リーリエ': return mons(p).filter(m=>card(m.name).stage==='2進化'&&m.dmg>0);
  case 'ポケモンセンターのお姉さん': return mons(p).filter(m=>m.dmg>0||m.cond.length);
  // イリマ: 使用で手札が1枚減り、進化の土台込みで戻る枚数が増える。
  // 手札上限10を超える対象は選べない（対象が無ければ使用不可になる）。
  case 'イリマ': return mons(p).filter(m=>hasType(m,'無色')&&m.dmg>0&&
    p.hand.length-1+(1+m.stack.length)<=10);
  case 'フトゥー博士': return mons(p).filter(m=>FUTURE.includes(baseName(m.name)));
  case 'そうじゅくエキス': return mons(p).filter(m=>hasType(m,'草')&&canEvolve(g,idx,m));
  case 'ミクリ': return mons(p).filter(m=>hasType(m,'水')&&maxHp(g,idx,m)<=50);
  case 'フィールドブロアー': {const list=mons(p).concat(mons(opp)).filter(m=>m.tool);if(g.stadium)list.push('stadium');return list;}
  case 'チリ': return mons(p).filter(m=>['ナマズン','パルデアドオー'].includes(baseName(m.name)));
  case 'ミツル': return mons(p).filter(m=>card(m.name).stage==='2進化');
  case 'オーリム博士': return p.discardEnergy.length?mons(p).filter(m=>ANCIENT.includes(baseName(m.name))):[];
  case 'エレキジェネレーター': return p.bench.filter(m=>hasType(m,'雷'));
  default: return [null];
 }
}
function trainerUsable(g,idx,name){
 const p=g.ps[idx],opp=g.ps[1-idx];const kind=card(name).kind;
 if(kind==='サポート'&&p.usedSupporter)return false;
 if(kind==='グッズ'&&p.itemLock)return false;
 const deckHas=f=>p.deck.some(f);
 switch(name){
  case '博士の研究': case 'セレナの選択': return p.deck.length>0;
  // サーチ系は山札に対象がいなくても空打ちできる（山札1枚以上が条件、0枚では不可）。
  // AIの空打ちはモノマネケア条件を満たす時だけ有用と評価する（aiEmptySearchCareEval）。
  case 'モンスターボール': case 'カナリィ': case 'シトロン':
  case 'ルチア': case 'ハルカ': return p.deck.length>0;
  // 当たりつきアイス: 回数制限なし（手札に戻れば何回でも使える）。ダメージ条件のみ。
  case '当たりつきアイス': return !!(p.active&&p.active.dmg>0);
  case 'フレイムパッチ': return !!(p.active&&hasType(p.active,'炎')&&p.discardEnergy.includes('炎'));
  case 'ぎんいろのはね': return !!(p.active&&baseName(p.active.name)==='ルギアex'&&p.discardEnergy.filter(e=>e==='水').length>=2);
  case 'エレメンタルつけかえ': return !!(p.active&&p.bench.some(m=>m.energy.some(e=>['炎','水','雷'].includes(e))));
  // スピーダー: ベンチが無い／にげるコスト0でも空打ちできる（バトルポケモンがいれば可）。
  // AIが無駄打ちしないよう、AI側の有用判定（aiTrainerUseful）は従来どおり厳しめ。
  case 'スピーダー': return !!p.active;
  case 'アカギ': case 'グリーンの挑発': case 'ナツメ': case 'むしよけスプレー':
  case 'エリカ': case 'リーリエ': case 'ポケモンセンターのお姉さん':
  case 'イリマ': case 'フトゥー博士':
  case 'フィールドブロアー': case 'チリ': case 'ミツル': case 'オーリム博士':
  case 'エレキジェネレーター':
    return trainerTargets(g,idx,name).length>0;
  case 'そうじゅくエキス': case 'ミクリ':
    return p.deck.length>0&&trainerTargets(g,idx,name).length>0;
  default: return true;
 }
}

function useAbility(g,idx,mon,target){
 const p=g.ps[idx],opp=g.ps[1-idx];mon.abilityUsed=g.turn;
 log(g,mon.name+' の特性 '+(card(mon.name).ability||''));
 switch(mon.name){
  case 'ゲッコウガ': if(target)dealDamage(g,1-idx,target,20,{ability:true,from:idx});break;
  case 'モルフォン': for(const t of mons(opp).slice())if(t.dmg>0)dealDamage(g,1-idx,t,10,{ability:true,from:idx});break;
  case 'イエッサンex': if(p.active&&p.active.dmg>0){const h=Math.min(20,p.active.dmg);p.active.dmg-=h;log(g,p.active.name+' のHPを '+h+' 回復した');}break;
  case 'ピジョット': draw(g,p,1);break;
  case 'カメックス': mon.energy.push('水');break;
  case 'レアコイル': mon.energy.push('雷');break;
  case 'サザンドラ': mon.energy.push('悪','悪');dealDamage(g,idx,mon,30,{});break;
  case 'セグレイブ': if(p.active&&hasType(p.active,'水'))p.active.energy.push('水');break;
  case 'パーモット': if(p.active&&hasType(p.active,'雷'))p.active.energy.push('雷');break;
  case 'ハクリュー': if(p.active&&hasType(p.active,'ドラゴン')&&p.discardEnergy.length){
    const types=[...new Set(p.discardEnergy)];
    const ty=types.sort((a,b)=>energyNeedScore(g,idx,p.active,b)-energyNeedScore(g,idx,p.active,a))[0];
    p.discardEnergy.splice(p.discardEnergy.indexOf(ty),1);p.active.energy.push(ty);}break;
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
  else if(mon.name==='ゲッコウガex'){if(p.active&&hasType(p.active,'水'))for(const t of p.bench)out.push({type:'ability',mon,target:t,label:'特性 → '+t.name+' と入れ替え'});}
  else if(mon.name==='ハクリュー'){if(p.bench.includes(mon)&&p.active&&hasType(p.active,'ドラゴン')&&p.discardEnergy.length)out.push({type:'ability',mon,label:'特性 ドラゴンの祝福'});}
  else if(mon.name==='セグレイブ'){if(p.active&&hasType(p.active,'水'))out.push({type:'ability',mon,label:'特性 アイスメーカー'});}
  else if(mon.name==='パーモット'){if(p.active&&hasType(p.active,'雷'))out.push({type:'ability',mon,label:'特性 エレキメイキング'});}
  else out.push({type:'ability',mon,label:'特性 '+(card(mon.name).ability||mon.name)});
 }
 return out;
}
function legalActions(g,idx){
 const p=g.ps[idx],opp=g.ps[1-idx];const out=[];
 if(g.winner!==null||g.pending)return out;
 // ベンチに出す（ずがいのカセキはグッズ。グッズ封じ中は出せない）
 if(p.bench.length<3)for(const c of [...new Set(p.hand)]){
   if(isBasicPoke(c))out.push({type:'bench',card:c,label:c+' をベンチに出す'});
   else if(isFossil(c)&&!p.itemLock)out.push({type:'bench',card:c,label:c+' をベンチに出す'});}
 // 進化
 for(const c of [...new Set(p.hand)])if(isPoke(c)&&card(c).evolvesFrom)
   for(const mon of mons(p))if(baseName(mon.name)===card(c).evolvesFrom&&canEvolve(g,idx,mon))
     out.push({type:'evolve',card:c,mon,label:mon.name+' → '+c+' に進化'});
 // エネルギー付け
 if(!p.attached&&p.zone&&!(g.turn===0&&idx===g.first))
   for(const mon of mons(p))out.push({type:'attach',mon,label:p.zone+'エネルギーを '+mon.name+' につける'});
 // トレーナーズ（どうぐ・スタジアムはグッズ封じの対象外）
 for(const c of [...new Set(p.hand)]){
   if(isPoke(c))continue;const kind=card(c).kind;
   if(kind==='どうぐ'){
     for(const mon of mons(p))if(!mon.tool)out.push({type:'tool',card:c,mon,label:c+' を '+mon.name+' につける'});}
   else if(kind==='スタジアム'){if(p.usedStadium)continue;
     if(g.stadium&&g.stadium.name===c)continue;
     out.push({type:'stadium',card:c,label:'スタジアム '+c+' を出す'});}
   else if(kind==='グッズ'||kind==='サポート'){
     if(c==='ふしぎなアメ'){if(p.itemLock)continue;
       for(const mon of mons(p))if(card(mon.name).stage==='たね'&&canEvolve(g,idx,mon))
         for(const evo of [...new Set(p.hand)])if(isPoke(evo)&&candyBaseOf(evo)===baseName(mon.name))
           out.push({type:'trainer',card:c,target:{mon,card:evo},label:'ふしぎなアメ: '+mon.name+' → '+evo});
       continue;}
     if(!trainerUsable(g,idx,c))continue;
     for(const t of trainerTargets(g,idx,c))
       out.push({type:'trainer',card:c,target:t,label:c+(t&&t.name?' → '+t.name:t==='stadium'?' → スタジアム':'')+' を使う'});
   }}
 // 化石は自分の番にいつでもトラッシュできる
 for(const mon of mons(p))if(isFossil(mon.name))
   out.push({type:'fossilTrash',mon,label:mon.name+'をトラッシュする'});
 // 特性
 out.push(...abilityActions(g,idx));
 // スタジアム効果
 if(g.stadium&&!p.flags.stadiumUsed){
   if(g.stadium.name==='あまくかおる森'&&p.hand.length<10&&p.deck.length>0)
     out.push({type:'stadiumEffect',label:'あまくかおる森: 草のたねを手札に加える'});
   if(g.stadium.name==='にじいろの洞窟'&&p.zone&&!p.attached&&!(g.turn===0&&idx===g.first))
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
       if(opp.bench.length)for(const t of opp.bench)out.push({type:'attack',atk,target:t,label:'ワザ '+atk.name+' → '+t.name});
       else out.push({type:'attack',atk,label:'ワザ '+atk.name+'（ベンチなし）'});}
     else if(/相手のベンチポケモン1匹にも\d+ダメージ/.test(eff)&&opp.bench.length)
       for(const t of opp.bench)out.push({type:'attack',atk,target:t,label:'ワザ '+atk.name+'（ベンチは '+t.name+'）'});
     else if(eff.includes('相手のベンチポケモンを1匹選び、バトルポケモンと入れ替える')&&opp.bench.length)
       for(const t of opp.bench)out.push({type:'attack',atk,target:t,label:'ワザ '+atk.name+' → '+t.name+' を引き出す'});
     else out.push({type:'attack',atk,label:'ワザ '+atk.name+'（見込み'+Math.round(attackDamageCalc(g,idx,p.active,atk))+'ダメージ）'});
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
     const doAbility=()=>{
       const all=[];for(const m of mons(p)){all.push(...m.energy);m.energy=[];}
       switchActive(g,idx,mon);mon.energy.push(...all);
       log(g,action.card+' の特性で入れ替わり、エネルギーを集めた');checkKO(g);};
     if(action.useAbility===true)doAbility();
     else if(action.useAbility===undefined&&idx===0&&!g._aiVsAi)
       g.pending={kind:'choice',player:0,prompt:action.card+' の特性を使いますか？（入れ替わり、場のエネルギーをすべて集める）',
         options:[{label:'使う',apply:doAbility},{label:'使わない',apply:()=>{}}]};
   }}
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
   // スタジアム効果の使用済み（flags.stadiumUsed）はリセットしない。
   // 効果を使った後に新しいスタジアムを出しても同ターンに再使用できない。
   // 相手は自分の番の開始（startTurnのflagsリセット）で使えるようになる。
   log(g,'スタジアム '+action.card+' を出した');checkKO(g);}
 else if(action.type==='stadiumEffect'){p.flags.stadiumUsed=true;
   if(g.stadium.name==='あまくかおる森')searchRandom(g,p,c=>isBasicPoke(c)&&hasType(c,'草'),1);
   if(g.stadium.name==='にじいろの洞窟'){if(p.zone)p.discardEnergy.push(p.zone);p.zone=p.nextZone;p.nextZone=pick(p.energyTypes);log(g,'エネルギーは '+p.zone+' になった');}}
 else if(action.type==='trainer'){const kind=card(action.card).kind;
   p.hand.splice(p.hand.indexOf(action.card),1);
   if(kind==='サポート')p.usedSupporter=true;
   g._keepCard=false;useTrainer(g,idx,action.card,action.target);
   if(!g._keepCard)p.discard.push(action.card);}
 else if(action.type==='fossilTrash'){const mon=action.mon;
   if(p.active===mon)p.active=null;else p.bench=p.bench.filter(m=>m!==mon);
   p.discard.push(mon.name,...mon.stack);if(mon.tool)p.discard.push(mon.tool);
   p.discardEnergy.push(...mon.energy);mon.energy=[];
   log(g,mon.name+'をトラッシュした');checkKO(g);}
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
 p.flags={}; // 若手調査員等のフラグは自分の次の番の開始で切れる（相手の番の間だけ有効）
 for(const pl of g.ps)for(const m of mons(pl))m._koByAttack=null;
 draw(g,p,1); // 先攻1ターン目もドローする（制限はエネルギー付けのみ）
 const noEnergy=(g.turn===0&&idx===g.first);
 // 先攻1ターン目: 発生なし・予告（nextZone）は次の自分の番用に残す。
 // それ以外（後攻1ターン目含む）: 予告分が発生し、新しい予告を抽選する。
 if(!noEnergy){p.zone=p.nextZone;p.nextZone=pick(p.energyTypes);}else p.zone=null;
 log(g,'--- '+(idx===0?'あなた':'相手')+'の番（'+p.turns+'ターン目）'+(noEnergy?'エネルギーなし（先攻1ターン目）':'エネルギー: '+p.zone)+' ---');
 // ねむり回復コインはポケモンチェック（番の終わり）のみ。番の開始では振らない
}
function endTurn(g,idx){
 const p=g.ps[idx],opp=g.ps[1-idx];
 if(!p.attached&&p.zone&&!(g.turn===0&&idx===g.first))p.discardEnergy.push(p.zone);
 // 番の終わり効果（自分の番の終わりのもの）
 if(p.active&&['エンテイex','スイクンex','ライコウex'].includes(p.active.name))draw(g,p,1);
 if(p.turns===1){for(const z of mons(p))if(z.name==='ゼラオラ')z.energy.push('雷');}
 if(g.stadium&&g.stadium.name==='いやしの海辺')
   for(const m of mons(p))if(m.energy.includes('水'))m.dmg=Math.max(0,m.dmg-20);
 if(g.stadium&&g.stadium.name==='ハイキングコース')while(p.hand.length<3&&p.deck.length)draw(g,p,1);
 if(p.active&&p.active.tool==='いんちきバリ'&&hasType(p.active,'悪')&&opp.active)
   dealDamage(g,1-idx,opp.active,10,{ability:true,from:idx});
 // ダークライ「ナイトメア」: おたがいの番の終わり、ポケモンチェック前
 for(const owner of [idx,1-idx]){
   const foe=g.ps[1-owner];
   const nDark=mons(g.ps[owner]).filter(m=>m.name==='ダークライ').length;
   if(foe.active&&foe.active.cond.includes('ねむり')&&nDark)
     dealDamage(g,1-owner,foe.active,20*nDark,{ability:true,from:owner});}
 // ポケモンチェック
 // フライゴンex「Sand Slammer」: チェック時、両者の番終わり
 for(const owner of [idx,1-idx]){
   const pl=g.ps[owner];
   if(pl.active&&pl.active.name==='フライゴンex')
     for(const t of mons(g.ps[1-owner]).slice())dealDamage(g,1-owner,t,10,{ability:true,from:owner});}
 for(const owner of [idx,1-idx]){const pl=g.ps[owner];
   if(pl.active){
     if(pl.active.cond.includes('どく'))dealDamage(g,owner,pl.active,10,{});
     if(pl.active&&pl.active.cond.includes('やけど')){dealDamage(g,owner,pl.active,20,{});
       if(pl.active&&coin())pl.active.cond=pl.active.cond.filter(c=>c!=='やけど');}
     if(pl.active&&pl.active.cond.includes('ねむり')&&coin())pl.active.cond=pl.active.cond.filter(c=>c!=='ねむり');
   }}
 const cat=mons(opp).find(m=>m.name==='キャタピー');
 if(cat&&opp.active===cat&&g.winner===null){const cands=opp.deck.filter(c=>isPoke(c)&&card(c).evolvesFrom==='キャタピー');
   if(cands.length){const c=pick(cands);opp.deck.splice(opp.deck.indexOf(c),1);evolveMon(g,1-idx,cat,c);shuffle(opp.deck);}}
 // 状態リセット（期限切れのワザ効果・マヒ・グッズ封じ）
 for(const pl of g.ps)for(const m of mons(pl)){
   if(m.debuffUntil<=g.turn)m.debuff=0;
   if(m.dmgRedUntil<=g.turn)m.dmgRed=0;
   if(m.counterUntil<=g.turn)m.counter=0;
   if(m.coinFailUntil<=g.turn)m.coinFail=false;
   if(m.cantRetreatUntil<=g.turn)m.cantRetreat=false;
   m._koByAttack=null;}
 if(p.active)p.active.cond=p.active.cond.filter(c=>c!=='マヒ');
 p.itemLock=false;g.revenge[idx]=false;
 for(const m of mons(opp))if(m.tool==='ジャイアントボム'){m.tool=null;opp.discard.push('ジャイアントボム');}
 checkKO(g);
 if(g.winner!==null)return;
 if(g.pending){g._nextTurn=1-idx;return;}
 g.turn++;
 if(g.turn>=30){g.winner='draw';g._winnerLocked=true;log(g,'30ターン経過で引き分け');return;}
 startTurn(g,1-idx);
}

function stateSummary(g,idx){
 const f=(pl,owner)=>({points:pl.points,hand:owner===idx?pl.hand.slice():pl.hand.length,deck:pl.deck.length,
   active:pl.active?{name:pl.active.name,hpLeft:hpLeft(g,owner,pl.active),energy:pl.active.energy.slice(),cond:pl.active.cond.slice(),tool:pl.active.tool}:null,
   bench:pl.bench.map(m=>({name:m.name,hpLeft:hpLeft(g,owner,m),energy:m.energy.slice(),cond:m.cond.slice(),tool:m.tool}))});
 return {turn:g.turn,current:g.current,stadium:g.stadium?g.stadium.name:null,self:f(g.ps[idx],idx),opp:f(g.ps[1-idx],1-idx)};
}

/* AI: 既存シミュレーションの原則を簡略化した貪欲判断 */
function condImmune(g,owner,mon){
 return mon.name==='ザングース'||mon.tool==='クリアヴェール'||
  (mons(g.ps[owner]).some(m=>m.name==='オーガポンみどりのめんex')&&mon.energy.length>0);}
function attackScore(g,idx,a){
 const p=g.ps[idx],opp=g.ps[1-idx],mon=p.active,atk=a.atk,eff=atk.effect||'';
 if(!mon)return -999;
 if(eff.includes('この番にこのポケモンがベンチからバトル場に出ていないなら、このワザは失敗')&&mon.movedTurn!==g.turn)return -999;
 let dmg,score;
 const snipe=eff.match(/相手のベンチポケモン1匹に(\d+)ダメージ/);
 if(eff.includes('相手のポケモン1匹に130ダメージ')){
   const t=a.target||opp.active;dmg=t?130+attackBonus(g,idx,mon,t):0;score=dmg;
   if(t&&dmg>=hpLeft(g,1-idx,t))score+=600+(card(t.name).points||1)*100;
 }else if(snipe&&!eff.includes('にも')){
   const t=a.target;dmg=t?+snipe[1]+attackBonus(g,idx,mon,t):0;score=dmg;
   if(t&&dmg>=hpLeft(g,1-idx,t))score+=600+(card(t.name).points||1)*100;
 }else if(eff.includes('相手のポケモンをランダムに6回選び')){
   dmg=0;score=90; // 期待総量120の分散を割り引く
 }else if(eff.includes('相手のベンチポケモンを1匹選び、バトルポケモンと入れ替える')){
   const t=a.target;if(!t||t.tool==='クリアヴェール')return -999;
   dmg=40+(weaknessOf(t)&&typesOf(mon).includes(weaknessOf(t))?20:0)+(p.flags.sakaki?10:0);
   score=dmg+15;
   if(dmg>=hpLeft(g,1-idx,t))score+=600+(card(t.name).points||1)*100;
 }else{
   dmg=attackDamageCalc(g,idx,mon,atk);score=dmg;
   if(opp.active&&dmg>0&&dmg>=hpLeft(g,1-idx,opp.active))score+=1000+(card(opp.active.name).points||1)*100;
 }
 let mm;
 if((mm=eff.match(/相手のベンチポケモン1匹にも(\d+)ダメージ/))){
   const t=a.target&&opp.bench.includes(a.target)?a.target:opp.bench[0];
   if(t){score+=+mm[1]*0.7;if(+mm[1]>=hpLeft(g,1-idx,t))score+=400;
    // v19: 進化直前のたねを優先して削る
    if(card(t.name).stage==='たね'&&t.played<g.turn)score+=18;}}
 if((mm=eff.match(/相手のベンチポケモン全員にも(\d+)ダメージ/)))score+=+mm[1]*opp.bench.length*0.7;
 // 0ダメージでも採用目的のあるワザを評価する
 if((mm=eff.match(/エネルギーゾーンから(.+?)エネルギーを1個出し、ベンチ(?:の(.+?))?ポケモンにつける/))){
   const kind=mm[2]||'';
   const targets=p.bench.filter(x=>kind==='たね'?card(x.name).stage==='たね':kind===''||hasType(x,kind));
   score+=targets.length?55:-80;}
 if(eff.includes('自分のベンチポケモンを2匹選ぶ'))score+=p.bench.length?35*Math.min(2,p.bench.length):-80;
 if(eff.includes('おたがいは、それぞれ山札を1枚引く'))score+=(p.deck.length&&p.hand.length<10)?22:-40;
 else if(eff.includes('自分の山札を1枚引く'))score+=(p.deck.length&&p.hand.length<10)?38:-40;
 if(eff.includes('自分の山札から無色ポケモンをランダムに1枚'))
   score+=(p.hand.length<10&&p.deck.some(c=>isPoke(c)&&hasType(c,'無色')&&!isFossil(c)))?42:-60;
 if(eff.includes('自分の山札からこのポケモンから進化するカードをランダムに1枚'))
   score+=p.deck.some(c=>isPoke(c)&&card(c).evolvesFrom===baseName(mon.name))?65:-60;
 if(opp.active&&!condImmune(g,1-idx,opp.active)){
   if(eff.includes('をねむりにする')&&!opp.active.cond.includes('ねむり'))score+=35;
   if(eff.includes('をどくにする')&&!opp.active.cond.includes('どく'))score+=30;
   if(eff.includes('やけどとこんらん'))score+=35;
   if(eff.includes('マヒにする'))score+=18;
 }
 if(eff.includes('グッズを出して使えない'))score+=24; // v19: 相手手札は覗かない
 if(eff.match(/ワザのダメージを-\d+する/))score+=26;
 if(eff.includes('にげられない'))score+=14;
 if(eff.includes('ワザを使うとき')&&eff.includes('コイン'))score+=24;
 if(eff.includes('ワザを使ったポケモンに40ダメージ'))score+=14;
 if(eff.includes('受けるワザのダメージを-30する'))score+=20;
 if((mm=eff.match(/このポケモンのHPを(\d+)回復/)))score+=Math.min(mon.dmg,+mm[1])*0.7;
 if(eff.includes('サポートを1枚選び、トラッシュ'))
   score+=Math.min(30,opp.hand.length*6); // v19: 手札枚数から推定
 // 自傷・エネルギー破棄・反撃のリスク
 if((mm=eff.match(/(?:^|。)このポケモンにも(\d+)ダメージ。/)))score-=+mm[1]*0.6;
 if(eff.includes('きぜつしたなら、このポケモンにも50ダメージ')&&opp.active&&dmg>=hpLeft(g,1-idx,opp.active))score-=30;
 if(eff.includes('エネルギーをすべてトラッシュ'))score-=28;
 else if((mm=eff.match(/エネルギーを(\d+)個トラッシュ/)))score-=12*+mm[1];
 if(opp.active&&opp.active.tool==='ゴツゴツメット'&&dmg>0)score-=18;
 if(opp.active&&opp.active.tool==='ジャイアントボム'&&dmg>=120)score-=55;
 if(mon.cond.includes('こんらん'))score*=0.55;
 if(mon.coinFail)score*=0.5;
 return score;
}
function bestAttackScore(g,idx,mon){
 if(!mon||mon.cond.includes('ねむり')||mon.cond.includes('マヒ'))return -999;
 const saved=g.ps[idx].active;g.ps[idx].active=mon;
 let best=-999;
 for(const atk of card(mon.name).attacks)if(canPay(mon,atk.cost)){
   const eff=atk.effect||'';
   if(/相手のベンチポケモン1匹に\d+ダメージ/.test(eff)&&!eff.includes('にも')){
     for(const t of g.ps[1-idx].bench)best=Math.max(best,attackScore(g,idx,{atk,target:t}));}
   else if(eff.includes('相手のポケモン1匹に130ダメージ')){
     for(const t of mons(g.ps[1-idx]))best=Math.max(best,attackScore(g,idx,{atk,target:t}));}
   else if(eff.includes('相手のベンチポケモンを1匹選び')){
     for(const t of g.ps[1-idx].bench)best=Math.max(best,attackScore(g,idx,{atk,target:t}));}
   else best=Math.max(best,attackScore(g,idx,{atk}));
 }
 g.ps[idx].active=saved;return best;
}
function oppThreat(g,idx){
 const opp=g.ps[1-idx];if(!opp.active)return 0;
 let best=0;
 // v19: 次番に付くのは予告済みエネルギー（nextZone）だけ
 const added=opp.nextZone&&g.current===idx;
 if(added)opp.active.energy.push(opp.nextZone);
 for(const atk of card(opp.active.name).attacks)if(canPay(opp.active,atk.cost))
   best=Math.max(best,attackDamageCalc(g,1-idx,opp.active,atk));
 if(added)opp.active.energy.pop();
 return best;
}
/* 空打ち（対象なしサーチ）のモノマネケア評価。
   手札を1枚減らすと、相手のモノマネむすめで引かれる枚数が1枚減る。
   山札のたねが全部出ていることも相手に知らせずに手札だけ減らせる。
   相手デッキは公開情報（エネルギー種類・場・トラッシュ）から環境50種を絞り込み、
   モノマネむすめが残っていそうかを推定する（相手の手札・山札は覗かない）。 */
const AI_SEARCH_CARDS=['モンスターボール','カナリィ','シトロン','ルチア','ハルカ','そうじゅくエキス','ミクリ'];
function aiSearchHasTarget(g,idx,a){
 const p=g.ps[idx],deckHas=f=>p.deck.some(f);
 switch(a.card){
  case 'モンスターボール': return deckHas(c=>isBasicPoke(c));
  case 'カナリィ': return deckHas(c=>isBasicPoke(c)&&hasType(c,'雷'));
  case 'シトロン': return deckHas(c=>['レアコイル','エレザード','シトロンのリュック'].includes(c));
  case 'ルチア': return deckHas(c=>isBasicPoke(c)&&card(c).hp<=50);
  case 'ハルカ': return deckHas(c=>isPoke(c)&&!isFossil(c));
  case 'そうじゅくエキス': return !!(a.target&&deckHas(c=>isPoke(c)&&hasType(c,'草')&&card(c).evolvesFrom===baseName(a.target.name)));
  case 'ミクリ': return !!(a.target&&deckHas(c=>isPoke(c)&&hasType(c,'水')&&card(c).evolvesFrom===baseName(a.target.name)));
  default: return true;
 }
}
const AI_MONOMANE_CACHE={};
function aiOppMonomaneLikelihood(g,idx){
 const opp=g.ps[1-idx];
 const discarded=opp.discard.filter(c=>c==='モノマネむすめ').length;
 if(discarded>=2)return 0;
 if(!DATA||!DATA.decks||!DATA.decks.length)return 0.5;
 // 公開情報で見えているカード（場・進化の土台・どうぐ・トラッシュ・自分のスタジアム）
 const seen={};
 const addSeen=c=>{if(c)seen[c]=(seen[c]||0)+1;};
 for(const m of mons(opp)){addSeen(m.name);for(const c of m.stack)addSeen(c);addSeen(m.tool);}
 for(const c of opp.discard)addSeen(c);
 if(g.stadium&&g.stadium.owner===1-idx)addSeen(g.stadium.name);
 const energyKey=a=>[...a].sort().join('/');
 const cacheKey=energyKey(opp.energyTypes)+'|'+
   Object.entries(seen).sort().map(([c,n])=>c+'x'+n).join(',');
 if(cacheKey in AI_MONOMANE_CACHE)return AI_MONOMANE_CACHE[cacheKey];
 const consistent=DATA.decks.filter(d=>
   energyKey(d.energy)===energyKey(opp.energyTypes)&&
   Object.entries(seen).every(([c,n])=>(d.cards[c]||0)>=n));
 const pool=consistent.length?consistent:DATA.decks;
 const remaining=pool.filter(d=>(d.cards['モノマネむすめ']||0)>discarded).length;
 return AI_MONOMANE_CACHE[cacheKey]=remaining/pool.length;
}
function aiEmptySearchCareEval(g,idx,a){
 // 対象がいる通常サーチはここでは扱わない
 if(!AI_SEARCH_CARDS.includes(a.card)||aiSearchHasTarget(g,idx,a))return null;
 const p=g.ps[idx],opp=g.ps[1-idx];
 const isSupport=card(a.card).kind==='サポート';
 const hand=p.hand.length,diff=hand-opp.hand.length;
 const likelihood=aiOppMonomaneLikelihood(g,idx);
 // グッズは機会費用が小さいので手札6枚から。サポートは1ターン1枚の
 // 機会費用があるので、手札7枚以上かつ相手より3枚以上多い時だけ慎重に。
 const useful=isSupport
   ? hand>=7&&diff>=3&&likelihood>0.4
   : hand>=6&&diff>=2&&likelihood>0.25;
 if(!useful)return {score:-999,useful:false,
   reason:'サーチ対象が山札にないので温存（手札'+hand+'枚ではモノマネケアの価値が小さい）'};
 const score=isSupport?24+Math.min(10,(hand-7)*3+diff)
                        :34+Math.min(18,(hand-6)*4+diff*2);
 return {score,useful:true,
   reason:'モノマネケアで手札を減らす（空打ち、手札'+hand+'枚→'+(hand-1)+'枚）'};
}
// 効果が発揮されないトレーナーズは使わない（手札の浪費防止）
function aiTrainerUseful(g,idx,a){
 const p=g.ps[idx],opp=g.ps[1-idx],name=a.card;
 const deckHas=f=>p.deck.some(f);
 switch(name){
  case '当たりつきアイス': return !!(p.active&&p.active.dmg>=20);
  case '博士の研究': case 'セレナの選択': return p.deck.length>0&&p.hand.length<10;
  case 'モンスターボール': return p.hand.length<10&&deckHas(c=>isBasicPoke(c));
  case 'カナリィ': return p.hand.length<10&&deckHas(c=>isBasicPoke(c)&&hasType(c,'雷'));
  case 'シトロン': return p.hand.length<10&&deckHas(c=>['レアコイル','エレザード','シトロンのリュック'].includes(c));
  case 'ルチア': return p.hand.length<10&&deckHas(c=>isBasicPoke(c)&&card(c).hp<=50);
  case 'ハルカ': return p.hand.length<10&&deckHas(c=>isPoke(c)&&!isFossil(c));
  case 'モノマネむすめ': return opp.hand.length>p.hand.length;
  case 'マーズ': return opp.hand.length>=5||
    (opp.hand.length>Math.max(0,3-opp.points)&&
     p.bench.some(m=>m.dmg>0&&opp.points+(card(m.name).points||1)>=3));
  case 'レッドカード': return opp.hand.length>=4;
  case 'エレキジェネレーター': return !!(a.target&&energyNeedScore(g,idx,a.target,'雷')>0);
  case 'フレイムパッチ': return !!(p.active&&hasType(p.active,'炎')&&p.discardEnergy.includes('炎')&&energyNeedScore(g,idx,p.active,'炎')>-20);
  case 'ぎんいろのはね': return !!(p.active&&baseName(p.active.name)==='ルギアex'&&p.discardEnergy.includes('水')&&p.active.energy.length<4);
  case 'エレメンタルつけかえ': {
    if(!p.active)return false;
    return p.bench.some(m=>m.energy.some(e=>['炎','水','雷'].includes(e)&&
      energyNeedScore(g,idx,p.active,e)>30&&energyNeedScore(g,idx,p.active,e)>energyNeedScore(g,idx,m,e)+20));}
  case 'チリ': return !!(a.target&&energyNeedScore(g,idx,a.target,'闘')>-10);
  case 'ミツル': return !!(a.target&&energyNeedScore(g,idx,a.target,'無色')>-10);
  case 'オーリム博士': return !!(a.target&&p.discardEnergy.length>0&&energyNeedScore(g,idx,a.target,null)>-30);
  case '若手調査員': {
    if(!p.active||card(p.active.name).stage!=='たね')return false;
    const threat=oppThreat(g,idx);
    return threat>0&&(hpLeft(g,idx,p.active)<=threat+20||p.active.dmg>0);}
  case 'イリマ': case 'フトゥー博士': {
    const t=a.target;if(!t)return false;
    return hpLeft(g,idx,t)<=60&&t.dmg>=40&&(p.active!==t||p.bench.length>0);}
  case 'フィールドブロアー': return a.target==='stadium'?(!!g.stadium&&g.stadium.owner!==idx):!!(a.target&&mons(opp).includes(a.target)&&a.target.tool);
  // 条件付きサポート・グッズ: aiChooseの選択条件と一致させる。
  // 条件を満たす時だけ「採用目的に合う」と評価し、エネルギー付け・ワザより前に使う。
  // 満たさない時は温存（無条件使用はしない）。
  case 'アカギ': case 'グリーンの挑発':
    return !!(p.active&&a.target&&a.target.name&&card(p.active.name).attacks.some(atk=>
      canPay(p.active,atk.cost)&&attackDamageCalc(g,idx,p.active,atk,a.target)>=hpLeft(g,1-idx,a.target)));
  case 'エリカ': case 'リーリエ': case 'ポケモンセンターのお姉さん': {
    if(!a.target)return false;
    const amount={'エリカ':50,'リーリエ':60,'ポケモンセンターのお姉さん':30}[name];
    const threat=oppThreat(g,idx);
    // v26: 回復で残ダメ0→アカギ対象外化。サポート渋滞時/負け直結時は
    // 小さい回復でも切る（research_v26.md）
    const supQueue=p.hand.filter(c=>card(c).kind==='サポート').length;
    const clearCyrus=name==='ポケモンセンターのお姉さん'&&
      p.bench.includes(a.target)&&a.target.dmg>0&&a.target.dmg<=30&&
      (supQueue>=2||g.ps[1-idx].points+(card(a.target.name).points||1)>=3);
    return a.target.dmg>=30||clearCyrus||
      (hpLeft(g,idx,a.target)<=threat&&hpLeft(g,idx,a.target)+amount>threat)||
      (name==='ポケモンセンターのお姉さん'&&a.target.cond.length>0);}
  case 'サカキ': case 'コルニ': case 'カンナ': case 'シトロンのリュック': {
    if(!p.active||!opp.active)return false;
    const bonus={'サカキ':10,'コルニ':30,'カンナ':30,'シトロンのリュック':20}[name];
    const ok=name==='サカキ'||(name==='コルニ'&&hasType(p.active,'闘')&&isEx(opp.active.name))||
      (name==='カンナ'&&['ジュゴン','パルシェン','ラプラス'].includes(baseName(p.active.name)))||
      (name==='シトロンのリュック'&&['レアコイル','エレザード'].includes(baseName(p.active.name)));
    if(!ok)return false;
    const bestAtk=Math.max(0,...card(p.active.name).attacks.filter(atk=>canPay(p.active,atk.cost))
      .map(atk=>attackDamageCalc(g,idx,p.active,atk)));
    return bestAtk>0&&bestAtk<hpLeft(g,1-idx,opp.active)&&bestAtk+bonus>=hpLeft(g,1-idx,opp.active);}
  case 'ナツメ': case 'むしよけスプレー': {
    if(!p.active||!opp.active||!opp.bench.length)return false;
    if(bestAttackScore(g,idx,p.active)>=1000)return false;
    const oppScore=bestAttackScore(g,1-idx,opp.active);
    const benchBest=Math.max(...opp.bench.map(m=>bestAttackScore(g,1-idx,m)));
    return oppScore>40&&benchBest<oppScore-30;}
  case 'スピーダー': {
    if(!p.active||!p.bench.length||p.retreated||p.active.cantRetreat)return false;
    if(p.active.cond.includes('ねむり')||p.active.cond.includes('マヒ'))return false;
    if(p.active.name==='リーシャン')return false;
    const cost=retreatCost(g,idx,p.active);
    const activeScore=bestAttackScore(g,idx,p.active);
    const benchBest=Math.max(...p.bench.map(m=>bestAttackScore(g,idx,m)));
    return benchBest>activeScore+30&&activeScore<1000&&
      (activeScore<50||hpLeft(g,idx,p.active)<=30)&&p.active.energy.length===cost-1&&cost>0;}
  default: return true;
 }
}
function aiAbilityUseful(g,idx,a){
 const p=g.ps[idx],opp=g.ps[1-idx];
 switch(a.mon.name){
  case 'イエッサンex': return !!(p.active&&p.active.dmg>0);
  case 'ピジョット': return p.deck.length>0&&p.hand.length<10;
  case 'モルフォン': return mons(opp).some(m=>m.dmg>0);
  case 'サザンドラ': return hpLeft(g,idx,a.mon)>50&&energyNeedScore(g,idx,a.mon,'悪')>0;
  case 'カメックス': return energyNeedScore(g,idx,a.mon,'水')>-10;
  case 'レアコイル': return energyNeedScore(g,idx,a.mon,'雷')>-10;
  case 'セグレイブ': return !!(p.active&&energyNeedScore(g,idx,p.active,'水')>-10);
  case 'パーモット': return !!(p.active&&energyNeedScore(g,idx,p.active,'雷')>-10);
  case 'ハクリュー': return !!(p.active&&energyNeedScore(g,idx,p.active,null)>-20);
  case 'ゲッコウガex': {
    // 攻撃準備のできたバトルポケモンを下げない。弱い/倒れそうな前を、撃てるベンチと替える時だけ
    if(!p.active||!a.target)return false;
    const activeScore=bestAttackScore(g,idx,p.active);
    const targetScore=bestAttackScore(g,idx,a.target);
    if(targetScore<40&&hpLeft(g,idx,p.active)>30)return false; // 弱いたねを前に出してポイントを献上しない
    if(p.active.cond.includes('ねむり')||p.active.cond.includes('マヒ'))return true;
    if(activeScore<=0)return true;
    if(hpLeft(g,idx,p.active)<=30&&targetScore>activeScore)return true;
    // 相手を倒せるベンチがいて、前では倒せない場合
    if(opp.active&&targetScore>=1000&&activeScore<1000)return true;
    return false;}
  default: return true;
 }
}
function aiAbilityScore(g,idx,a){
 if(a.mon.name==='ゲッコウガ'&&a.target){
   let sc=20;if(card(a.target.name).stage==='たね'&&a.target.played<g.turn)sc+=18;
   if(20>=hpLeft(g,1-idx,a.target))sc+=600+(card(a.target.name).points||1)*100;
   else if(a.target.dmg>0)sc+=10;return sc;}
 if(a.mon.name==='ゲッコウガex')return 80;
 if(a.mon.name==='モルフォン')return 30;
 if(a.mon.name==='ピジョット')return 45;
 if(a.mon.name==='イエッサンex')return 35;
 return 50; // エネルギー加速系
}
function aiToolUseful(g,idx,a){
 const p=g.ps[idx],mon=a.mon,c=card(mon.name);
 if(isFossil(mon.name))return a.card==='大きなマント'||a.card==='しあわせタマゴ';
 switch(a.card){
  case 'しんかのきせき': case '小さなふうせん': return c.stage==='たね';
  case 'リーフマント': return hasType(mon,'草');
  case 'ウォーターボート': return hasType(mon,'水');
  case 'でんきだま': return baseName(mon.name)==='ピカチュウex';
  case 'いんちきバリ': return hasType(mon,'悪');
  case 'まもりのポンチョ': return p.bench.includes(mon);
  case 'ジャイアントボム': case 'ゴツゴツメット': return p.active===mon;
  default: return true;
 }
}
/* 手札を1枚減らす価値（どうぐ付け・空打ち等の共通評価）。
   - しあわせタマゴ付きが倒されそうで手札5枚以下: 手札に残すと
     タマゴで引ける枚数がその分減るので、場に出して空ける価値が大きい。
   - 相手のモノマネむすめで引かれる枚数を減らす（公開情報から推定）。
   - 手札が多いほどドロー系・手札上限に響く。 */
function aiHandDumpValue(g,idx){
 const p=g.ps[idx],opp=g.ps[1-idx],hand=p.hand.length;
 let v=0;
 const threat=oppThreat(g,idx);
 if(hand<=5&&p.active&&p.active.tool==='しあわせタマゴ'&&threat>0&&
    hpLeft(g,idx,p.active)<=threat)v+=35;
 const diff=hand-opp.hand.length;
 if(hand>=5&&diff>=1)v+=Math.min(24,aiOppMonomaneLikelihood(g,idx)*diff*10);
 if(hand>=8)v+=12;else if(hand>=6)v+=5;
 return v;
}
function aiToolScore(g,idx,a){
 const p=g.ps[idx];let sc=p.active===a.mon?30:10;
 // どうぐを場に出すこと自体で手札が1枚減る価値（タマゴ・モノマネケア）
 sc+=aiHandDumpValue(g,idx);
 if(a.card==='しあわせタマゴ'){
   if(p.active===a.mon&&hpLeft(g,idx,a.mon)<=oppThreat(g,idx))sc+=30;
   // ベンチのタマゴは、進化して前に出る／エネルギーを投資済みの個体を優先
   if(p.bench.includes(a.mon)){
     if(p.hand.some(c=>isPoke(c)&&card(c).evolvesFrom===baseName(a.mon.name)))sc+=12;
     sc+=Math.min(12,a.mon.energy.length*6);}
   // その個体に付けたい別のどうぐが手札にあるなら、枠を塞がない
   if(p.hand.some(c=>c!==a.card&&card(c).kind==='どうぐ'&&
      aiToolUseful(g,idx,{card:c,mon:a.mon})))sc-=20;
 }
 // v26: どうぐ総数キャップ（グズマケア）。場に2つ以上ある状態での
 // 追加装着は抑制（どうぐ数で打点が伸びる構築は除く）
 const toolsInPlay=mons(p).filter(m=>m.tool).length;
 const toolScaling=mons(p).some(m=>card(m.name).attacks.some(atk=>
   /どうぐ.*数/.test(atk.effect||'')));
 if(toolsInPlay>=2&&!toolScaling&&p.hand.length<7)sc-=25;
 if(a.card==='クリアヴェール'&&p.active===a.mon)sc+=20;
 if(a.card==='まもりのポンチョ'&&p.hand.some(c=>isPoke(c)&&card(c).evolvesFrom===baseName(a.mon.name)))sc+=20;
 return sc;
}
/* 効果が発揮されないどうぐでも、手札を減らす価値が十分あれば場に出す。
   例: 2枚目のしあわせタマゴをベンチに付けて手札を空け、前のタマゴで
   引ける枚数を増やす／モノマネで引かれる枚数を減らす。
   ただし、その個体に付けたい有効などうぐが手札にある時は枠を温存する。 */
function aiToolDumpEval(g,idx,a){
 const p=g.ps[idx],hand=p.hand.length;
 if(p.hand.some(c=>c!==a.card&&card(c).kind==='どうぐ'&&
    aiToolUseful(g,idx,{card:c,mon:a.mon})))return null;
 const dump=aiHandDumpValue(g,idx);
 const eggDying=hand<=5&&p.active&&p.active.tool==='しあわせタマゴ'&&
   oppThreat(g,idx)>0&&hpLeft(g,idx,p.active)<=oppThreat(g,idx);
 const monomaneRisk=hand>=6&&hand-g.ps[1-idx].hand.length>=2&&
   aiOppMonomaneLikelihood(g,idx)>0.25;
 if(!eggDying&&!monomaneRisk&&hand<9)return null;
 // 枠を塞ぐ損は、ポイント・投資エネルギーの少ない個体ほど小さい
 const slotCost=(card(a.mon.name).points||1)*8+a.mon.energy.length*4-
   (isFossil(a.mon.name)?16:0);
 return {score:60+dump-slotCost,useful:true,
   reason:eggDying?'効果は薄いが手札を減らしてタマゴで引ける枚数を増やす'
     :'効果は薄いが手札を減らしてモノマネケアする'};
}
function aiStadiumUseful(g,idx,a){
 const p=g.ps[idx],opp=g.ps[1-idx];
 let own=0;
 switch(a.card){
  case 'はじまりの平原': own=mons(p).some(m=>card(m.name).stage==='たね')?30:0;break;
  case 'あまくかおる森': own=(p.hand.length<10&&p.deck.some(c=>isBasicPoke(c)&&hasType(c,'草')))?35:0;break;
  case 'にじいろの洞窟': own=p.energyTypes.length>1?25:0;break;
  case 'いやしの海辺': own=mons(p).some(m=>m.energy.includes('水')&&m.dmg>0)?30:10;break;
  case 'ハイキングコース': own=p.hand.length<3?30:8;break;
  case 'しずんだ神殿': own=p.bench.length?22:0;break;
  case 'トレーニングエリア': own=mons(p).some(m=>card(m.name).stage==='1進化')?28:0;break;
  case 'いにしえの闘技場': own=(mons(p).some(m=>hasType(m,'闘'))&&opp.active&&isEx(opp.active.name))?30:5;break;
  case 'ふしぎな広場': own=mons(p).some(m=>hasType(m,'超'))?22:0;break;
  default: own=10;
 }
 // 相手のスタジアムを割る価値
 if(g.stadium&&g.stadium.owner!==idx)own+=18;
 return own>=18;
}
/* AI判断: 候補手を統一評価し、評価の高い順に選ぶ。
   選択(aiChoose)と候補表示(aiCandidate/aiExplain)は同じ aiEvaluate を使うので一致する。
   順序制約: ワザ・番終了は最後（他に有用な手があれば先に使う）。
   例外（順序に意味があるもの）:
   - ドロー系サポートは、手札が少ない／逃げ先が弱い時ににげるより先に打って判断し直す
   - 逃げ先にエネルギーを付けるとワザが撃てるようになる時は付けを先にする
   - リーシャンをベンチに出してから逃げる先にする
   学習バイアス: 勝敗クレジット学習で育てた値を評価に加算する（g.bias[idx] があればそちら）。 */
const AI_BIAS={};
function aiFeatureKey(g,idx,a){
 switch(a.type){
  case 'attack': return 'attack:'+a.atk.name;
  case 'ability': return 'ability:'+a.mon.name;
  case 'evolve': return 'evolve:'+a.card;
  case 'bench': return 'bench:'+a.card;
  case 'trainer': return a.card==='ふしぎなアメ'?'candy:'+a.target.card:'trainer:'+a.card;
  case 'tool': return 'tool:'+a.card;
  case 'stadium': return 'stadium:'+a.card;
  case 'stadiumEffect': return 'stadiumEffect:'+(g.stadium?g.stadium.name:'');
  case 'attach': return 'attach:'+(g.ps[idx].active===a.mon?'active':'bench');
  case 'retreat': return 'retreat';
  default: return a.type;
 }
}
function aiBias(g,idx,a){
 const table=(g.bias&&g.bias[idx])||AI_BIAS;
 const v=table[aiFeatureKey(g,idx,a)]||0;
 return Math.max(-30,Math.min(30,v));
}
function aiPrepare(g,idx,actions){
 // ミライドンex/コライドンexの特性使用可否を先に決める（評価・表示で共通）
 const p=g.ps[idx],threat=oppThreat(g,idx);
 for(const a of actions)if(a.type==='bench'&&(a.card==='ミライドンex'||a.card==='コライドンex')){
   const totalEnergy=mons(p).reduce((s,m)=>s+m.energy.length,0);
   const activeScore=p.active?bestAttackScore(g,idx,p.active):-999;
   a.useAbility=!!(p.active&&(hpLeft(g,idx,p.active)<=40||
     p.active.cond.includes('ねむり')||p.active.cond.includes('マヒ')||
     (totalEnergy>=3&&activeScore<=0)));
 }
}
function aiEvolveEval(g,idx,mon,evoName,isCandy){
 const p=g.ps[idx],threat=oppThreat(g,idx);
 const nowScore=p.active===mon?bestAttackScore(g,idx,mon):-999;
 const evoMon=Object.assign({},mon,{name:evoName});
 const evoScore=p.active===mon?bestAttackScore(g,idx,evoMon):-999;
 // 今のワザで倒せるのに進化すると撃てなくなる場合は遅らせる
 if(p.active===mon&&nowScore>=1000&&evoScore<=0&&hpLeft(g,idx,mon)>30)
   return {score:40,useful:false,reason:'今のワザで倒せるので進化を遅らせる'};
 // 進化しても相手の打点で倒され、ポイントが増えるだけの場合は遅らせる
 const evoHpLeft=card(evoName).hp-mon.dmg+(mon.tool==='大きなマント'?20:0);
 if(p.active===mon&&(card(evoName).points||1)>(card(mon.name).points||1)&&
    threat>=evoHpLeft&&evoScore<1000)
   return {score:40,useful:false,reason:'進化しても倒されてポイントを献上するので遅らせる'};
 // v19: ベンチ空で3ptメガ進化は引きずり出し負け形。倒せる/相手2pt以外は遅らせる
 if((card(evoName).points||1)>=3&&p.bench.length===0&&p.active!==mon&&
    g.ps[1-idx].points<2)
   return {score:40,useful:false,reason:'ベンチがいない状態で3ptに進化すると引きずり出されて負ける形なので遅らせる'};
 let score=195+(card(evoName).hp-card(mon.name).hp)/5+(isCandy?10:0);
 if(p.active===mon)score+=Math.max(-30,Math.min(60,(Math.max(evoScore,0)-Math.max(nowScore,0))*0.3));
 if(mon.cond.length)score+=25; // 進化で特殊状態が治る
 return {score:Math.min(260,score),useful:true,
   reason:(isCandy?'ふしぎなアメで':'')+'進化して打点とHPを上げる'};
}
function aiRetreatEval(g,idx,a){
 const p=g.ps[idx];
 if(!p.active)return {score:-999,useful:false,reason:''};
 const curRaw=bestAttackScore(g,idx,p.active);
 const cur=Math.max(curRaw,0),nxt=Math.max(bestAttackScore(g,idx,a.target),0);
 const threat=oppThreat(g,idx),hp=hpLeft(g,idx,p.active);
 const activePts=card(p.active.name).points||1;
 const cost=retreatCost(g,idx,p.active);
 if(p.active.name==='リーシャン'){
   // リーシャンは基本前に残す。勝機（ベンチで大きく殴れる）がある時だけにげる
   const win=nxt>=90&&cur<50;
   return {score:win?175+nxt/5:20,useful:win,
     reason:win?'リーシャンを下げてベンチで殴る勝機がある':'リーシャンは基本前に残す（勝機がある時だけにげる）'};
 }
 /* にげる純益 = 打点差 − 逃げエネルギー代 + 倒される回避価値。
    前が今殴れる（cur が大きい）ほど居座る価値があり、逃げエネを
    捨ててまで交代するには打点差がそれを上回る必要がある。
    例: フーパex前2エネ（シャドーバレット44）→メガヤミラミex（94）は
    打点差50に対し逃げエネ2個分を捨てるので割に合わない。 */
 const costPenalty=cost*28;
 const dying=threat>0&&hp<=threat;               // 相手の次の打点で倒される
 const dyingValue=dying?30+activePts*15:0;        // ポイント献上と個体の温存
 // 殴れない高ポイントを前に置き続けると、倒された時の損が大きい
 const preserve=(activePts>=3&&cur<30&&threat>=50)?20
   :(activePts>=2&&cur<30&&threat>=80)?10:0;
 const weakFront=cur<30?15:0;                     // 前が何もできない tempo 損
 // 交代先がすぐ倒されて同じ以上のポイントを献上するなら割り引く
 const targetHp=hpLeft(g,idx,a.target),targetPts=card(a.target.name).points||1;
 const targetRisk=(threat>0&&targetHp<=threat&&targetPts>=activePts&&nxt<600)?25:0;
 // v19: 3ptフィニッシャーは倒し切る番以外前に出さない
 const gatePenalty=(targetPts>=3&&nxt<600&&g.ps[1-idx].points<2)?35:0;
 const net=(nxt-cur)-costPenalty+Math.max(dyingValue,preserve)+weakFront-targetRisk-gatePenalty;
 const useful=curRaw<1000&&nxt>0&&net>25;
 if(!useful)return {score:Math.min(60,net),useful:false,
   reason:cur>=40?'前が今殴れるので、逃げエネを捨ててまで交代しない'
     :'打点差が逃げエネ代に見合わないので今はにげない'};
 const score=Math.min(215,170+Math.min(40,net/2.5));
 return {score,useful:true,
   reason:dying?'このままだと倒されるので、逃げエネ代を払ってもにげる'
     :preserve?'殴れない高ポイントポケモンを下げて温存する'
     :'打点差が逃げエネ代を上回るので交代して殴る'};
}
const AI_TRAINER_SCORE={'博士の研究':170,'セレナの選択':168,'モノマネむすめ':168,'マーズ':158,'レッドカード':158,
 'モンスターボール':160,'カナリィ':160,'シトロン':160,'ルチア':160,'ハルカ':158,
 'アカギ':165,'グリーンの挑発':165,'サカキ':165,'コルニ':165,'カンナ':165,'シトロンのリュック':165,
 'ナツメ':160,'むしよけスプレー':160,'エリカ':150,'リーリエ':150,'ポケモンセンターのお姉さん':150,
 'イリマ':150,'フトゥー博士':150,'若手調査員':150,'スピーダー':175,
 'エレキジェネレーター':135,'フレイムパッチ':135,'ぎんいろのはね':135,'エレメンタルつけかえ':135,
 'チリ':135,'ミツル':135,'オーリム博士':135,'当たりつきアイス':125,'フィールドブロアー':125};
const AI_DRAW_SUPPORTERS=['博士の研究','セレナの選択','モノマネむすめ'];
function aiEvaluate(g,idx,a){
 const p=g.ps[idx];
 let ev;
 switch(a.type){
  case 'attack':{
   const score=attackScore(g,idx,a);
   ev={score,useful:score>0,reason:score>=1000?'相手バトルポケモンをきぜつさせられる'
     :score>=600?'ベンチのポケモンをきぜつさせられる'
     :score>0?'ダメージと追加効果の価値で評価':'今撃っても価値が低い'};break;}
  case 'ability':{
   const useful=aiAbilityUseful(g,idx,a);
   ev={score:useful?140+aiAbilityScore(g,idx,a)*0.5:-999,useful,
     reason:useful?'今使うと効果が発揮される':'今使うと効果が薄いので見送り'};break;}
  case 'evolve': ev=aiEvolveEval(g,idx,a.mon,a.card,false);break;
  case 'bench':{
   const threat=oppThreat(g,idx);
   let useful=true,reason='ベンチを展開する';
   if(isFossil(a.card)){useful=p.hand.includes('ラムパルド')||p.deck.includes('ラムパルド');
     reason=useful?'ラムパルドの土台として出す':'ラムパルドがいないので出さない';}
   else if(a.card==='ミライドンex'||a.card==='コライドンex'){
     useful=!!a.useAbility||(p.bench.length===0&&p.active&&hpLeft(g,idx,p.active)<=threat);
     reason=a.useAbility?'特性を今使うために出す':'ミライドンex/コライドンexはトドメ用に温存';}
   else if(p.bench.length>=2&&a.card!=='リーシャン'&&!a.useAbility&&
      !p.hand.some(c=>isPoke(c)&&card(c).evolvesFrom===baseName(a.card))){
     useful=false;reason='ベンチ3枠目は進化先など条件付き（枠を予約）';}
   // v19: 脆い進化元だけのベンチにしない（ナツメ引き先耐性）
   if(useful&&p.bench.length>=2&&card(a.card).stage==='たね'&&card(a.card).hp<=60&&
      p.hand.some(c=>isPoke(c)&&card(c).evolvesFrom===baseName(a.card))&&
      !p.bench.some(m=>(card(m.name).points||1)===1&&retreatCost(g,idx,m)<=1)){
     useful=false;reason='脆い進化元だけのベンチにしない（ナツメ引き先の壁がない）';}
   // v22: 相手のベンチ参照打点（クリスタルワルツ等）への非展開。
   // 自ベンチを増やすと相手打点が20上がり確定数を跨ぐ場合は置かない。
   if(useful&&!a.useAbility&&p.active&&p.hand.length<7){
     const oppScaling=mons(g.ps[1-idx]).some(m=>(card(m.name).attacks||[])
       .some(at=>String(at.effect||'').includes('ベンチポケモンの数')));
     if(oppScaling&&threat<hpLeft(g,idx,p.active)&&hpLeft(g,idx,p.active)<=threat+20){
       useful=false;reason='相手のベンチ参照打点が確定数を跨ぐので展開しない';}}
   if(a.card==='リーシャン'&&useful)reason='グッズ封じの壁として前に出す準備';
   else if(a.useAbility&&useful)reason='特性を今使うために出す';
   ev={score:85+card(a.card).hp/10+(a.card==='リーシャン'?45:0)+(a.useAbility?55:0),useful,reason};break;}
  case 'fossilTrash':{
   const benchFull=p.bench.length>=3&&p.bench.includes(a.mon);
   const handBasic=p.hand.some(c=>isPoke(c)&&card(c).stage==='たね'&&!isFossil(c)
     &&!mons(p).some(m=>m.name===c));
   const activeSwap=p.active===a.mon&&p.bench.some(m=>bestAttackScore(g,idx,m)>0);
   const useful=(benchFull&&handBasic)||activeSwap;
   ev={score:useful?120:-999,useful,
     reason:useful?'化石をトラッシュして枠/前を空ける':'化石はまだ場に残す'};
   break;}
  case 'trainer':{
   if(a.card==='ふしぎなアメ'){ev=aiEvolveEval(g,idx,a.target.mon,a.target.card,true);break;}
   if(a.card==='そうじゅくエキス'||a.card==='ミクリ'){
     const care=aiEmptySearchCareEval(g,idx,a);
     if(care){ev=care;break;}
     const evo=p.deck.find(c=>isPoke(c)&&card(c).evolvesFrom===baseName(a.target.name));
     ev=evo?aiEvolveEval(g,idx,a.target,evo,false):{score:-999,useful:false,reason:'進化先が山札にない'};
     break;}
   const care=aiEmptySearchCareEval(g,idx,a);
   if(care){ev=care;break;}
   const useful=aiTrainerUseful(g,idx,a);
   let tscore=AI_TRAINER_SCORE[a.card]||110,treason='採用目的に合う局面';
   // 手札2枚以下ではモノマネむすめで引き直すのが先（博士等を先に打つと
   // 手札が増えてモノマネの差が消える）。キーカードを抱えている時は除く。
   // v19: アメか進化先片方だけある様子見
   if(useful&&a.card==='モノマネむすめ'&&g.ps[1-idx].hand.length<=5&&
      p.hand.includes('ふしぎなアメ')!==p.hand.some(c=>isPoke(c)&&card(c).stage==='2進化')){
     tscore-=16;treason='アメか進化先の片方があるのでモノマネは様子見寄り';}
   if(useful&&a.card==='モノマネむすめ'&&p.hand.length<=2){
     const others=p.hand.filter(c=>c!=='モノマネむすめ');
     const key=others.some(c=>(isPoke(c)&&card(c).evolvesFrom&&
       mons(p).some(m=>baseName(m.name)===card(c).evolvesFrom))||
       c==='ふしぎなアメ');
     if(!key){tscore+=14;treason='手札が少ないのでモノマネむすめで引き直す';}}
   ev={score:useful?tscore:-999,useful,
     reason:useful?treason:'効果が発揮されないので温存（無条件では使わない）'};break;}
  case 'stadium':{
   const useful=aiStadiumUseful(g,idx,a);
   ev={score:useful?70:-999,useful,reason:useful?'自分の場に合う／相手のスタジアムを割る':'今出す価値が薄いので温存'};break;}
  case 'stadiumEffect':{
   let useful=true;
   if(g.stadium.name==='あまくかおる森')useful=p.hand.length<10;
   if(g.stadium.name==='にじいろの洞窟')
     useful=!p.attached&&!(g.turn===0&&idx===g.first)&&
       !mons(p).some(m=>energyNeedScore(g,idx,m,p.zone)>30);
   ev={score:useful?80:-999,useful,reason:useful?'スタジアム効果を使う':'今使う価値が薄い'};break;}
  case 'tool':{
   let useful=aiToolUseful(g,idx,a);
   // v19: どうぐ4枚目は倒す番まで温存（3枚で止める情報隠し）/
   // 大きなマントは確定数が変わる直前まで温存
   const toolsInPlay=mons(p).filter(m=>m.tool).length;
   if(useful&&toolsInPlay===3&&mons(p).some(m=>baseName(m.name)==='デデンネex')&&
      p.hand.length<7&&bestAttackScore(g,idx,p.active)<600){
     useful=false;}
   if(useful&&a.card==='大きなマント'&&p.turns<=6&&p.hand.length<7){
     const threat=oppThreat(g,idx);
     const cross=mons(p).some(m=>!m.tool&&hpLeft(g,idx,m)<=threat&&
       hpLeft(g,idx,m)+20>threat);
     if(!cross)useful=false;}
   if(useful){
     const dump=aiHandDumpValue(g,idx);
     ev={score:65+aiToolScore(g,idx,a),useful,
       reason:dump>=20?'付けて手札を減らす価値も大きい（タマゴ・モノマネケア）'
         :'効果のある付け先で、手札も1枚減る'};}
   else ev=aiToolDumpEval(g,idx,a)||
     {score:-999,useful:false,reason:'効果が発揮されず、手札を減らす価値も小さいので温存'};
   break;}
  case 'attach':{
   const need=energyNeedScore(g,idx,a.mon,p.zone);
   let score=95+need*0.45,areason=need>30?'次のワザに必要なエネルギー'
     :need>-80?'エネルギー付け先の必要度で選択':'付けても無駄になる';
   // 付けることでバトル場が倒せるようになるなら最優先級
   let enablesKO=false,frontGain=0;
   if(p.active===a.mon&&p.zone){
     const before=bestAttackScore(g,idx,a.mon);
     a.mon.energy.push(p.zone);const after=bestAttackScore(g,idx,a.mon);a.mon.energy.pop();
     frontGain=Math.max(after,0)-Math.max(before,0);
     if(before<1000&&after>=1000){score=190;enablesKO=true;}}
   // 相手の次の打点で倒される前へ、今の打点が増えない付けをしても
   // エネルギーごと失う（ベンチを育てる）。今殴れるようになる付けは除く。
   // リーシャンはワザもにげるもエネルギー不要なので付け先にしない。
   if(!enablesKO&&frontGain<=0&&p.active===a.mon&&oppThreat(g,idx)>0&&
      hpLeft(g,idx,a.mon)<=oppThreat(g,idx)){
     score-=35;areason='倒されそうな前よりベンチを育てる';}
   if(a.mon.name==='リーシャン'){score-=40;areason='リーシャンにエネルギーは不要';}
   ev={score,useful:need>-80,reason:areason};break;}
  case 'retreat': ev=aiRetreatEval(g,idx,a);break;
  case 'end': ev={score:0,useful:true,reason:'他に有効な手がなければ番を終わる'};break;
  default: ev={score:0,useful:false,reason:''};
 }
 if(ev.useful&&a.type!=='end')ev.score+=aiBias(g,idx,a);
 ev.score=Math.round(ev.score);
 return ev;
}
function aiChoose(g,idx,actions){
 const p=g.ps[idx];
 aiPrepare(g,idx,actions);
 const evals=actions.map(a=>({a,ev:aiEvaluate(g,idx,a)}));
 const useful=evals.filter(x=>x.ev.useful&&x.a.type!=='attack'&&x.a.type!=='end');
 if(useful.length){
   useful.sort((x,y)=>y.ev.score-x.ev.score);
   const top=useful[0];
   // 例外: ドロー・サーチの前に、手札を減らす無料行動（ベンチ展開・どうぐ）を先にする
   // （モノマネむすめの手札枚数・手札上限に効く）
   if(top.a.type==='trainer'&&['博士の研究','セレナの選択','モノマネむすめ','モンスターボール','カナリィ','シトロン','ルチア','ハルカ'].includes(top.a.card)){
     const free=useful.find(x=>x.a.type==='bench'||x.a.type==='tool');
     if(free)return free.a;}
   const retreat=useful.find(x=>x.a.type==='retreat');
   if(retreat&&top.a.type==='retreat'){
     // 例外1: ドロー系サポートで逃げ先・必要カードを引けるなら先に打って判断し直す
     const draw=useful.find(x=>x.a.type==='trainer'&&AI_DRAW_SUPPORTERS.includes(x.a.card));
     const targetScore=Math.max(bestAttackScore(g,idx,retreat.a.target),0);
     if(draw&&(p.hand.length<=2||targetScore<=0))return draw.a;
     // 例外2: リーシャンを出してから逃げる先にする
     const leishan=useful.find(x=>x.a.type==='bench'&&x.a.card==='リーシャン');
     if(leishan&&p.active.name!=='リーシャン')return leishan.a;
     // 例外3: 逃げ先に付けるとワザが撃てるようになるなら付けを先にする
     const attach=useful.find(x=>x.a.type==='attach'&&x.a.mon===retreat.a.target);
     if(attach&&p.zone){
       const before=bestAttackScore(g,idx,retreat.a.target);
       retreat.a.target.energy.push(p.zone);
       const after=bestAttackScore(g,idx,retreat.a.target);
       retreat.a.target.energy.pop();
       if(before<=0&&after>0)return attach.a;}
     // 例外4: 前に付けると逃げ先以上の打点で殴れるなら、逃げエネを捨てる前に
     // 付けを先にして判断し直す（例: メガヤミラミex前1エネ→付けて80点）。
     // 前が相手の次の打点で倒される場合は付けたエネごと失うので除く（KOできる時を除く）。
     const attachFront=useful.find(x=>x.a.type==='attach'&&x.a.mon===p.active);
     if(attachFront&&p.zone&&p.active.name!=='リーシャン'){
       const before=Math.max(bestAttackScore(g,idx,p.active),0);
       p.active.energy.push(p.zone);
       const after=Math.max(bestAttackScore(g,idx,p.active),0);
       p.active.energy.pop();
       const survives=hpLeft(g,idx,p.active)>oppThreat(g,idx);
       if(after>before&&after>=targetScore&&after>=50&&(survives||after>=1000))
         return attachFront.a;}
     // 例外5: 前を進化させると逃げ先以上の打点で殴れるなら進化を先にする
     // （進化で逃げコストが増える場合は、交代してから進化する方が得なので除く）
     const evoFront=useful.find(x=>x.a.type==='evolve'&&x.a.mon===p.active);
     if(evoFront&&p.active.name!=='リーシャン'&&
        card(evoFront.a.card).retreat<=card(p.active.name).retreat){
       const evoMon=Object.assign({},p.active,{name:evoFront.a.card});
       const after=Math.max(bestAttackScore(g,idx,evoMon),0);
       if(after>=targetScore&&after>=50&&
          (hpLeft(g,idx,p.active)>oppThreat(g,idx)||after>=1000))
         return evoFront.a;}
   }
   return top.a;
 }
 const attacks=evals.filter(x=>x.a.type==='attack'&&x.ev.useful)
   .sort((x,y)=>y.ev.score-x.ev.score);
 if(attacks.length)return attacks[0].a;
 return actions.find(a=>a.type==='end');
}

/* AIの候補手と評価（表示・記録用。aiChooseと同じ aiEvaluate を使う） */
const AI_PHASE={ability:1,evolve:2,bench:3,fossilTrash:3,retreat:4,trainer:5,stadium:6,stadiumEffect:7,tool:8,attach:9,attack:10,end:11};
function aiCandidate(g,idx,a,chosen){
 const ev=aiEvaluate(g,idx,a);
 // 表示用ラベル: 選ばれなかった手札のカード名は伏せる（手札が透けないように）
 let publicLabel=a.label;
 if(!chosen){
  if(a.type==='bench')publicLabel='たねポケモンをベンチに出す（手札）';
  else if(a.type==='evolve')publicLabel=a.mon.name+' を進化させる（手札）';
  else if(a.type==='trainer')publicLabel=(card(a.card).kind||'トレーナーズ')+'を使う（手札）';
  else if(a.type==='tool')publicLabel='どうぐを '+a.mon.name+' につける（手札）';
  else if(a.type==='stadium')publicLabel='スタジアムを出す（手札）';
 }
 // 未選択手の理由は手札・山札の中身が漏れるため汎用文にする
 const publicReason=chosen?ev.reason:
   (ev.useful?'候補として評価':'今は見送りと評価');
 return {label:a.label,publicLabel,type:a.type,phase:AI_PHASE[a.type]||99,
   score:ev.score,useful:ev.useful,reason:ev.reason,publicReason,chosen:!!chosen};
}
function aiExplain(g,idx,actions,chosen){
 aiPrepare(g,idx,actions);
 const cands=actions.map(a=>aiCandidate(g,idx,a,a===chosen));
 // 順序例外で後回しになったにげるには、その旨を理由に添える（表示と選択の食い違い防止）
 const ret=cands.find(c=>c.type==='retreat'&&c.useful&&!c.chosen);
 if(ret&&chosen){
   if(chosen.type==='trainer'&&AI_DRAW_SUPPORTERS.includes(chosen.card))
     ret.reason+='（ドローしてからにげるか判断）';
   else if(chosen.type==='bench'&&chosen.card==='リーシャン')
     ret.reason+='（リーシャンを出してから判断）';
   else if(chosen.type==='attach')
     ret.reason+=chosen.mon===g.ps[idx].active
       ?'（前にエネルギーを付けて殴れるか判断）'
       :'（逃げ先にエネルギーを付けてから判断）';
 }
 // 選んだ手を先頭に、残りは評価の高い順（ワザの評価も見えるように）
 cands.sort((x,y)=>(y.chosen-x.chosen)||(y.score-x.score)||(x.phase-y.phase));
 return cands;
}
function aiPlayTurn(g,idx){
 let guard=0;
 if(idx===1)g.aiThoughts=[];
 while(g.winner===null&&g.current===idx&&guard++<80){
   if(g.pending){
     if(g.pending.player===idx||g._aiVsAi){
       const pend=g.pending,opt=pend.options[0];
       const entry={type:'ai-pending',turn:g.turn,state:stateSummary(g,0),aiHand:g.ps[1].hand.slice(),
         legal:pend.options.map(o=>o.label),chosen:opt.label,pending:pend.kind,prompt:pend.prompt};
       g.record.push(entry);
       if(idx===1)g.aiThoughts.push({chosen:opt.label,candidates:pend.options.map((o,i)=>({
         label:o.label,publicLabel:o.label,type:'pending',score:i===0?100:0,useful:i===0,
         reason:i===0?'選択肢の先頭（既定の選択）':'',chosen:i===0}))});
       pend.options[0].apply();g.pending=null;checkKO(g);runPendingContinuations(g);continue;}
     break;}
   const actions=legalActions(g,idx);
   const a=aiChoose(g,idx,actions);
   const candidates=aiExplain(g,idx,actions,a);
   g.record.push({type:'ai',turn:g.turn,state:stateSummary(g,0),aiHand:g.ps[1].hand.slice(),
     legal:actions.map(x=>x.label),chosen:a.label,candidates});
   if(idx===1)g.aiThoughts.push({chosen:a.label,candidates});
   applyAction(g,idx,a);
   if(a.type==='attack'||a.type==='end')break;
 }
 if(!g.pending)runPendingContinuations(g);
}
if(typeof module!=='undefined')module.exports={setData,setRng,newGame,aiSetup,humanSetup,startTurn,endTurn,legalActions,applyAction,aiPlayTurn,aiChoose,aiExplain,aiEvaluate,aiFeatureKey,AI_BIAS,stateSummary,hpLeft,maxHp,card,mons,checkKO,attackDamageCalc,attackScore,dealDamage,addCond,canEvolve,trainerUsable,evolveMon,switchActive,runPendingContinuations,energyNeedScore,newMon,hasType,aiEmptySearchCareEval,aiOppMonomaneLikelihood,aiSearchHasTarget};
