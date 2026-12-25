/* ---------- engine ---------- */
const H1 = 3600e3, H4 = 4*H1, M15 = 900e3, M5 = 300e3, TFMS = {'4h':H4,'1h':H1,'15m':M15,'5m':M5};
const neg = cs => cs.map(c => ({t:c.t, o:-c.o, h:-c.l, l:-c.h, c:-c.c, v:c.v, closed:c.closed}));
function swings(cs, k, tf){
  const out = [];
  for (let i = k; i < cs.length - k; i++){
    if (!cs[i+k].closed) continue;
    let hi = true, lo = true;
    for (let j = i-k; j <= i+k; j++){ if (j === i) continue;
      if (!cs[j].closed || cs[j].h >= cs[i].h) hi = false;
      if (!cs[j].closed || cs[j].l <= cs[i].l) lo = false;
    }
    if (!cs[i].closed) continue;
    const conf = cs[i+k].t + tf;
    if (hi) out.push({type:'H', t:cs[i].t, p:cs[i].h, conf});
    if (lo) out.push({type:'L', t:cs[i].t, p:cs[i].l, conf});
  }
  return out;
}
function trendOf(cs, k, tf){
  const sw = swings(cs, k, tf), hs = sw.filter(x => x.type === 'H'), ls = sw.filter(x => x.type === 'L');
  if (hs.length < 2 || ls.length < 2) return null;
  const [h0, h1] = hs.slice(-2), [l0, l1] = ls.slice(-2);
  return {dir: h1.p > h0.p && l1.p > l0.p ? 'up' : h1.p < h0.p && l1.p < l0.p ? 'down' : 'mixed', hs:[h0.p,h1.p], ls:[l0.p,l1.p]};
}
const rvol = (cs, n=20) => cs.map((c,i) => { if (i < n) return null; let s = 0; for (let j = i-n; j < i; j++) s += cs[j].v; return s > 0 ? c.v/(s/n) : null; });
function levelScan(cs, L, from, rv, volX, tolPct){
  const tol = Math.abs(L)*tolPct/100, ev = []; let st = null;
  for (let i = 0; i < cs.length; i++){
    const b = cs[i]; if (b.t < from) continue; if (!b.closed) break;
    if (st === null) st = (cs[i-1]?.c ?? b.c) > L ? 'pre' : 'below';
    // A light crossing needs a reset. Volume on a later continuation is not a break.
    if (st === 'weak' && b.c > L) continue;
    if (st === 'pre'){ if (b.c <= L) st = 'below'; continue; }
    if (st === 'below' || st === 'weak'){
      if (b.c > L){ const strong = rv[i] != null && rv[i] >= volX; st = strong ? 'broken' : 'weak'; ev.push({t:b.t, e: strong ? 'break' : 'weakbreak', rv:rv[i], i}); continue; }
      if (st === 'weak') st = 'below';
      if (b.h > L) ev.push({t:b.t, e:'fake', i});
      continue;
    }
    if (b.c <= L){ ev.push({t:b.t, e: st === 'held' ? 'lost' : 'failed', i}); st = 'below'; continue; }
    if (st === 'broken' && b.l <= L + tol){ ev.push({t:b.t, e:'held', i}); st = 'held'; }
  }
  return {st: st || 'below', ev};
}
function higherLow(c4, k){
  const cs = c4.filter(c => c.closed); if (cs.length < 4*k+6) return {state:'none'};
  const sw = swings(cs, k, H4), H = sw.filter(x => x.type === 'H').pop(); if (!H) return {state:'none'};
  const L1 = sw.filter(x => x.type === 'L' && x.t < H.t).pop(); if (!L1) return {state:'none'};
  const hi = cs.findIndex(c => c.t === H.t); let st = 'pullback', pl = Infinity, plI = -1, confT = null;
  for (let j = hi+1; j < cs.length; j++){ const b = cs[j];
    if (b.l <= L1.p){ st = 'broken'; break; }
    if (st === 'pullback'){ if (b.l < pl){ pl = b.l; plI = j; } else if (plI >= 0 && b.c > cs[plI].h){ st = 'turned'; confT = b.t; } if (b.c > H.p) st = 'running'; }
    else { if (b.c < pl){ st = 'pullback'; confT = null; pl = b.l; plI = j; } else if (b.c > H.p) st = 'running'; } }
  return {state:st, confT, fresh: !!confT && confT >= cs[cs.length-1].t - 2*H4, L1:L1.p, pl: isFinite(pl) ? pl : null, trigger: plI >= 0 ? cs[plI].h : null};
}
function structure(c4, c1, P){
  const C4 = c4.filter(c => c.closed), C1 = c1.filter(c => c.closed);
  if (C4.length < 20 || C1.length < 30) return {none:'Not enough candles yet.'};
  const sw = swings(c4, P.k, H4), hs = sw.filter(x => x.type === 'H'), ls = sw.filter(x => x.type === 'L');
  if (hs.length < 2 || ls.length < 2) return {none:'Not enough 4h swings to map the trend.'};
  const [h0, h1] = hs.slice(-2), [l0, l1] = ls.slice(-2);
  const trend = h1.p > h0.p && l1.p > l0.p ? 'up' : h1.p < h0.p && l1.p < l0.p ? 'down' : 'mixed';
  const rv = rvol(c1, 20), now = C1[C1.length-1].t;
  const res = levelScan(c1, h1.p, h1.conf, rv, P.volX, P.tol);
  const sup = levelScan(neg(c1), -l1.p, l1.conf, rv, P.volX, P.tol);
  const last = (r, e) => r.ev.filter(x => e.includes(x.e)).pop();
  const out = {trend, S:l1.p, R:h1.p, lowerHigh: h1.p < h0.p, hs:[h0.p,h1.p], ls:[l0.p,l1.p], sig:[], hl: higherLow(c4, P.k), sw4: sw, rv, res, sup, now};
  const add = (key, t, extra) => out.sig.push(Object.assign({key, t}, extra || {}));
  if (sup.st === 'held') add('reject', last(sup,['held']).t, {rv:(last(sup,['break'])||{}).rv});
  else if (sup.st === 'broken'){ const x = last(sup,['break']); add('brokeDown', x.t, {rv:x.rv}); }
  if (res.st === 'held') add('holdUp', last(res,['held']).t, {rv:(last(res,['break'])||{}).rv});
  else if (res.st === 'broken'){ const x = last(res,['break']); add('brokeUp', x.t, {rv:x.rv}); }
  else if (res.st === 'weak' || (res.st === 'below' && last(res,['failed','lost']) && last(res,['failed','lost']).t >= now - 6*H1)){ const x = last(res,['failed','lost','weakbreak']); if (x) add('contested', x.t); }
  const fk = last(sup, ['fake','failed']);
  if (fk && fk.t >= now - 12*H1 && (sup.st === 'below' || sup.st === 'pre')) add('reclaim', fk.t);
  if (out.hl.state === 'turned' && out.hl.fresh) add('hlTurn', out.hl.confT);
  else if (out.hl.state === 'pullback') add('hlWatch', null);
  const pr = {reject:0, holdUp:0, brokeUp:1, brokeDown:1, contested:2, reclaim:2, hlTurn:3, hlWatch:4};
  out.sig.sort((a,b) => pr[a.key] - pr[b.key] || (b.t||0) - (a.t||0));
  return out;
}


