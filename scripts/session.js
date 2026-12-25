// Only a simulated, fixed-basket ledger is published. Never load browser or user data.
import {freshBook} from '../paper.js';
import {runSession,validateBook} from '../session.js';
import {H1} from '../engine.js';
const branch='radar-paper-data';
const base='https://api.github.com/repos/glamtistop/trading';
async function github(path,body){
  const r=await fetch(base+path,{method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  if (r.status===404 && !body) return null;
  if(!r.ok) throw Error('Could not access simulation storage '+r.status+' '+path);
  return r.json();
}
const ref=await github('/git/ref/heads/'+branch);
const file=ref && await github('/contents/session.json?ref='+branch);
if(ref && !file) throw Error('Missing session on existing branch. Refusing to reset.');
const existing=file && validateBook(JSON.parse(Buffer.from(file.content,'base64').toString()));
const book=existing || freshBook();
const previous=book.through, events=JSON.stringify([book.pending,book.log[0],book.alerts[0]]);
await runSession(book);
console.log('Closed through',new Date(book.through).toISOString(),'· simulated trades',book.trades.length);
if (!previous || book.through-previous>=H1 || events!==JSON.stringify([book.pending,book.log[0],book.alerts[0]])){
  const tree=await github('/git/trees',{tree:[
    {path:'session.json',mode:'100644',type:'blob',content:JSON.stringify(book)+'\n'}]});
  const commit=await github('/git/commits',{message:'Paper checkpoint · '+new Date(book.through).toISOString(),
    tree:tree.sha,parents:ref?[ref.object.sha]:[]});
  if(!ref) await github('/git/refs',{ref:'refs/heads/'+branch,sha:commit.sha});
  else {
    const r=await fetch(base+'/git/refs/heads/'+branch,{method:'PATCH',headers:{
      Authorization:'Bearer '+process.env.GITHUB_TOKEN,'Content-Type':'application/json'},
      body:JSON.stringify({sha:commit.sha,force:false})});
    if(!r.ok) throw Error('Checkpoint update failed '+r.status);
  }
}
