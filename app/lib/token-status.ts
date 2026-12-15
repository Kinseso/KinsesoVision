// Public notice only. Never interpret third-party wallet or market data as authorisation.
export const tokenStatus={
 name:"Kinseso Token",status:"concept",network:null,contractAddress:null,
 listings:[],saleEnabled:false,tradingEnabled:false,walletConnection:false,
 officialPage:"https://www.kinsesogroups.co.uk/kinseso-token"
} as const

export const offerGuidance={
 "Someone sent me an address":"There is no official contract address on any network. Do not add the token to a wallet, send a test payment or follow a claim link.",
 "I connected my wallet":"Disconnect the site in your wallet and check existing permissions using the wallet provider’s official tools. Disconnecting alone may leave spending approvals active. Contact the provider if you signed a request.",
 "I sent money":"Contact your bank, exchange or wallet provider immediately using its official app or website. Preserve the transaction reference, timestamps and messages. Report suspected fraud to your local authorities. Avoid anyone promising recovery for a fee.",
 "I shared a recovery phrase":"Treat that wallet as compromised. Use a trusted device and follow your wallet provider’s official emergency guidance immediately. Never send the phrase to support or paste it here."
} as const