const fmtT = new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit'});

const fmtD = new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',month:'short',day:'numeric'});
const pt = t => (fmtD.format(t) === fmtD.format(Date.now()) ? '' : fmtD.format(t) + ', ') + fmtT.format(t) + ' PT';
const fp = p => p == null || !isFinite(p) ? '—' : Number(p).toLocaleString('en-US',{maximumFractionDigits: Math.abs(p) >= 1000 ? 0 : Math.abs(p) >= 10 ? 2 : Math.abs(p) >= 1 ? 3 : 6});
const fd = p => p == null || !isFinite(p) ? '—' : '$' + fp(p);

const E = (code, msg) => Object.assign(new Error(msg || code), {code});

function normalizeBars(arr, ms, requested){
  const bucket = Math.floor(requested/ms)*ms;
  const cs = arr.map(r => {
    const c = {t:+r.t,o:+r.o,h:+r.h,l:+r.l,c:+r.c,v:+r.v};
    if (!Object.values(c).every(Number.isFinite) || c.t%ms || c.l <= 0 ||
        c.l > Math.min(c.o,c.c) || c.h < Math.max(c.o,c.c) ||
        r.v == null || r.v === '' || c.v < 0) throw E('format');
    return {...c,closed:c.t < bucket};
  }).sort((a,b) => a.t-b.t);
  if (cs.some((c,i) => i && c.t === cs[i-1].t)) throw E('format');
  if (cs.filter(c => c.closed).at(-1)?.t !== bucket-ms || cs.at(-1).t > bucket) throw E('stale');
  return cs;
}

