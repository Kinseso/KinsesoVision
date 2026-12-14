type Environment=Record<string,string|undefined>
export function providerReadiness(env:Environment){
 const present=(name:string)=>Boolean(env[name]?.trim())
 const available=(ok:boolean)=>ok?"Present · account verification pending":"Missing"
 return [
  ["OpenAI",available(present("OPENAI_API_KEY")),"Moderation and generation"],
  ["Google",available(present("GEMINI_API_KEY")),"Gemini and Veo adapters in development"],
  ["Runway",available(present("RUNWAY_API_SECRET")),"Image-to-video adapter in development"],
  ["ElevenLabs",available(present("ELEVENLABS_API_KEY")&&/^[a-zA-Z0-9]{20}$/.test(env.ELEVENLABS_LICENSED_STOCK_VOICE_ID||"")),"Stock voice and licence required"],
  ["Avatars","Deferred","Provider contract, consent and cost review required"]
 ] as const
}
