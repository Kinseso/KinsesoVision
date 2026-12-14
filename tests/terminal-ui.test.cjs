const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict'),test=require('node:test')
test('interface handlers with simulated DOM',()=>{
 const read=f=>fs.readFileSync('public/terminal/'+f,'utf8')
 const elements={}
 for(const match of read('index.html').matchAll(/id="(\w+)"/g)){
   elements[match[1]]={firstChild:{},classList:{toggle(){}},selectedIndex:0,showModal(){this.open=true},close(){this.open=false}}
 }
 const e=elements
 e.nav.children=[0,1,2,3].map(()=>({tagName:'BUTTON',classList:{toggle(){}}}))
 for(const [id,value] of Object.entries({kind:'Market',window:'60',amount:'100',size:'25',budget:'250',loss:'10',asset:'BTC'}))e[id].value=value
 let saved,delay
 const ctx={setInterval:(fn,ms)=>{delay=ms;return 1},document:{getElementById:id=>e[id],addEventListener(){}},sessionStorage:{getItem:()=>saved,setItem:(k,v)=>saved=v},clearInterval}
 const run=()=>vm.runInNewContext(read('engine.js')+'\n'+read('ui.js'),{...ctx})
 run()
 const go=i=>e.nav.onclick({target:e.nav.children[i]})
 e.review.onclick();e.confirm.onclick();a.equal(JSON.parse(saved).cash,9900)
 e.sell.onclick();e.review.onclick();e.confirm.onclick();a.equal(JSON.parse(saved).hold.BTC,0)
 e.speed.value="250";e.play.onclick();a.equal(delay,250);e.speed.onchange();a.match(e.play.textContent,/Run market/)
 go(1);e.start.onclick();e.confirm.onclick();e.step.onclick();a.equal(JSON.parse(saved).log.length,3)
 go(2);a.match(e.results.innerHTML,/Buy and hold/)
 go(3);a.match(e.summary.textContent,/3 trades/)
 run();go(3);a.match(e.summary.textContent,/3 trades/)
 e.reset.onclick();e.confirm.onclick();a.equal(JSON.parse(saved).cash,10000)
})
