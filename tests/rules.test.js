import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Execute the production rules without booting the page or calling a market.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
function section(from, to) {
  const i = html.indexOf(from), j = html.indexOf(to,i);
  assert.ok(i >= 0 && j > i, from);
  return html.slice(i,j);
}
const {swings,levelScan,neg,rvol,structure,baseRead,overall,strictRead,scenarios,swingPlan,higherLow,checklist,H1,H4,M15,M5} =
  Function(section('/* ---------- engine','async function getJSON') +
    section('const P = {k:', 'let A = null') + section('function atr(', 'const SWLAB') + section('function paperEstimate(', 'function plan(reset)') +
    'return {swings,levelScan,neg,rvol,structure,baseRead,overall,strictRead,scenarios,swingPlan,higherLow,checklist,H1,H4,M15,M5}')();
const bar = (t,c,v=10) => ({t,c,o:c,h:c+1,l:c-1,v,closed:true});
const bars = (vs,tf) => vs.map((v,i)=>bar(i*tf,v));
const P={k:2,volX:1.5,tol:0.3};
const values=[100,101,108,103,100,96,99,101,106,104,101,95,98,100,101,104,102,100,94,97,98,99,100,101,102,103,103,103,103,103];
test('swings require two completed neighbors and a strict extreme',()=>{
  const cs=bars([2,3,6,4,3],H4);
  assert.equal(swings(cs,2,H4)[0].conf,5*H4);
  cs[4].closed=false;
  assert.equal(swings(cs,2,H4).length,0);
  assert.equal(swings(bars([2,3,6,6,3],H4),2,H4).length,0);
});
test('volume uses the prior 20 bars only and includes the exact threshold',()=>{
  const cs=bars(Array(20).fill(99),H1);
  cs.push(bar(20*H1,101,15));
  assert.equal(rvol(cs)[20],1.5);
  assert.equal(levelScan(cs,100,0,rvol(cs),1.5,.3).st,'broken');
  cs[20].v=14.99;
  cs.push(bar(21*H1,102,50));
  assert.equal(levelScan(cs,100,0,rvol(cs),1.5,.3).st,'weak');
});
test('first 1h break after confirmation counts if previous close was inside',()=>{
  assert.equal(levelScan(bars([99,101],H1),100,H1,[1,2],1.5,.3).st,'broken');
  assert.equal(levelScan(bars([102,101],H1),100,H1,[1,2],1.5,.3).st,'pre');
});
test('break, retest, loss and fresh attempt do not reuse an old retest',()=>{
  const cs=bars([99,101,101,99,102],H1);
  const r=levelScan(cs,100,0,[1,2,1,1,2],1.5,.3);
  assert.equal(r.st,'broken');
  assert.equal(checklist(r,'bull')[2].ok,null);
  cs.pop();
  assert.equal(checklist(levelScan(cs,100,0,[1,2,1,1],1.5,.3),'bull').at(-1).ok,false);
});
for (const short of [false,true]) {
  test((short?'SELL':'BUY')+' requires a completed retest and resets on failure',()=>{
    const c4=bars(values,H4), c1=bars(Array(117).fill(100),H1);
    const signal=()=>{
      const a={sym:'BTC',q:{markPrice:100},c1,c4,st:structure(c4,c1,P)};
      a.sc=scenarios(a); return baseRead(a).label;
    };
    const v=short?92:106;
    c1.push(bar(117*H1,v,16));
    assert.equal(signal(),'WAIT');
    c1.push({...bar(118*H1,v),closed:false});
    assert.equal(signal(),'WAIT');
    c1.at(-1).closed=true;
    assert.equal(signal(),short?'SELL':'BUY');
    c1.push(bar(119*H1,100));assert.equal(signal(),'WAIT');
  });
}
test('conflicting confirmations and insufficient history are WAIT',()=>{
  const confirmed={status:'Confirmed'};
  assert.equal(overall({sym:'ETH',sc:{bull:confirmed,bear:confirmed},st:{}}).label,'WAIT');
  assert.equal(overall({sym:'ETH',st:structure([],[],P)}).label,'WAIT');
});
test('higher low must stay strictly above prior low, only on completed candles',()=>{
  const c=bars([...values.slice(0,19),98,101,106,102,99,102],H4);
  assert.equal(higherLow(c,2).state,'turned');
  c.at(-1).closed=false;assert.equal(higherLow(c,2).state,'pullback');
  c.at(-1).closed=true;c.at(-2).l=93;
  assert.notEqual(higherLow(c,2).state,'turned');
});

