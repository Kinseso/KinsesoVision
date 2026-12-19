import {createHash} from "node:crypto"
import type {PrismaClient} from "@prisma/client"
import {gatewayKeys} from "./gateway-sandbox.ts"

type Env=Record<string,string|undefined>
type Member={id?:string;email?:string|null;staffVerified?:boolean;adminVerified?:boolean;canAdmin?:boolean;enrolledMember?:boolean}
export type Invite={ref:string;request:string|null;closed:boolean}
export type CheckoutStage="invited"|"pending"|"approved"|"fulfilled"|"closed"

export function customerRef(env:Env,user?:Member|null){
 if(!gatewayKeys(env).gocardless||!user?.id||user.adminVerified||user.staffVerified||user.canAdmin||user.enrolledMember||
    !/^qa-directdebit-[a-f0-9]{24}@example\.invalid$/.test(user.email??""))return null
 return createHash("sha256").update("member-bacs:"+user.id).digest("hex").slice(0,32)
}

// A server-provisioned fixture with a two-hour lifetime. An email, query
// string, or knowledge of the reference alone cannot enrol a member.
export async function customerInvite(db:PrismaClient,ref:string){
 const [row]=await db.$queryRaw<Invite[]>`SELECT ref, state->>'request' AS request,
    state @> '{"closed":true}'::jsonb AS closed FROM kinseso_bacs_qa.runs
    WHERE ref=${ref} AND state->>'test'='member-approval'
    AND updated_at BETWEEN now()-interval '2 hours' AND now()
    AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
 return row??null
}

export async function saveCustomerState(db:PrismaClient,ref:string,request:string,closed:boolean){
 const updated=await db.$executeRaw`UPDATE kinseso_bacs_qa.runs SET state=state||${JSON.stringify({request,closed})}::jsonb
    WHERE ref=${ref} AND state->>'test'='member-approval'
    AND (state->>'request' IS NULL OR state->>'request'=${request})
    AND NOT state @> '{"closed":true}'::jsonb
    AND updated_at BETWEEN now()-interval '2 hours' AND now()
    AND current_setting('neon.branch_id',true)='br-winter-bonus-abqrnwis'`
 if(updated!==1)throw Error("Test invitation changed")
}
