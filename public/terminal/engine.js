'use strict';
const Markets = (() => {
 const assets={BTC:56000,ETH:2700,SOL:120,XRP:1.75,ADA:.54,DOGE:.14};
 const symbols=Object.keys(assets), fee=.001;
 const rules=[
 'Regular buying buys a fixed GBP amount at your chosen interval (five steps in the lab) until the buy budget runs out.',
 'Moving average buys when the 5-step average crosses above the 20-step average and sells on the reverse crossover.',
 'Grid buys after a 2% fall from the reference price and sells after a 2% rise. Each fill resets the reference.',
 'Fast crossover trades on a 2-step versus 5-step average crossover. Shorter windows can cause more trades and fees.'
 ];
 const price=(s,k)=>s.prices[k].at(-1);
 const valid=x=>Number.isFinite(x)&&x>0;
 function fresh(){
   const s={cash:10000,hold:{},prices:{},log:[],bots:[],orders:[],step:0,seed:72891};
   for(const k of symbols){s.hold[k]=0;s.prices[k]=[assets[k]]}
   for(let i=0;i<119;i++) move(s);
   return s;
 }
 function move(s){
   const random=()=>((s.seed=Math.imul(s.seed,1664525)+1013904223>>>0)/4294967296)-.5;
   const market=random()*.018;
   for(const k of symbols){
     const p=price(s,k), h=s.prices[k];
     h.push(Math.max(.0001,Math.min(1e8,p*(1+market+random()*.035))));
     if(h.length>120)h.shift();
   }
 }
 function quote(s,k,side,n,p=price(s,k)){
   if(!valid(n)||!valid(p)||!symbols.includes(k)||!['Buy','Sell'].includes(side)) throw Error('Enter a positive amount.');
   const buy=side==='Buy', gross=buy?n:n*p;
   if(!valid(gross)||gross<.00000001)throw Error('Amount too small or outside range.');
   if(buy&&n>s.cash)throw Error('Insufficient practice cash.');
   if(!buy&&n>s.hold[k])throw Error('Insufficient units to sell.');
   return {k,side,p,units:buy?n*(1-fee)/p:n,cash:buy?-n:gross*(1-fee),fee:gross*fee};
 }
 function fill(s,k,side,n,source){
   const t=quote(s,k,side,n);
   s.cash+=t.cash;s.hold[k]+=side==='Buy'?t.units:-t.units;
   s.log.unshift({...t,source,step:s.step});
 }
 function hit(o,p){
   return (o.side==='Buy')===(o.kind==='Limit')?p<=o.target:p>=o.target;
 }
 function order(s,o){
   quote(s,o.k,o.side,o.n);
   if(o.kind==='Market')return fill(s,o.k,o.side,o.n,'Market');
   if(!['Limit','Stop'].includes(o.kind)||!valid(o.target))throw Error('Enter a valid trigger price.');
   if(hit(o,price(s,o.k)))throw Error('Trigger already reached. Change the price or use Market.');
   if(s.orders.length>=30)throw Error('Cancel a pending order first.');
   s.orders.push({...o});
 }
 function bot(s,k,model,size,budget,loss,interval=5){
   if(![1,5,10,20].includes(interval))throw Error("Invalid schedule.");
   if(!symbols.includes(k)||![0,1,2,3].includes(model)||![size,budget,loss].every(valid)||loss>100||size<.01||size>budget||budget>s.cash)throw Error('Check your limits. Trade size must be at least £0.01 and fit the budget. Budget cannot exceed cash. Drawdown must be above 0 and at most 100%.');
   if(s.bots.some(b=>b.k===k))throw Error('Stop the existing bot for this coin first.');
   const ref=price(s,k);
   s.bots.push({k,model,size,interval,left:budget,loss,peak:ref,ref,start:s.step});
 }
 function signal(h,b,elapsed){
   if(b.model===0)return elapsed%(b.interval||5)===0?'Buy':'';
   if(b.model===2)return h.at(-1)<=b.ref*.98?'Buy':h.at(-1)>=b.ref*1.02?'Sell':'';
   const fast=b.model===3;
   if(h.length<(fast?6:21))return '';
   const avg=(n,i)=>h.slice(h.length-i-n,h.length-i).reduce((a,x)=>a+x,0)/n;
   const above=i=>avg(fast?2:5,i)>avg(fast?5:20,i);
   return above(0)===above(1)?'':above(0)?'Buy':'Sell';
 }
 function advance(s){
   const notes=[];
   const todo=s.bots.map(b=>signal(s.prices[b.k],b,s.step-b.start));
   move(s);s.step++;
   s.orders=s.orders.filter(o=>{
     if(!hit(o,price(s,o.k)))return true;
     try{fill(s,o.k,o.side,o.n,o.kind);notes.push(o.k+' '+o.kind+' filled.')}
     catch(e){notes.push(o.k+' order cancelled. '+e.message)}
     return false;
   });
   s.bots=s.bots.filter((b,i)=>{
     const p=price(s,b.k), side=todo[i];
     b.peak=Math.max(b.peak,p);
     if(100*(1-p/b.peak)>=b.loss){notes.push(b.k+' bot stopped at drawdown limit.');return false}
     if(!side)return true;
     const n=side==='Buy'?Math.min(b.size,b.left,s.cash):Math.min(b.size/p,s.hold[b.k]);
     if(side==='Buy'&&n<.00000001){notes.push(b.k+' bot stopped. Buy funds exhausted.');return false}
     if(side==='Sell'&&n*p<.00000001)return true;
     fill(s,b.k,side,n,['Regular','Average','Grid','Fast crossover'][b.model]);
     if(side==='Buy')b.left-=n;
     b.ref=p;notes.push(b.k+' bot executed '+side.toLowerCase()+'.');
     if(b.model===0&&b.left<.00000001){notes.push('Plan complete.');return false}
     return true;
   });
   return notes;
 }
 function backtest(h,m){
   if(h.length<25||h.length>5000||!h.every(p=>valid(p)&&p>=1e-8&&p<=1e9))throw Error('Use 25–5,000 positive price rows between 0.00000001 and 1 billion.');
   let cash=1000,units=0,peak=1000,dd=0,count=0,value=1000;
   const b={model:m,ref:h[0]},size=m===0?1000/Math.ceil((h.length-1)/5):(m===1||m===3)?Infinity:100;
   for(let i=0;i<h.length;i++){
     const p=h[i],side=m===-1?(i===0?'Buy':''):i?signal(h.slice(Math.max(0,i-21),i),b,i-1):'';
     const n=Math.min(m===-1?1000:size,side==='Buy'?cash:units*p);
     if(side&&n>1e-8){
       if(side==='Buy'){cash-=n;units+=n*(1-fee)/p}
       else{cash+=n*(1-fee);units=Math.max(0,units-n/p)}
       count++;b.ref=p;
     }
     value=cash+units*p;peak=Math.max(value,peak);dd=Math.max(dd,100*(1-value/peak));
   }
   return {value,dd,count};
 }
 return {fresh,price,quote,order,bot,advance,backtest,symbols,rules};
})();
if(typeof module!=='undefined')module.exports=Markets;