const P = {k:2, volX:1.5, tol:0.3};
const READ = {
  reject:['Drop could continue','dn','short','It closed below support on stronger volume, bounced, and was rejected at that level. Old support is acting as resistance.'],
  holdUp:['Trend may be changing up','up','long','It closed above the latest swing high on stronger volume and held it on the pullback.'],
  brokeUp:['Broke resistance · watch the pullback','am','long','A 1h close above the latest swing high on stronger volume. The first pullback shows whether buyers defend it.'],
  brokeDown:['Broke support · watch the bounce','am','short','A 1h close below support on stronger volume. If the bounce is rejected there, the drop could continue.'],
  contested:['Contested at resistance','am','long','Price broke the latest swing high but a later 1h candle closed back below it, or the break came on light volume.'],
  reclaim:['Support reclaimed','up','long','Price dipped below support and closed back above it within the last 12 hours.'],
  hlTurn:['Higher low turned up','up','long','The 4h pullback stayed above the previous swing low and a 4h candle closed back up.'],
  hlWatch:['Pulling back above the prior low','am','long','The 4h pullback is still above the previous swing low. Watch for a 4h close back up.'],
  none:['No signal','mut',null,'No qualifying setup yet.']
};
const BASE = s => s.includes(':') ? s.split(':')[1] : s;
function levelsOf(a){ const s1 = swings(a.c1.filter(c => c.closed).slice(-96), 2, H1); return (a.st.sw4 || []).concat(s1).map(x => x.p); }
function sideStatus(r, now){
  const ev = r.ev, le = ev[ev.length-1];
  if (r.st === 'held') return 'Confirmed';
  if (le && (le.e === 'failed' || le.e === 'lost') && le.t >= now - 12*H1) return 'Failed';
  return 'Watching';
}
function checklist(r, side){
  if (r.st === 'below' || r.st === 'pre'){
    const word = side === 'bull' ? 'above' : 'below';
    const last = r.ev.at(-1);
    const failed = last && ['lost','failed'].includes(last.e);
    return [{ok:failed ? false : null, t: failed ? `Previous setup failed at ${pt(last.t+H1)}. Wait for a fresh break.` :
      r.st === 'pre' ? 'Already beyond the level when tracking began. Wait for a reset.' : `Waiting for a 1h close ${word} the level.`}];
  }
  const ev = r.ev, br = ev.filter(x => x.e === 'break' || x.e === 'weakbreak').pop(), held = ev.filter(x => x.e === 'held').pop(), bad = ev.filter(x => x.e === 'failed' || x.e === 'lost').pop();
  const word = side === 'bull' ? 'above' : 'below';
  const out = [];
  out.push(br ? {ok:true, t:`A 1h candle closed ${word} the level (${pt(br.t + H1)}).`} : {ok:null, t:`No 1h close ${word} the level yet.`});
  out.push(br ? (br.e === 'break' ? {ok:true, t:`Volume ${br.rv.toFixed(2)}× its 20-bar average, meeting the 1.5× minimum.`} : {ok:false, t:`Volume ${br.rv != null ? br.rv.toFixed(2) + '×' : 'n/a'}, under the 1.5× bar. Light-volume breaks don't count.`}) : {ok:null, t:'Volume check waits for a close through the level.'});
  const rt = side === 'bull' ? 'held the level on the first retest' : 'was rejected at the level on the first retest';
  if (held && br && held.t > br.t && r.st === 'held') out.push({ok:true, t:`Price ${rt} (${pt(held.t + H1)}).`});
  else if (bad && br && bad.t > br.t) out.push({ok:false, t:`Price closed back ${side === 'bull' ? 'below' : 'above'} the level (${pt(bad.t + H1)}). Setup failed.`});
  else out.push({ok:null, t:br && br.e === 'break' ? 'Retest pending: wait for a pullback to the level.' : 'Retest pending.'});
  return out;
}
function scenarios(a){
  const st = a.st; if (st.none) return null;
  const c1 = a.c1.filter(c => c.closed), px = +(a.q.markPrice ?? c1[c1.length-1].c), lv = levelsOf(a), now = st.now;
  const mk = (side) => {
    const bull = side === 'bull', trig = bull ? st.R : st.S, r = bull ? st.res : st.sup;
    const tg = bull ? lv.filter(p => p > trig*1.003).sort((x,y) => x-y)[0] : lv.filter(p => p < trig*0.997).sort((x,y) => y-x)[0];
    const iv = bull ? lv.filter(p => p < trig*0.995).sort((x,y) => y-x)[0] : lv.filter(p => p > trig*1.005).sort((x,y) => x-y)[0];
    const inv = iv != null ? iv * (bull ? 0.999 : 1.001) : (bull ? st.S*0.999 : st.R*1.001);
    const risk = Math.abs(trig - inv);
    const placeholder = tg == null, tgt = tg != null ? tg : (bull ? trig + 2*risk : trig - 2*risk);
    const reward = Math.abs(tgt - trig), rr = risk > 0 ? reward/risk : 0;
    let status = sideStatus(r, now), via = ''; const raw = status;
    if (bull && st.hl.state === 'turned' && st.hl.fresh && status !== 'Confirmed'){ status = 'Confirmed'; via = 'via the 4h higher-low turn'; }
    return {side, trig, tgt, inv, risk, reward, rr, placeholder, status, raw, via, room: tgt - px, roomPct: (tgt - px)/px*100, chk: checklist(r, side),
      why: bull ? `Confirm level ${fd(trig)} is the latest 4h swing high. Target ${fd(tgt)} is ${placeholder ? 'a 2R placeholder (no marked level in range)' : 'the next marked swing level above'}. The setup fails at ${fd(inv)}, just under ${iv != null ? 'the nearest swing low below the trigger' : 'support'}.`
        : `Confirm level ${fd(trig)} is the latest 4h swing low. Target ${fd(tgt)} is ${placeholder ? 'a 2R placeholder (no marked level in range)' : 'the next marked swing level below'}. The setup fails at ${fd(inv)}, just above ${iv != null ? 'the nearest swing high above the trigger' : 'resistance'}.`};
  };
  return {bull: mk('bull'), bear: mk('bear'), px};
}

