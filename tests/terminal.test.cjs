const M=require('../public/terminal/engine.js'),test=require('node:test'),a=require('node:assert/strict')
const buy=(s,n)=>M.order(s,{k:'BTC',kind:'Market',side:'Buy',n})
test('round trip and fee',()=>{
 const s=M.fresh();buy(s,100);a.equal(s.cash,9900)
 M.order(s,{k:'BTC',kind:'Market',side:'Sell',n:s.hold.BTC})
 a.ok(Math.abs(s.cash-9999.8001)<1e-8);a.equal(s.hold.BTC,0)
})
test('invalid orders',()=>{
 const s=M.fresh();for(const x of [0,-1,Infinity,NaN,10001])a.throws(()=>buy(s,x))
 a.throws(()=>M.order(s,{k:'BTC',kind:'Market',side:'Sell',n:1}))
})
test('trigger rules and cancellations',()=>{
 for(const kind of ['Limit','Stop'])for(const side of ['Buy','Sell']){
 const s=M.fresh();buy(s,500);const p=M.price(s,'BTC'),down=(kind==='Limit')===(side==='Buy')
 M.order(s,{k:'BTC',kind,side,n:side==='Buy'?1:s.hold.BTC,target:p*(down?.99:1.01)})
 s.prices.BTC.push(p*(down?.8:1.2));M.advance(s);a.equal(s.log[0].source,kind);a.equal(s.orders.length,0)
 }
 const s=M.fresh();M.order(s,{k:'BTC',kind:'Limit',side:'Buy',n:100,target:10});buy(s,10000);s.prices.BTC.push(1);M.advance(s);a.equal(s.log.length,1);a.equal(s.orders.length,0)
})
test('bot controls and limits',()=>{
 for(const m of [0,1,2]){
 const s=M.fresh();M.bot(s,'BTC',m,20,100,100);a.throws(()=>M.bot(s,'BTC',m,20,100,10))
 for(let i=0;i<300;i++)M.advance(s)
 a.ok(s.log.length);a.ok(s.hold.BTC>=0);a.ok(s.cash>=9900)
 }
 const s=M.fresh();M.bot(s,'BTC',0,20,100,10);s.prices.BTC.push(3);M.advance(s);a.equal(s.bots.length,0);a.equal(s.log.length,0)
})
test('flat market and validation',()=>{
 const h=Array(50).fill(100)
 a.equal(M.backtest(h,-1).value,999);a.equal(M.backtest(h,1).value,1000);a.equal(M.backtest(h,2).count,0);a.throws(()=>M.backtest([1,2]))
})
test('scheduled investments finish at budget with a smaller final purchase',()=>{
 const s=M.fresh()
 a.throws(()=>M.bot(s,'ETH',0,40,100,100,0))
 M.bot(s,'ETH',0,40,100,100,10)
 for(let i=0;i<21;i++)M.advance(s)
 a.deepEqual(s.log.map(t=>[t.step,t.cash]),[[21,-20],[11,-40],[1,-40]])
 a.equal(s.bots.length,0)
})
test('fast crossover uses completed steps and respects budget',()=>{
 const s=M.fresh()
 s.prices.BTC=[10,10,10,9,9,14]
 M.bot(s,'BTC',3,25,50,100)
 M.advance(s)
 a.equal(s.log[0].source,'Fast crossover')
 a.equal(s.cash,9975)
 a.equal(s.bots[0].left,25)
 a.ok(M.backtest(Array(10).fill([10,10,10,9,9,14]).flat(),3).count>0)
})
