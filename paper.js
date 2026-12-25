import {M5,H1,H4,M15,structure,trendOf,scenarios,strictRead,baseRead,P,paperEstimate} from './engine.js';

export const basket = ['BTC','ETH','SOL','HYPE','XRP'];
const fee=.0006, slip=.0002;
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'});
export const dayKey=t=>dayFormat.format(t);
export function freshBook(){
  return {version:1,started:null,through:null,balance:800,peak:800,drawdown:0,day:null,dayStart:800,
    trades:[],open:[],pending:[],seen:{},log:[],alerts:[],checks:[],count:0};
}
export function assess(a){
  const o=strictRead(a,baseRead(a));
  const s={sym:a.sym,label:o.label,reason:o.brief,priority:false};
  if (!o.paper) return s;
  const {side,entry,stop,tgt}=o.paper;
  const priority = o.net>=3 && o.volume>=2 && a.t5?.dir===(side==='short'?'down':'up');
  return {...s,side,entry,stop,tgt,priority,net:o.net,volume:o.volume,level:o.level,at:o.asOf,
    id:[a.sym,side,o.confirmedAt].join('-'),reason:o.txt};
}
export function freshPings(signals,seen,now){
  return signals.filter(s=>s.priority && s.id && !seen.includes(s.id) && s.at<=now && now-s.at<M5);
}
function log(book,x){
  book.log.unshift(x);
  book.log.length=Math.min(120,book.log.length);
}
function openAt(book,s,bar){
  const entry=bar.o, d=s.side==='short'?-1:1;
  const omit=reason=>log(book,{at:bar.t,sym:s.sym,side:s.side,kind:'Skipped',reason});
  if (book.open.some(p=>p.sym===s.sym)) return omit('Already in this market.');
  if (book.open.length>=2) return omit('Two positions already open.');
  if ((entry-s.level)*d<=0 || Math.abs(entry-s.level)>s.level*.003 ||
      (entry-s.stop)*d<=0 || (s.tgt-entry)*d<=0) return omit('Next open outside the setup.');
  const reserved=book.open.reduce((n,p)=>n+p.risk,0);
  const budget=Math.min(book.balance*.01,book.balance-book.dayStart*.97-reserved);
  if (!(budget>.001)) return omit('Daily loss allowance reserved or used.');
  const used=book.open.reduce((n,p)=>n+p.notional,0);
  const available=book.balance*5-used;
  if (available<=0) return omit('5× exposure limit reached.');
  const est=paperEstimate({e:entry,s:s.stop,t:s.tgt,dir:d,risk:budget,lev:5,fee,slip,hrs:0,f:0});
  if (!(est.net>=2)) return omit('Next open leaves less than 2R.');
  const qty=Math.min(available/entry,est.qty);
  const risk=budget*qty/est.qty;
  const pos={...s,entry,net:est.net,qty,risk,notional:entry*qty,opened:bar.t};
  book.open.push(pos);
  log(book,{...pos,kind:'Opened',at:bar.t,reason:'Strict retest and aligned trends. Filled at the next 5m open.'});
}
function exitAt(book,p,b){
  const d=p.side==='short'?-1:1;
  const stopped=d>0?b.l<=p.stop:b.h>=p.stop;
  const hit=d>0?b.h>=p.tgt:b.l<=p.tgt;
  if (!stopped && !hit) return false;
  const gap=(b.o-p.stop)*d<0;
  const exit=gap?b.o:stopped?p.stop:p.tgt;
  const gross=(exit-p.entry)*p.qty*d, turnover=p.qty*(p.entry+exit);
  const fees=turnover*fee,slippage=turnover*slip,netPnl=gross-fees-slippage;
  const reason=gap?'Gap through stop':stopped&&hit?'Both touched · stop counted first':stopped?'Stop reached':'Target reached';
  const trade={...p,closed:b.t+M5,exit,reason,fees,slippage,netPnl};
  book.balance+=netPnl;
  book.peak=Math.max(book.peak,book.balance);
  book.drawdown=Math.max(book.drawdown,(book.peak-book.balance)/book.peak);
  book.trades.push(trade);
  log(book,{...trade,at:trade.closed,kind:'Closed'});
  return true;
}
// Each step processes only a complete 5m interval. New decisions cannot fill in that interval.
export function step(book,at,bars,checks){
  if (book.through!==null && at<=book.through) return;
  if (book.through!==null && at!==book.through+M5) throw Error('Missing interval');
  const symbols=[...book.open,...book.pending,...checks].map(x=>x.sym);
  if (symbols.some(k=>!bars[k]?.closed || bars[k].t!==at-M5)) throw Error('Missing closed bar');
  if (!book.started) book.started=at;
  const day=dayKey(at-M5);
  if (day!==book.day){book.day=day;book.dayStart=book.balance;}
  for (const s of book.pending) openAt(book,s,bars[s.sym]);
  book.pending=[];
  book.open=book.open.filter(p=>!exitAt(book,p,bars[p.sym]));
  book.checks=checks;
  const qualified=checks.filter(s=>s.id && s.at===at);
  for (const s of qualified.sort((a,b)=>Number(b.side==='short')-Number(a.side==='short') || b.net-a.net)){
    if (s.priority && !book.alerts.some(x=>x.id===s.id)){
      book.alerts.unshift(s); book.alerts.length=Math.min(book.alerts.length,80);
    }
    if (book.seen[s.sym]===s.id) continue;
    book.seen[s.sym]=s.id;
    book.pending.push(s);
  }
  book.through=at;book.count++;
}
export const frames=[['c4','4h',H4,120],['c1','1h',H1,168],['c15','15m',M15,200],['c5','5m',M5,150]];
export function snapshots(sym,series){
  const state={sym},last={};
  return at=>{
    const dirty={};
    for (const [key,,ms,n] of frames){
      const end=Math.floor(at/ms)*ms;
      if (last[key]===end) continue;
      const bars=series[key].filter(c=>c.closed && c.t+ms<=end).slice(-n);
      if (bars.length!==n || bars.some((c,i)=>c.t!==end-(n-i)*ms)) throw Error('Incomplete '+sym+' '+key+' history');
      state[key]=bars;last[key]=end;dirty[key]=true;
    }
    const bar=state.c5.at(-1);
    if (dirty.c4 || dirty.c1){
      state.q={markPrice:bar.c};
      state.st=structure(state.c4,state.c1,P);
      state.sc=scenarios(state);state.t1=trendOf(state.c1,2,H1);
    }
    if (dirty.c15) state.t15=trendOf(state.c15,2,M15);
    state.t5=trendOf(state.c5,2,M5);
    return {check:assess(state),bar};
  };
}
export function replay(book,feeds,first,through){
  const readers=Object.entries(feeds).map(([sym,data])=>[sym,snapshots(sym,data)]);
  if(!readers.length) throw Error('No markets');
  for (let at=first;at<=through;at+=M5){
    const bars={},checks=[];
    for (const [sym,read] of readers){
      const {check,bar}=read(at);bars[sym]=bar;checks.push(check);
    }
    step(book,at,bars,checks);
  }
  return book;
}
export function metrics(trades){
  const n=trades.length;
  return {n,win:n?100*trades.filter(t=>t.netPnl>0).length/n:null,
    pnl:trades.reduce((a,t)=>a+t.netPnl,0),
    costs:trades.reduce((a,t)=>a+t.fees+t.slippage,0)};
}
