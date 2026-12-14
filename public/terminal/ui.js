'use strict';
(()=>{
 const $=id=>document.getElementById(id),M=Markets, key='kinseso.paper.v2.'+(typeof location==='undefined'?'test':location.hash.slice(1)||'guest');
 const fmt=(n,d=2)=>n.toLocaleString('en-GB',{minimumFractionDigits:d,maximumFractionDigits:d});
 const gb=n=>'£'+fmt(n),px=n=>'£'+fmt(n,n<10?6:2),qty=n=>Number(n.toPrecision(9)).toString();
 const pct=n=>'<span class="'+(n>=0?'up':'down')+'">'+(n>0?'+':'')+fmt(n)+'%</span>';
 const table=(head,rows)=>'<table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 const msg=t=>$('status').textContent=t;
 const mode=['Regular buying','Moving average','Grid','Fast crossover'];
 let s=M.fresh(),k='BTC',side='Buy',page=0,timer=null,data=null,execute;
 try{
   const raw=sessionStorage.getItem(key);
   if(raw&& !/[<>&]/.test(raw)){const last=JSON.parse(raw);if(last.prices.BTC.length===120&&Number.isFinite(last.cash))s=last}
 }catch{msg('Session storage unavailable. Keep this tab open.')}
 const P=()=>M.price(s,k);
 const save=()=>{try{sessionStorage.setItem(key,JSON.stringify(s))}catch{msg('Unable to save. Export your history before leaving.')}};
 function stop(){clearInterval(timer);timer=null;$('play').textContent='▶ Run market'}
 function confirmAction(title,desc,fn){
   stop();$('question').textContent=title;$('details').textContent=desc;execute=fn;$('dialog').showModal()
 }
 $('cancel').onclick=()=>$('dialog').close();
 $('confirm').onclick=()=>{if(!$('dialog').open)return;$('dialog').close();try{execute();save();draw()}catch(e){msg(e.message)}};
 function reference(){
   const type=$('kind').value;
   $('triggerLabel').hidden=type==='Market';
   $('rule').textContent=type==='Market'?'Immediate simulated fill.':('Price must be '+((side==='Buy')===(type==='Limit')?'below':'above')+' the current price. Funds are checked again at execution.');
   const p=type==='Market'?P():Number($('trigger').value);
   try{
     const t=M.quote(s,k,side,Number($('amount').value),p);
     const line=(side==='Buy'?qty(t.units)+' '+k+' received':gb(t.cash)+' received')+' · Fee '+px(t.fee);
     $('quote').textContent=(type==='Market'?'':'Estimate at trigger · ')+line;
     return line
   }catch(e){$('quote').textContent=e.message;return ''}
 }
 function setSide(v){
   side=v;$('buy').classList.toggle('on',v==='Buy');$('sell').classList.toggle('on',v==='Sell');
   $('amountLabel').firstChild.nodeValue=v==='Buy'?'Spend including fee (£)':'Units to sell ('+k+')';
   $('amount').value=v==='Buy'?'100':String(s.hold[k]||'');$('trigger').value='';reference()
 }
 function draw(){
   const val=M.symbols.reduce((a,x)=>a+s.hold[x]*M.price(s,x),0),total=s.cash+val;
   $('stats').innerHTML=[['Portfolio value',gb(total)],['Practice cash',gb(s.cash)],['Holdings',gb(val)],['Total return',pct(total/100-100)]].map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('');
   $('clock').textContent='Step '+s.step;
   $('halt').disabled=!s.bots.length;
   $('ticket').textContent=page===1?k+' trading bot':k+' order';
   $('position').textContent='You hold '+qty(s.hold[k])+' '+k+' · '+gb(s.hold[k]*P());
   $('name').textContent=k+' / GBP';$('price').textContent=px(P());
   const delta=x=>100*(M.price(s,x)/s.prices[x].at(-25)-1);
   $('change').innerHTML=pct(delta(k));
   $('coins').innerHTML=M.symbols.map(x=>'<button class="'+(k===x?'picked':'')+'" data-coin="'+x+'"><div class="row">'+x+' '+pct(delta(x))+'</div><small>'+px(M.price(s,x))+'</small></button>').join('');
   const h=s.prices[k].slice(-Number($('window').value)),lo=Math.min(...h),hi=Math.max(...h);
   const y=v=>20+200*(hi-v)/(hi-lo||1),points=h.map((v,i)=>[10+610*i/(h.length-1),y(v)].join(',')).join(' ');
   const col=P()>=h[0]?'#57e1bc':'#ff91a1';
   $('chart').innerHTML='<svg viewBox="0 0 640 245" role="img" aria-label="Simulated price history"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="'+col+'" stop-opacity=".3"/><stop offset="1" stop-color="'+col+'" stop-opacity="0"/></linearGradient></defs>'+[20,70,120,170,220].map(n=>'<path d="M10 '+n+'H620" stroke="#29394f" stroke-dasharray="5 5"/>').join('')+'<polygon points="10,235 '+points+' 620,235" fill="url(#a)"/><polyline points="'+points+'" stroke="'+col+'" fill="none" stroke-width="3" stroke-linejoin="round"/><circle cx="620" cy="'+y(P())+'" r="5" fill="'+col+'"/></svg>';
   $('range').textContent='Low '+px(lo)+'  ·  High '+px(hi);
   reference();
   const rows=[...s.bots.map((b,i)=>[b.k,mode[b.model]+(b.model===0?' · interval '+(b.interval||5):''),gb(b.left)+' buy budget left','<button data-bot="'+i+'">Stop</button>']),...s.orders.map((o,i)=>[o.k,o.kind+' '+o.side,(o.side==='Buy'?gb(o.n):qty(o.n)+' '+o.k)+' at '+px(o.target),'<button data-order="'+i+'">Cancel</button>'])];
   $('queue').hidden=page>1;
   $('queue').innerHTML='<h2>Bots & pending orders</h2>'+(rows.length?'<div class="scroll">'+table(['Pair','Rule','Details','Action'],rows)+'</div><p>Cash and holdings are shared. Pending orders do not reserve funds. Unfunded orders cancel when triggered.</p>':'<p>No bots or pending orders. Choose Trading bots to create a plan.</p>');
   if(page===2)lab();
   if(page===3){
     $('positions').innerHTML=table(['Asset','Units','Value','Weight'],M.symbols.map(x=>[x,qty(s.hold[x]),gb(s.hold[x]*M.price(s,x)),fmt(100*s.hold[x]*M.price(s,x)/total)+'%']));
     $('summary').textContent=s.log.length+' trades · '+gb(s.log.reduce((a,t)=>a+t.fee,0))+' fees · Showing latest 100';
     $('history').innerHTML=table(['Step','Asset','Side','Source','Units','Price','Fee','Cash change'],s.log.slice(0,100).map(t=>[t.step,t.k,t.side,t.source,qty(t.units),px(t.p),px(t.fee),gb(t.cash)]));
   }
 }
 $('nav').onclick=e=>{
   if(e.target.tagName!=='BUTTON')return;
   [...$('nav').children].forEach((b,i)=>{b.classList.toggle('active',b===e.target);if(b===e.target)page=i});
   $('desk').hidden=page>1;$('manual').hidden=page!==0;$('automation').hidden=page!==1;$('lab').hidden=page!==2;$('portfolio').hidden=page!==3;
   if(page===2){stop();$('asset').value=k}draw()
 };
 $('window').onchange=draw;
 $('coins').onclick=e=>{const b=e.target.closest('button');if(b){k=b.dataset.coin;setSide(side);draw()}};
 $('buy').onclick=()=>setSide('Buy');$('sell').onclick=()=>setSide('Sell');
 $('kind').onchange=reference;$('amount').oninput=reference;$('trigger').oninput=reference;
 $('fractions').onclick=e=>{if(e.target.tagName==='BUTTON'){$('amount').value=String((side==='Buy'?s.cash:s.hold[k])*(parseInt(e.target.textContent)/100));reference()}};
 $('review').onclick=()=>{
   const line=reference();if(!line)return msg($('quote').textContent);
   const o={k,side,n:+$('amount').value,kind:$('kind').value,target:+$('trigger').value};
   confirmAction(o.kind+' '+side+' · '+k,(side==='Buy'?gb(o.n):qty(o.n)+' '+k)+' at '+px(o.kind==='Market'?P():o.target)+'. '+line+(o.kind==='Market'?'.':'. Estimate only. Fills at the next qualifying step.'),()=>{M.order(s,o);msg(o.kind==='Market'?'Practice trade filled. See Portfolio.':'Order queued. Advance the market to check it.')})
 };
 function step(){
   const notes=M.advance(s);if(notes.length)msg(notes.join(' '));save();draw()
 }
 $('speed').onchange=stop;
 $('step').onclick=step;
 $('play').onclick=()=>{if(timer)return stop();timer=setInterval(step,+$('speed').value||3000);$('play').textContent='Ⅱ Pause'};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 $('strategy').onchange=()=>{$('schedule').hidden=$('strategy').selectedIndex!==0;$('strategyInfo').textContent=M.rules[$('strategy').selectedIndex]};$('strategy').onchange();
 $('start').onclick=()=>{
   const m=$('strategy').selectedIndex,n=+$('size').value,b=+$('budget').value,l=+$('loss').value,interval=+$('interval').value||5;
   const schedule=m===0&&n>0?' Up to '+Math.ceil(b/n)+' purchases, starting next step, interval '+interval+' simulated steps. Last purchase can be smaller.':' Existing units may be sold.';
   confirmAction('Start '+mode[m]+' · '+k+'?',gb(n)+' per trade, '+gb(b)+' total buys. Stop at '+l+'% coin drawdown. '+M.rules[m]+schedule,()=>{M.bot(s,k,m,n,b,l,interval);msg('Bot ready. Click +1 step or Run market to execute.')})
 };
 $('halt').onclick=()=>{stop();s.bots=[];msg('All bots stopped. Pending orders remain separate.');save();draw()};
 $('queue').onclick=e=>{
   const d=e.target.dataset;
   if(d.bot!==undefined)s.bots.splice(+d.bot,1);else if(d.order!==undefined)s.orders.splice(+d.order,1);else return;
   msg('Removed from queue.');save();draw()
 };
 $('asset').innerHTML=M.symbols.map(x=>'<option>'+x+'</option>').join('');
 $('rules').textContent=M.rules.join(' ')+' In this comparison each crossover model trades its full available position, grid uses £100 per level, and no drawdown stop applies.';
 function lab(){
   const h=data||s.prices[$('asset').value];
   $('source').textContent=(data?'Imported GBP series':$('asset').value+' · Synthetic market')+' · '+h.length+' prices';
   $('asset').disabled=!!data;
   $('results').innerHTML=table(['Strategy','Final value','Return','Max drawdown','Trades'],['Buy and hold',...mode].map((label,i)=>{
     const r=M.backtest(h,i-1);return [label,gb(r.value),pct(r.value/10-100),fmt(r.dd)+'%',r.count]
   }))
 }
 $('asset').onchange=lab;$('csv').onclick=()=>$('file').click();
 $('file').onchange=async()=>{
   const f=$('file').files[0];if(!f)return;
   try{
     if(f.size>200000)throw Error('CSV must be under 200 KB.');
     const lines=(await f.text()).trim().split(/\r?\n/);
     if(lines.shift().trim().toLowerCase()!=='price')throw Error('Use a single CSV column headed price.');
     const h=lines.map(x=>Number(x.trim()));M.backtest(h,-1);data=h;lab();msg('Imported for comparison only.')
   }catch(e){msg(e.message)}finally{$('file').value=''}
 };
 $('synthetic').onclick=()=>{data=null;lab();msg('Synthetic history selected.')};
 $('export').onclick=()=>{
   const fields=['step','k','side','source','units','p','fee','cash'];
   const blob=new Blob([['step,symbol,side,source,units,price_gbp,fee_gbp,cash_change_gbp',...s.log.map(t=>fields.map(x=>t[x]).join(','))].join('\n')],{type:'text/csv'});
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Kinseso-paper-trades.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 };
 $('reset').onclick=()=>confirmAction('Reset this practice session?','This clears your simulated trades, orders, bots and imported history and restores £10,000.',()=>{s=M.fresh();data=null;msg('Session reset.');setSide('Buy')});
 setSide('Buy');draw()
})();
