// In-memory only. One position or completed round trip per row, never raw fills.
export function readTrades(text){
  const rows=[];
  let field='',row=[],quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if (c==='"'){
      if (quoted && text[i+1]==='"'){field+='"'; i++;}
      else quoted=!quoted;
    } else if(!quoted && (c===',' || c==='\n')){
      row.push(field.trim());field='';
      if(c==='\n'){if(row.some(Boolean)) rows.push(row);row=[];}
    } else field+=c;
  }
  if (quoted) throw Error('Unclosed CSV quote.');
  row.push(field.trim());if(row.some(Boolean)) rows.push(row);
  const cols=rows.shift()?.map(v=>v.toLowerCase().replace(/[^a-z0-9]/g,'')) || [];
  const col=(...names)=>cols.findIndex(c=>names.includes(c));
  const symbol=col('symbol','coin','market','contract','pair'),side=col('side','direction','positionside'),
    entry=col('entry','entryprice','avgentryprice'),exit=col('exit','exitprice','avgexitprice'),
    pnl=col('netpnl','netprofit','netpnlusd');
  if([symbol,side,entry].includes(-1) || !rows.length) throw Error('Use the template headers and add at least one trade.');
  const number=v=>!v?null:/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(v)?Number(v.replaceAll(',','')):NaN;
  const seen=new Set();
  return rows.map((r,i)=>{
    const sym=r[symbol]?.toUpperCase(),dir=r[side]?.toLowerCase();
    const e=number(r[entry]),x=number(r[exit]),net=number(r[pnl]);
    if(r.length!==cols.length || !/^[A-Z0-9_:./-]{1,32}$/.test(sym||'') ||
      !['long','short'].includes(dir) || !Number.isFinite(e) || e<=0 ||
      (x!==null && (!Number.isFinite(x)||x<=0)) || (net!==null && (!Number.isFinite(net)||x===null)))
      throw Error('Check row '+(i+2)+'. Use long or short and plain numeric prices. Net P&L needs an exit.');
    const key=JSON.stringify(r);
    if(seen.has(key)) throw Error('Repeated row '+(i+2)+'. Remove duplicates or add a unique trade ID column.');
    seen.add(key);
    return {sym,side:dir,entry:e,exit:x,netPnl:net};
  });
}
