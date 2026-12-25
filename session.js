// Public market data only. Both the scheduled runner and web preview use this replay.
import {basket,frames,replay} from './paper.js';
import {M5,normalizeBars} from './engine.js';
export async function runSession(book,now=Date.now(),hours=0,request=fetch){
  const end=Math.floor(now/M5)*M5;
  const first=book.through!=null?book.through+M5:end-hours*3600000;
  if (first>end) return book;
  const through=Math.min(end,first+288*M5);
  const feeds=Object.fromEntries(basket.map(sym=>[sym,{}]));
  const work=basket.flatMap(sym=>frames.map(([key,interval,ms,n])=>async()=>{
    const startTime=(Math.floor(first/ms)-n)*ms;
    const req={coin:sym,interval,startTime,endTime:through-1};
    const get=()=>request('https://api.hyperliquid.xyz/info',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({type:'candleSnapshot',req}),signal:AbortSignal.timeout(9500)
    });
    let response=await get();
    if (response.status===429 || response.status>=500){
      await new Promise(resolve=>setTimeout(resolve,1200));
      response=await get();
    }
    if (!response.ok) throw Error(sym+' '+interval+' feed unavailable ('+response.status+')');
    const data=await response.json();
    if (!Array.isArray(data) || data.some(b=>(b.s && b.s!==sym)||(b.i && b.i!==interval)))
      throw Error('Unexpected market data');
    feeds[sym][key]=normalizeBars(data,ms,through);
  }));
  async function worker(){while(work.length) await work.shift()();}
  await Promise.all(Array.from({length:4},worker));
  return replay(book,feeds,first,through);
}
export function validateBook(b){
  if (b?.version!==1 || !Number.isSafeInteger(b.through) || b.through%M5!==0 ||
      !Number.isFinite(b.balance) || !Array.isArray(b.trades) || !Array.isArray(b.open))
    throw Error('Invalid practice checkpoint');
  return b;
}
export async function readCheckpoint(){
  const res=await fetch('https://raw.githubusercontent.com/glamtistop/trading/radar-paper-data/session.json',{
    signal:AbortSignal.timeout(6500),cache:'no-store'
  });
  if (res.status===404) return null;
  if (!res.ok) throw Error('Practice checkpoint unavailable');
  return validateBook(await res.json());
}
