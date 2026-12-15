const {test}=require('node:test')
const assert=require('node:assert/strict')
const {tokenStatus,offerGuidance}=require('../app/lib/token-status.ts')
test('official status does not advertise any transferable asset or wallet integration',()=>{
 assert.deepEqual(JSON.parse(JSON.stringify(tokenStatus)),{
  name:'Kinseso Token',status:'concept',network:null,contractAddress:null,listings:[],
  saleEnabled:false,tradingEnabled:false,walletConnection:false,
  officialPage:'https://www.kinsesogroups.co.uk/kinseso-token'
 })
 assert.equal(Object.keys(offerGuidance).length,4)
 for(const entry of Object.values(offerGuidance))assert.doesNotMatch(entry,/https?:|0x[a-f0-9]{40}/i)
})