// Filter confirmed structures using completed candles only. Live quotes are never entry evidence.
function strictRead(a,base){
  const {st,sc} = a;
  const wait = (brief,txt=brief) => ({label:'WAIT',cls:'am',brief,txt});
  if (!sc) return wait(st.none || 'Insufficient history');
  if (base.label === 'WAIT'){
    const conflict = sc.bull.status === 'Confirmed' && sc.bear.status === 'Confirmed';
    if (conflict) return wait('Conflicting setups',base.txt);
    const stages = [st.sup.st,st.res.st];
    return wait(stages.includes('broken') ? 'Waiting for the retest' :
      stages.includes('weak') ? 'Break lacks volume' : 'Waiting for a confirmed break',base.txt);
  }
  const long = base.label === 'BUY', dir = long ? 1 : -1, want = long ? 'up' : 'down';
  const setup = long ? sc.bull : sc.bear, scan = long ? st.res : st.sup;
  if (scan.st !== 'held') return wait('Higher low only · retest required',
    `The higher low is worth watching. Strict mode still needs a high-volume 1h break above ${fd(st.R)} and a held retest.`);
  const held = scan.ev.filter(x => x.e === 'held').at(-1);
  if (!held || st.now-held.t > H1) return wait('Retest is too old','The retest is outside the last two completed 1h candles. Wait for a new setup.');
  const off = [['4h',st.trend],['1h',a.t1?.dir],['15m',a.t15?.dir]].filter(([,d]) => d !== want);
  if (off.length) return wait(`${off.map(([tf])=>tf).join(' / ')} trend mismatch`,
    `The retest passed. Strict mode needs the 4h, 1h and 15m trends to point ${want}. Still waiting on ${off.map(([tf])=>tf).join(', ')}.`);
  const close = held.t + H1;
  const recent = a.c5.filter(b => b.closed && b.t + M5 >= close);
  const last = recent.at(-1), retest = a.c1.find(c => c.t === held.t && c.closed);
  if (!retest || !last || last.t + M5 < st.now + H1 || recent[0].t + M5 !== close || recent.some((b,i)=> i && b.t-recent[i-1].t !== M5))
    return wait('Missing 5m or retest data');
  const entry = last.c, level = setup.trig;
  if (recent.some(b => (b.c-level)*dir <= 0)) return wait('Retest level lost','A completed 5m candle lost the retest level. Wait for a new setup.');
  if ((entry-level)*dir > level*P.tol/100) return wait('Outside the entry zone',
    `The last 5m close at ${fd(entry)} was more than ${P.tol}% past ${fd(level)}. Wait for a closer price.`);
  const stop = long ? Math.min(setup.inv,retest.l*.999) : Math.max(setup.inv,retest.h*1.001);
  const target = levelsOf(a).filter(p => (p-level)*dir > 0).sort((x,y)=>(x-y)*dir)[0];
  if (!target) return wait('No marked target','There is no confirmed swing ahead. Strict mode excludes projected targets.');
  if (!(stop > 0 && (entry-stop)*dir > 0 && (target-entry)*dir > 0) ||
      recent.slice(1).some(b => long ? b.h >= target || b.l <= stop : b.l <= target || b.h >= stop))
    return wait('Target or stop already reached','The price moved past a setup boundary. Wait for a fresh setup.');
  // Stable per-side assumptions, independent of live funding and editable calculator inputs.
  const net = paperEstimate({e:entry,s:stop,t:target,dir,risk:1,lev:1,fee:.0006,slip:.0002,hrs:0,f:0}).net;
  const ratio = (Math.floor(net*100)/100).toFixed(2)+'R';
  if (!Number.isFinite(net) || net < 2) return wait('Less than 2R after costs',
    `The next swing at ${fd(target)} leaves ${ratio} after estimated fees and slippage. Strict mode requires 2R.`);
  return {...base,brief:`${ratio} · 5m close ${fmtT.format(last.t+M5)} PT`,
    txt:`The 4h, 1h and 15m trends agree. The retest held at ${fd(level)}. Last 5m close ${fd(entry)}, paper stop ${fd(stop)}, first swing target ${fd(target)} (${ratio}).`,
    net,level,confirmedAt:close,volume:scan.ev.filter(x => x.e === 'break').at(-1)?.rv,asOf:last.t+M5,
    paper:{side:long ? 'long':'short',entry,stop,tgt:target}};
}
function baseRead(a){
  const sc = a.sc, st = a.st, sym = BASE(a.sym);
  if (!sc) return {label:'WAIT', cls:'am', txt: st.none || 'Not enough data.'};
  const bu = sc.bull.status === 'Confirmed', be = sc.bear.status === 'Confirmed';
  if (bu && !be) return {label:'BUY', cls:'up', txt: sc.bull.via ? `${sym}'s 4h pullback held above the previous swing low (${fd(st.hl.L1)}) and a 4h candle closed back up, so the bounce setup is confirmed. It fails on a 4h close below ${fd(st.hl.pl)}. The separate breakout still needs a held retest.` : `${sym} closed above ${fd(sc.bull.trig)} on stronger volume and held it on the retest, so the breakout setup is confirmed. It fails on a 1h close back below ${fd(sc.bull.trig)}.`};
  if (be && !bu) return {label:'SELL', cls:'dn', txt:`${sym} closed below ${fd(sc.bear.trig)} on stronger volume and was rejected on the retest, so the breakdown setup is confirmed. It fails on a 1h close back above ${fd(sc.bear.trig)}.`};
  if (bu && be) return {label:'WAIT', cls:'am', txt:'Both directions are confirmed. Wait for one setup to fail.'};
  if (st.sup.st === 'weak' || st.res.st === 'weak'){
    const down = st.sup.st === 'weak';
    return {label:'WAIT', cls:'am', txt:`The 1h move ${down ? 'below' : 'above'} ${fd(down ? st.S : st.R)} lacked confirmed volume. Wait for a reset and a new crossing on at least 1.5× average volume.`};
  }
  if (st.sup.st === 'broken' || st.res.st === 'broken'){
    const down = st.sup.st === 'broken', level = fd(down ? st.S : st.R);
    return {label:'WAIT', cls:'am', txt:`The 1h break ${down ? 'below' : 'above'} ${level} had enough volume. Watch for a return within ${P.tol}% and a 1h close ${down ? 'below' : 'above'} that level.`};
  }
  const bounce = a.t1 && a.t1.dir === 'up' && st.trend === 'down';
  return {label:'WAIT', cls:'am', txt: bounce ? `${sym} is bouncing on the 1-hour chart inside a 4-hour downtrend. Watch for a strong 1h break and retest at ${fd(sc.bull.trig)} or ${fd(sc.bear.trig)}.`
    : `${sym} hasn't confirmed either way. Watch for a high-volume break below ${fd(sc.bear.trig)} or above ${fd(sc.bull.trig)}, then a retest.` };
}