const {paperEstimate,normalizeBars,currentBars} = Function(
  section('const H1 =', 'const neg =')+section('const E = (code','async function getJSON')+
  section('function normalizeBars(', 'const CTX =')+section('function currentBars(', 'async function core(')+
  section('function paperEstimate(', 'function plan(reset)')+
  'return {paperEstimate,normalizeBars,currentBars}')();
test('bars are sorted, normalized and never promoted by elapsed wall time',()=>{
  const rows=bars([100,101,102],M5).reverse();
  const cs=normalizeBars(rows,M5,M5*2+50);
  assert.deepEqual(cs.map(c=>c.closed),[true,true,false]);
  assert.throws(()=>normalizeBars(rows,M5,M5*4),{code:'stale'});
  assert.throws(()=>normalizeBars([...rows,rows[1]],M5,M5*2),{code:'format'});
  assert.throws(()=>normalizeBars([{...rows[0],v:null}],M5,M5*2),{code:'format'});
});
test('each 5m boundary requires a new server close',()=>{
  const now=10*H4;
  const a={};
  for (const [key,ms] of Object.entries({c4:H4,c1:H1,c15:M15,c5:M5})){
    a[key]=normalizeBars([bar(now-ms,100),bar(now,99)],ms,now);
  }
  assert.ok(currentBars(a,now+M5-1));
  assert.equal(currentBars(a,now+M5),false);
});
for (const dir of [1,-1]){
  const side=dir===1?'long':'short';
  test(side+' size includes costs, funding credits never inflate size',()=>{
    const setup={e:100,s:100-dir*2,t:100+dir*4,dir,risk:8,lev:5,fee:.0006,slip:.0002,hrs:12};
    const pay=paperEstimate({...setup,f:dir*.0001});
    assert.ok(Math.abs(pay.loss-8)<1e-9);
    assert.ok(pay.net<2 && pay.rr===2);
    assert.ok(pay.bad>pay.loss);
    const flat=paperEstimate({...setup,f:0});
    const credit=paperEstimate({...setup,f:-dir*.0001});
    assert.equal(credit.qty,flat.qty);
    assert.ok(credit.loss<flat.loss);
    assert.equal(flat.margin,flat.notional/5);
  });
  const mirror = n => dir===1?n:200-n;
  const make = (price=105.1)=>{
    const c4=bars([...values.slice(0,-1),106].map(mirror),H4);
    const c15=bars([102,103,104.1,102,101].map(mirror),M15);
    c15.forEach(c=>c.t+=30*H4);
    const c5=[bar(30*H4+5*M15,mirror(105.2))];
    const trend={dir:dir===1?'up':'down'};
    return {c4,c15,c5,sc:{px:mirror(price)},t15:trend,t5:trend,t1:trend};
  };
  test(side+' countertrend entry needs a real retest in the zone',()=>{
    const x=swingPlan(make(),side);
    assert.equal(x.pattern,'Break and retest');
    assert.equal(x.state[0],'SWING TRIGGER');
    assert.notEqual(swingPlan(make(108),side).state[0],'SWING TRIGGER');
    assert.notEqual(swingPlan(make(104.9),side).state[0],'SWING TRIGGER');
    const a=make();a.c5[0]=bar(a.c5[0].t,mirror(108));
    assert.notEqual(swingPlan(a,side).state[0],'SWING TRIGGER');
  });
  test(side+' ignores a live 5m trigger, pre-confirmation close and opposing 15m trend',()=>{
    const a=make();a.c5[0].closed=false;
    assert.notEqual(swingPlan(a,side).state[0],'SWING TRIGGER');
    a.c5[0].closed=true;a.c5[0].t-=M5;
    assert.notEqual(swingPlan(a,side).state[0],'SWING TRIGGER');
    a.c5[0].t+=M5;a.t15={dir:dir===1?'down':'up'};
    assert.notEqual(swingPlan(a,side).state[0],'SWING TRIGGER');
  });
  test(side+' trend pullback respects both edges of the zone',()=>{
    const a=make();a.c4=bars(values.map(v=>200-mirror(v)),H4);
    a.sc.px=mirror(98);
    const x=swingPlan(a,side);
    assert.equal(x.pattern,'Trend pullback');
    assert.equal(x.state[0],'PAST THE ZONE');
    assert.ok(x.zone[0]<x.zone[1]);
  });
}

