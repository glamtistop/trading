import test from 'node:test';
import assert from 'node:assert/strict';
import {M5,H1,TFMS} from '../engine.js';
import {freshBook,freshPings,step,metrics,dayKey,frames,snapshots} from '../paper.js';
import {runSession} from '../session.js';
import {readTrades} from '../history.js';
const t=Date.UTC(2026,11,25,18);
const signal=(sym='BTC',side='short')=>({sym,side,id:sym+side,at:t,priority:true,level:100,
  stop:side==='short'?101:99,tgt:side==='short'?94:106,net:4});
const bars=(at=t,patch={})=>Object.fromEntries(['BTC','ETH','SOL'].map(k=>[k,
  {closed:true,t:at-M5,o:99.9,h:100.1,l:99.8,c:100,...(patch[k]||{})}]));
function setup(){
  const book=freshBook();
  step(book,t,bars(),[signal()]);
  return book;
}
test('priority alerts expire after one interval and never repeat a seen id',()=>{
  const s=signal();
  assert.deepEqual(freshPings([s],[],t),[s]);
  assert.equal(freshPings([s],[s.id],t).length,0);
  for(const now of [t-1,t+M5]) assert.equal(freshPings([s],[],now).length,0);
  assert.equal(freshPings([{...s,priority:false}],[],t).length,0);
});
test('signal close only queues, next bar fills once and reserves costs',()=>{
  const b=setup();
  assert.equal(b.open.length,0);
  step(b,t+M5,bars(t+M5),[{...signal(),at:t+M5}]);
  assert.equal(b.open.length,1);
  assert.equal(b.open[0].entry,99.9);
  assert.equal(b.open[0].risk,8);
  assert.equal(b.pending.length,0);
  assert.equal(b.alerts.length,1);
  step(b,t+M5,{},[]);
  assert.equal(b.count,2);
});
test('conservative both-touch stop, gap and profitable short account for turnover',()=>{
  for(const [change,price] of [[{l:92,h:102},101],[{o:104,h:105},104],[{l:93},94]]){
    const b=setup();
    step(b,t+M5,bars(t+M5),[]);
    step(b,t+2*M5,bars(t+2*M5,{BTC:change}),[]);
    const [p]=b.trades;
    assert.equal(p.exit,price);
    assert.ok(Math.abs(b.balance-800-p.qty*(99.9-price-(99.9+price)*.0008))<1e-8);
    assert.equal(metrics(b.trades).win,price===94?100:0);
    assert.equal(b.drawdown>0,price!==94);
  }
});
test('short priority, two positions, no simultaneous reuse of 5x allowance',()=>{
  const b=freshBook();
  step(b,t,bars(),[signal('SOL','long'),signal(),signal('ETH')]);
  step(b,t+M5,bars(t+M5,{SOL:{o:100.1}}),[]);
  assert.deepEqual(b.open.map(p=>p.sym),['BTC','ETH']);
  const c=setup();
  c.pending[0].stop=100.001;
  step(c,t+M5,bars(t+M5,{BTC:{o:99.999,h:100}}),[]);
  assert.ok(Math.abs(c.open[0].notional-4000)<1e-8);
});
test('long target closes above entry and queue rejects changed price',()=>{
  const b=freshBook();
  step(b,t,bars(),[signal('SOL','long'),signal()]);
  step(b,t+M5,bars(t+M5,{SOL:{o:100.1,h:107},BTC:{o:99}}),[]);
  assert.equal(b.trades.length,1);assert.equal(b.trades[0].exit,106);
  assert.ok(b.balance>800);assert.equal(b.open.length,0);
});
test('3% loss allowance includes reserved risk and resets at Los Angeles midnight',()=>{
  const b=setup();b.balance=777;b.pending.push(signal('ETH'));
  step(b,t+M5,bars(t+M5),[]);
  assert.equal(b.open.length,1);assert.equal(b.open[0].risk,1);
  const midnight=Date.UTC(2026,11,26,8);
  assert.notEqual(dayKey(midnight-1),dayKey(midnight));
  const c=setup();c.balance=776;c.through=midnight;
  step(c,midnight+M5,bars(midnight+M5),[]);
  assert.equal(c.dayStart,776);assert.equal(c.open[0].risk,7.76);
});
test('missing or unclosed intervals fail before advancing paper balance',()=>{
  const b=setup();
  assert.throws(()=>step(b,t+M5,bars(t+M5,{BTC:{closed:false}}),[]));
  assert.throws(()=>step(b,t+2*M5,bars(t+2*M5),[]));
  assert.equal(b.through,t);
});
const bar=time=>({t:time,o:100,h:101,l:99,c:100,v:10,closed:true});
test('snapshot cannot read a future bar and rejects internal data gaps',()=>{
  const data={};
  for(const [key,,ms,n] of frames){
    const end=Math.floor(t/ms)*ms;
    data[key]=Array.from({length:n+1},(_,i)=>bar(end+(i-n)*ms));
  }
  const expected=snapshots('BTC',data)(t);
  data.c5.at(-1).c=200;
  assert.deepEqual(snapshots('BTC',data)(t),expected);
  data.c1.splice(10,1);assert.throws(()=>snapshots('BTC',data)(t));
});
test('24h replay checks all five markets, catches up once, makes no orders',async()=>{
  const feed=async(url,opts)=>{
    assert.equal(url,'https://api.hyperliquid.xyz/info');
    const {type,req}=JSON.parse(opts.body);assert.equal(type,'candleSnapshot');
    const rows=[];
    for(let i=req.startTime;i<=req.endTime;i+=TFMS[req.interval]) rows.push(bar(i));
    return {ok:true,json:async()=>rows};
  };
  const b=await runSession(freshBook(),t,24,feed);
  assert.equal(b.checks.length,5);assert.equal(b.count,289);assert.equal(b.through,t);
  assert.equal(b.trades.length,0);assert.equal(metrics([]).win,null);
  await runSession(b,t+M5,0,feed);assert.equal(b.count,290);
});
test('CSV reads quoted prices, rejects duplicate rows and does not invent P&L',()=>{
  const s='symbol,side,entry,exit,net_pnl\r\nBTC,short,"60,000",59000,7.8\r\n';
  const trades=readTrades(s+'ETH,long,2000,,');
  assert.equal(trades[0].entry,60000);assert.equal(trades[1].netPnl,null);
  for(const bad of ['ETH,BUY,20,,','<img>,short,1,,','BTC,short,"60,000",59000,7.8','SOL,long,80,,9'])
    assert.throws(()=>readTrades(s+bad));
});