function currentBars(a, now = Date.now()){
  return [['c4',H4],['c1',H1],['c15',M15],['c5',M5]].every(([k,ms]) =>
    a[k].filter(c => c.closed).at(-1)?.t === (Math.floor(now/ms)-1)*ms);
}


function paperEstimate({e,s,t,dir,risk,lev,fee,slip,hrs,f}){
  const d = (e-s)*dir, rw = (t-e)*dir, carry = hrs ? e*f*hrs*dir : 0;
  const qty = risk / (d + (e+s)*(fee+slip) + Math.max(0,carry));
  const notional = qty*e, fees = qty*(e+s)*fee, sl = qty*(e+s)*slip, fund = qty*carry;
  const cost = fees+sl+fund, loss = d*qty+cost, gain = qty*(rw-(e+t)*(fee+slip)-carry);
  return {qty,notional,margin:notional/lev,gain,loss,bad:loss+s*.001*qty,
    rr:rw/d,net:gain/loss,fees,sl,fund,cost};
}

export { H1,H4,M15,M5,TFMS,neg,swings,trendOf,rvol,levelScan,higherLow,structure,fmtT,fmtD,pt,fp,fd,E,normalizeBars,P,READ,BASE,levelsOf,sideStatus,checklist,scenarios,strictRead,baseRead,currentBars,paperEstimate };