function candidate(dir){
  const want=dir>0?'up':'down', px=100+dir*.1;
  const scan={st:'held',ev:[{e:'break',rv:1.6,t:0},{e:'held',t:H1}]};
  const inactive={st:'below',ev:[]};
  const setup={status:'Confirmed',trig:100,inv:100-dir*.6}, other={status:'Watching'};
  return {sym:'BTC',q:{markPrice:500},t1:{dir:want},t15:{dir:want},
    c1:[bar(H1,px)], c5:[bar(2*H1-M5,px),{...bar(2*H1,500),closed:false}],
    st:{trend:want,now:H1,sw4:[{p:100},{p:100+dir*6}],sup:dir<0?scan:inactive,res:dir>0?scan:inactive},
    sc:{bull:dir>0?setup:other,bear:dir<0?setup:other}};
}
for (const d of [1,-1]){
  const name=d>0?'BUY':'SELL';
  test('strict '+name+' uses completed prices, never live ticks or projected targets',()=>{
    const a=candidate(d);
    const signal=overall(a);
    assert.equal(signal.label,name);
    assert.equal(signal.paper.entry,100+d*.1);
    assert.equal(signal.paper.tgt,100+d*6);
    a.c5.at(-1).c=1;a.q.markPrice=1;
    assert.deepEqual(overall(a),signal);
    a.st.sw4.pop();
    assert.equal(overall(a).label,'WAIT');
    assert.match(overall(a).brief,/No marked/);
  });
  test('strict '+name+' rejects stale, opposed, late or low-reward setups',()=>{
    for (const change of [
      a=>a.st.now+=2*H1, a=>a.st.trend='mixed', a=>a.t1=null, a=>a.t15.dir='mixed',
      a=>a.c5[0].c=100+d*.31, a=>a.c5[0].c=100, a=>a.st.sw4.push({p:100+d*.5}),
      a=>a.c5.shift(), a=>a.c5.push(bar(2*H1+M5,100+d*.1))
    ]){
      const a=candidate(d);change(a);
      assert.equal(overall(a).label,'WAIT',String(change));
    }
  });
  test('strict '+name+' will not recycle a touched target or lost level',()=>{
    for (const v of [100-d,100+6*d]){
      const a=candidate(d);
      a.c5=[a.c5[0],bar(2*H1,v),bar(2*H1+M5,100+d*.1)];
      assert.equal(overall(a).label,'WAIT');
    }
  });
}
test('standalone higher low remains visible but cannot issue a strict BUY',()=>{
  const a=candidate(1);
  a.sc.bull.via='turn';a.st.res={st:'below',ev:[]};a.st.hl={L1:90,pl:95};a.st.R=100;
  assert.equal(baseRead(a).label,'BUY');
  assert.equal(overall(a).label,'WAIT');
  assert.match(overall(a).brief,/Higher low/);
});
