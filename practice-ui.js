import {fd,fmtT,fmtD,M5,currentBars} from './engine.js';
import {basket,assess,metrics,freshPings} from './paper.js';
import {readTrades} from './history.js';

export function initPractice({$,esc,money,toast,store,coins,core,pick}){
  const time=t=>fmtD.format(t)+' · '+fmtT.format(t)+' PT';
  const direction=s=>s.side==='short'?'SHORT':'LONG / BUY';
  const color=s=>s.side==='short'?'dn':'up';
  const detail=s=>`${fd(s.entry)} · Stop ${fd(s.stop)} · Target ${fd(s.tgt)}`;
  const name=s=>`<b class="${color(s)}">${esc(s.sym)} · ${direction(s)}</b>`;
  const item=h=>'<div class="labitem">'+h+'</div>';
  const quote=s=>`${(Math.floor(s.net*100)/100).toFixed(2)}R · ${s.volume.toFixed(2)}× volume`;
  const button=s=>`<button data-market="${esc(s.sym)}">${esc(s.sym)} ›</button>`;
  let context,enabled=false,busy=false,last=0,unavailable=[],signals=new Map();
  function beep(){
    if(!enabled || context?.state!=='running') return;
    const osc=context.createOscillator(),g=context.createGain(),t=context.currentTime;
    osc.frequency.value=940;
    g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.17,t+.015);
    g.gain.exponentialRampToValueAtTime(.001,t+.48);
    osc.connect(g).connect(context.destination);osc.start();osc.stop(t+.5);
  }
  $('soundBtn').onclick=async()=>{
    try{
      if(!enabled || context?.state!=='running'){
        context ||= new (window.AudioContext || window.webkitAudioContext)();
        await context.resume();
        if(context.state!=='running') throw Error();
        enabled=true; beep();
        $('pingHelp').textContent='Test ping played. Keep this page open and your volume up. Reloading resets sound.';
      }else{
        enabled=false;
        $('pingHelp').textContent='Sound off. Visual pings stay on.';
      }
      $('soundBtn').textContent=enabled?'Mute sound':'Enable & test sound';
    }catch{
      enabled=false;$('soundBtn').textContent='Retry sound';
      $('pingHelp').textContent='Sound unavailable. Visual pings stay on.';
    }
  };
  const latest=()=>Math.floor(Date.now()/M5)*M5;
  const memory=store.get('sdl_ping_ids',[]);
  let seen=Array.isArray(memory)?memory:[];
  function paint(){
    const allowed=new Set([...basket,...coins()]);
    const live=[...signals.values()].filter(s=>allowed.has(s.sym)).filter(s=>s.at===latest() && s.priority);
    const fresh=freshPings(live,seen,Date.now());
    if(fresh.length && !document.hidden){
      seen=[...fresh.map(s=>s.id),...seen].slice(0,150);
      store.set('sdl_ping_ids',seen);
      beep();toast(fresh.map(s=>s.sym+' '+direction(s)+' · '+quote(s)).join(' / ')+' · See Practice');
    }
    const head=live[0];
    $('pingState').textContent=head?head.sym+' '+direction(head)+(live.length>1?' +'+(live.length-1):''):
      last!==latest()?'Awaiting data':unavailable.length?'Partial check':'No priority setup';
    $('pingState').className=head?color(head):'mut';
    const active=live.map(s=>item(`<div class="labrow">${name(s)} ${button(s)}</div>
      <b>Priority · ${quote(s)}</b><br>Close ${detail(s)}<small>${time(s.at)} · Check current price before studying.</small>`)).join('');
    if($('signals').innerHTML!==active) $('signals').innerHTML=active;
  }
  function inspect(a){
    if(!currentBars(a)) return;
    signals.set(a.sym,assess(a));paint();
  }
  const performance=trades=>{
    const m=metrics(trades);
    return `${m.n} closed · ${money(m.pnl)}${m.n?' · '+m.win.toFixed(1)+'% won':''}`;
  };
  const log=rows=>rows.map(s=>item(`${name(s)} · ${esc(s.kind)}
    <small>${time(s.at)}</small>${esc(s.reason)}
    ${s.entry?'<br>Entry '+detail(s):''}
    ${s.exit?'<br>Exit '+fd(s.exit)+' · Net <b>'+money(s.netPnl)+'</b>':''}`)).join('')||'<p>No trades recorded yet.</p>';
  function dashboard(b){
    const m=metrics(b.trades);
    $('score').innerHTML=`<small>SHARED PAPER BALANCE · USD</small><strong>${money(b.balance)}</strong>
      <small>Started with $800 · ${time(b.started)}</small>
      <div class="labstats"><div><small>Realized P&amp;L</small>${money(m.pnl)}</div><div><small>Max drawdown</small>${(b.drawdown*100).toFixed(2)}%</div>
      <div><small>Estimated costs</small>${money(m.costs)}</div><div><small>Open / queued</small>${b.open.length} / ${b.pending.length}</div></div>
      <b>${m.n} closed</b> · 100-trade review<progress aria-label="100 trade review" max="100" value="${m.n}"></progress>
      ${['short','long'].map(side=>'<small>'+side.toUpperCase()+' · '+performance(b.trades.filter(t=>t.side===side))+'</small>').join('')}`;
    $('checkRows').innerHTML=b.checks.map(s=>item(`<div class="labrow">${button(s)}
      <b class="${s.side?color(s):'mut'}">${s.priority?'Priority · ':''}${s.side?direction(s):'WAIT'}</b></div>
      <small>${esc(s.reason)}</small>`)).join('');
    $('positions').innerHTML=[...b.open,...b.pending].map(s=>item(`${name(s)} · ${s.opened?'Open':'Queued'}
      <small>${time(s.opened||s.at)} · ${s.opened?'Entry':'Signal'} ${detail(s)}</small>`)).join('')||'<p>No open or queued trades.</p>';
    $('journal').innerHTML=log(b.log);
    $('pastSignals').innerHTML=b.alerts.slice(0,10).map(s=>item(`${name(s)}<small>${time(s.at)}</small>
      ${quote(s)}<br>Close ${detail(s)}`)).join('')||'<p>No priority setups recorded yet.</p>';
  }
  async function get(replay=false){
    const res=await fetch('/api/practice'+(replay?'?replay=24h':''),{signal:AbortSignal.timeout(28000)});
    if(!res.ok) throw Error();
    const data=await res.json();
    if(!data.book || data.history!==replay) throw Error();
    return data;
  }
  async function refresh(){
    if(busy || document.hidden) return;
    attempt=Date.now();
    busy=true;$('labUpdate').disabled=true;
    $('labState').textContent='Checking completed candles…';
    const extras=coins().filter(s=>!basket.includes(s));
    unavailable=[];
    const watch=async()=>{
      while(extras.length){
        const sym=extras.shift();
        try{const a=await core(sym);if(!currentBars(a)) throw Error();inspect(a);}
        catch{unavailable.push(sym);signals.delete(sym);}
      }
    };
    const shared=async()=>{
      try{
        const {book,current,checkpoint}=await get();
        dashboard(book);
        const ok=current && book.through===latest();
        $('labState').textContent=(ok?'Checked through ':'Delayed · showing ')+time(book.through)+
          (!checkpoint?' · Preview only, awaiting shared history':Date.now()-checkpoint>7200000?' · Background save delayed':' · Paper only');
        if(!ok){last=0;for(const sym of basket) signals.delete(sym);}
        if(ok){
          last=book.through;
          for(const s of book.checks) signals.set(s.sym,s);
        }
      }catch{
        last=0;
        for(const sym of basket) signals.delete(sym);
        $('labState').textContent='Shared session unavailable. Check again shortly.';
        $('score').textContent='Paper balance unavailable';
        for(const k of ['checkRows','journal','pastSignals','positions']) $(k).textContent='Data unavailable';
      }
    };
    try{
      await Promise.all([shared(),watch(),watch()]);
      $('watchStatus').textContent='In-app alerts cover the five shared markets, watchlist and selected coin.'+
        (unavailable.length?' Unavailable: '+unavailable.join(', '):'');
      paint();
    }finally{busy=false;$('labUpdate').disabled=false;}
  }
  $('pg-practice').onclick=e=>{const s=e.target.closest('[data-market]')?.dataset.market;if(s) pick(s);};
  $('labUpdate').onclick=refresh;
  $('replayBtn').onclick=async()=>{
    $('replayBtn').disabled=true;$('replayOut').textContent='Replaying completed candles…';
    try{
      const {book:b}=await get(true);
      $('replayOut').innerHTML=`<p>${time(b.started)} to ${time(b.through)}</p>
      <b>${performance(b.trades)}</b><p>${b.open.length} open · ${b.pending.length} queued at end</p>`+log(b.log);
    }catch{$('replayOut').textContent='Replay unavailable. Complete candle history is required.';}
    finally{$('replayBtn').disabled=false;}
  };
  $('myHistory').onchange=async e=>{
    const file=e.target.files[0]; if(!file) return;
    const out=$('myResults');
    try{
      if(file.size>2000000) throw Error('Use a CSV smaller than 2 MB.');
      const rows=readTrades(await file.text()),priced=rows.filter(x=>x.netPnl!==null);
      out.innerHTML=`<p>${rows.length} trades · ${rows.filter(r=>!r.exit).length} open · ${priced.length} with net P&amp;L</p>`+
        ['short','long'].map(side=>'<p>'+side.toUpperCase()+' · '+(priced.some(r=>r.side===side)?performance(priced.filter(r=>r.side===side)):'No reported results')+'</p>').join('')+
        '<small>First 50 rows · device only</small>'+rows.slice(0,50).map(s=>item(name(s)+' · '+fd(s.entry)+' → '+(s.exit?fd(s.exit):'Open')+(s.netPnl!==null?' · '+money(s.netPnl):''))).join('');
    }catch(err){out.textContent=err.message;}
    e.target.value='';
  };
  let attempt=0;
  function poll(){
    if(document.hidden) return;
    paint();
    if(last && last!==latest()) $('labState').textContent='Awaiting the next close · last checked '+time(last);
    if(last!==latest() && Date.now()-attempt>60000 && Date.now()-latest()>6000){
      attempt=Date.now();refresh();
    }
  }
  setInterval(poll,10000);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) return;
    if(enabled && context.state!=='running'){
      enabled=false;$('soundBtn').textContent='Enable & test sound';
      $('pingHelp').textContent='Audio paused. Tap to re-enable sound.';
    }
    poll();
  });
  setTimeout(poll,500);
  return {inspect,refresh};
}
