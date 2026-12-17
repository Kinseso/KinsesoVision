import {member,staffInvite,type Role} from "./roles"
import {allowAttempt} from "./accountLimits"
import { AuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { prisma } from "@/lib/prisma"
import {createHash,createHmac,timingSafeEqual} from "node:crypto"
import bcrypt from "bcrypt"

class SecondFactorRequired extends Error {}
function administrator(ref:string,access?:Role){
 return access?.mode==="admin"||access?.mode==="chief"||!!process.env.KINSESO_ADMIN_REFS?.split(",").some(x=>x.trim()===ref)
}
const version=(s:string)=>createHash("sha256").update(s).digest("hex")
export function invite(){
 const raw=process.env.SUPPORT_INVITE
 if(!raw)return null
 const {ref,key}=JSON.parse(raw)
 if(!/^[0-9a-f]{32}$/.test(ref)||!/^[A-Z2-7]{32}$/.test(key))throw Error("Invalid invite")
 return {ref:String(ref),key:String(key)}
}
export async function enrolled(item:{ref:string,key:string}){
 await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "StaffEnrolment" (ref text PRIMARY KEY, stamp text NOT NULL)`
 const rows=await prisma.$queryRaw<{stamp:string}[]>`SELECT stamp FROM "StaffEnrolment" WHERE ref=${item.ref}`
 if(rows.length&&rows[0].stamp!==version(item.ref+item.key))throw Error("Staff key mismatch")
 return rows.length>0
}
export async function activate(item:{ref:string,key:string},otp:string){
 const step=matchingStep(item.key,otp,Date.now())
 if(step===null||!await consumeStep(item.ref,step))return false
 const stamp=version(item.ref+item.key)
 return (await prisma.$executeRaw`INSERT INTO "StaffEnrolment"(ref,stamp) VALUES(${item.ref},${stamp}) ON CONFLICT DO NOTHING`)===1
}
export function reference(id:string){
 const secret=process.env.VERCEL_ENV==="preview"?process.env.TRUST_PREVIEW_SECRET:process.env.NEXTAUTH_SECRET
 if(!secret)return null
 return createHmac("sha256",secret).update("support:user:"+id).digest("hex").slice(0,32)
}
export async function invitationFor(id:string){
 const ref=reference(id)
 const primary=invite()
 if(!ref)return null
 return primary?.ref===ref?primary:staffInvite(await member(ref))
}
async function staffKey(id:string,access?:Role){
 const ref=reference(id)
 if(!ref)return null
 const item=invite()
 if(item?.ref===ref&&await enrolled(item))return item
 const secondary=staffInvite(access)
 if(secondary&&await enrolled(secondary))return secondary
 if(!(process.env.SUPPORT_STAFF_IDS||"").split(",").some(x=>x.trim()===ref))return null
 const key=JSON.parse(process.env.SUPPORT_TOTP_KEYS||"{}")[ref]
 if(typeof key!=="string"||!/^[A-Z2-7]{32}$/.test(key))throw Error("Staff configuration unavailable")
 return {ref,key}
}
export function matchingStep(key:string,code:string,time:number){
 if(!/^[0-9]{6}$/.test(code))return null
 const bits=Array.from(key,c=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5,"0")).join("")
 const bytes=Buffer.from(bits.match(/.{8}/g)!.map(x=>parseInt(x,2)))
 const current=Math.floor(time/30000)
 for(const step of [current,current-1,current+1]){
  const counter=Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac=createHmac("sha1",bytes).update(counter).digest()
  const expected=String((mac.readUInt32BE(mac[19]&15)&0x7fffffff)%1000000).padStart(6,"0")
  if(timingSafeEqual(Buffer.from(expected),Buffer.from(code)))return step
 }
 return null
}
async function consumeStep(ref:string,step:number){
 await prisma.$executeRaw`CREATE TABLE IF NOT EXISTS "StaffSteps" (ref text PRIMARY KEY, step bigint NOT NULL)`
 const rows=await prisma.$queryRaw<{ref:string}[]>`INSERT INTO "StaffSteps" (ref,step) VALUES (${ref},${step})
 ON CONFLICT (ref) DO UPDATE SET step=EXCLUDED.step WHERE "StaffSteps".step<EXCLUDED.step RETURNING ref`
 return rows.length===1
}
// NextAuth renews its JWT expiry on session reads. Keep a separate, fixed sign-in time.
const sessionSeconds=30*24*60*60
export const authOptions: AuthOptions = {

  providers: [

    CredentialsProvider({

      name: "Credentials",

      credentials: {
        email: {},
        password: {}, otp: {}, staffLogin: {}, accessMode: {}
      },

      async authorize(credentials,req) {

        if (typeof credentials?.email!=="string" || !credentials.email.trim() || credentials.email.length>254 || typeof credentials.password!=="string" || !credentials.password || Buffer.byteLength(credentials.password)>72) {
          return null
        }

        if(!await allowAttempt("login",credentials.email,req.headers,true))throw Error("LoginBusy")
        try{
        const user = await prisma.user.findFirst({
          where: { email: {equals: credentials.email.trim(), mode:"insensitive"} },
          select: {
            id: true,
            email: true,
            name: true,
            password: true
          }
        })

        

        const valid = await bcrypt.compare(
          credentials.password,
          user?.password || "$2b$12$4E1lNza9hgdZVHQn0xVJ4OEQYlB2roDpskkoGqiMrLGjJ/q7H1ouG"
        )

        if (!user?.password || !valid) {
          return null
        }

        const access=await member(reference(user.id)!)
        if(access?.mode==="closed"||access?.mode==="suspended")return null
        const staff=await staffKey(user.id,access)
        const mode=credentials.accessMode??"member"
        if(mode!=="member"&&mode!=="staff"&&mode!=="admin")return null
        if(!staff&&(credentials.staffLogin==="yes"||mode!=="member"))return null
        if(staff){
          // Only after password verification. Never issue a session for this transition.
          if(!credentials.otp)throw new SecondFactorRequired("SecondFactorRequired")
          const step=matchingStep(staff.key,String(credentials.otp||""),Date.now())
          if(step===null||!await consumeStep(staff.ref,step))return null
        }
        if(mode==="admin"&&(!staff||!administrator(staff.ref,access)))return null
        const stamp=staff?version(staff.ref+staff.key):null
        return {
          accessRevision:access?.revision||0,accessMode:mode,
          memberStamp:mode==="member"?stamp:null,staffStamp:mode==="member"?null:stamp,
          id: user.id,
          email: user.email,
          name: user.name, credentialVersion:version(user.password)
        }

        }catch(error){
          if(error instanceof SecondFactorRequired)throw error
          console.error("Account sign-in service unavailable")
          throw Error("LoginUnavailable")
        }
      }

    })

  ],

  session: {
    strategy: "jwt",maxAge:sessionSeconds
  },

  callbacks: {
    async jwt({token,user,trigger,session}){
      if(user){
        token.accessRevision=(user as any).accessRevision
        token.version=(user as any).credentialVersion
        token.accessMode=(user as any).accessMode
        token.memberStamp=(user as any).memberStamp
        token.staffStamp=(user as any).staffStamp
        token.signedInAt=Date.now()
        token.staffUntil=Date.now()+1800000
      }
      else {
        if(!token.sub)return null as any
        // Pre-upgrade sessions use their most recent signed issuance time once.
        const start=token.signedInAt===undefined&&typeof token.iat==="number"?token.iat*1000:token.signedInAt
        const now=Date.now()
        if(typeof start!=="number"||!Number.isSafeInteger(start)||start<0||start>now+60000||now-start>=sessionSeconds*1000)return null as any
        token.signedInAt=start
        const access=await member(reference(token.sub)!)
        if(access?.mode==="closed"||access?.mode==="suspended"||(token.accessRevision??0)!==(access?.revision||0))return null as any
        const staff=await staffKey(token.sub,access)
        // A member session remains bound to its enrolment without granting staff rights.
        if(token.memberStamp){
          if(token.accessMode!=="member"||token.staffStamp||!staff||token.memberStamp!==version(staff.ref+staff.key))return null as any
        }else if(staff?token.staffStamp!==version(staff.ref+staff.key)||!(Number(token.staffUntil)>now):!!token.staffStamp)return null as any
        if(token.accessMode==="admin"&&(!staff||!administrator(staff.ref,access)))return null as any
        const row=await prisma.user.findUnique({where:{id:token.sub},select:{password:true,name:true}})
        if(!row?.password || token.version!==version(row.password))return null as any
        token.name=row.name
        // Session updates carry untrusted input. Only a validated enrolment can switch.
        if(trigger==="update"&&staff&&session?.action==="switchRole"&&session.owner===token.sub){
          const target=session.target
          const canAdmin=administrator(staff.ref,access)
          if(target!=="member"&&target!=="staff"&&!(target==="admin"&&canAdmin))return token
          const current=token.memberStamp?"member":token.accessMode??(canAdmin?"admin":"staff")
          if(current===target)return token
          if(target==="admin"||current==="member"){
            if(typeof session.otp!=="string"||!await allowAttempt("roleSwitch",token.sub,undefined))return token
            const step=matchingStep(staff.key,session.otp,now)
            if(step===null||!await consumeStep(staff.ref,step))return token
          }
          const stamp=version(staff.ref+staff.key)
          token.accessMode=target
          token.memberStamp=target==="member"?stamp:null
          token.staffStamp=target==="member"?null:stamp
          if(current==="member")token.staffUntil=now+1800000
        }
      }
      return token
    },
    async session({session,token}) { if(session.user && token.sub){
      const access=(token.staffStamp||token.memberStamp)?await member(reference(token.sub)!):undefined
      const staff=(token.memberStamp||token.staffStamp&&Number(token.staffUntil)>Date.now())?await staffKey(token.sub,access):null
      // Pre-selection staff tokens retain their original short expiry and permissions.
      const legacy=token.accessMode===undefined
      const staffVerified=!!staff&&(legacy||token.accessMode==="staff"||token.accessMode==="admin")&&token.staffStamp===version(staff.ref+staff.key)
      const adminVerified=staffVerified&&(legacy||token.accessMode==="admin")&&administrator(staff.ref,access)
      const enrolledMember=!!token.memberStamp&&token.accessMode==="member"&&!token.staffStamp
      const chiefVerified=adminVerified&&(access?.mode==="chief"||staff.ref===process.env.KINSESO_CHIEF_REF)
      Object.assign(session.user,{id:token.sub,staffVerified,adminVerified,enrolledMember,chiefVerified,canAdmin:!!staff&&administrator(staff.ref,access),
        managedStaff:staffVerified&&!!access&&["invited","admin","chief"].includes(access.mode),
        ...(adminVerified?{roleRevision:access?.revision||0}:{})})
    } return session } },
  secret: process.env.VERCEL_ENV==="preview" ? process.env.TRUST_PREVIEW_SECRET : process.env.NEXTAUTH_SECRET

}