import {runSession,readCheckpoint} from '../session.js';
import {M5} from '../engine.js';
import {freshBook} from '../paper.js';
import {send,query} from './_util.js';

export default async function handler(req,res){
  const history=query(req).replay==='24h', now=Date.now();
  try {
    const saved=history?null:await readCheckpoint(), checkpoint=saved?.through || null;
    const book=await runSession(saved || freshBook(),now,history?24:0);
    const current=book.through===Math.floor(Date.now()/M5)*M5;
    const alerts=history || !current?[]:book.checks.filter(s=>s.priority);
    const output=query(req).alerts==='1' && !history ? {through:book.through,current,alerts} :
      {history,checkpoint,current,alerts,book};
    return send(res,200,output,history?300:Math.min(45,Math.floor((M5-Date.now()%M5)/1000)),0);
  } catch(err){
    return send(res,503,{error:'practice_unavailable',message:String(err.message).slice(0,140)});
  }
}
