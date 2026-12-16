import StaffSession from "./StaffSession"
import PilotCosts from "./PilotCosts"
import PilotFeedback from "./PilotFeedback"
import Safeguards from "./Safeguards"
import Integrations from "./Integrations"
import {getServerSession} from "next-auth"
import {authOptions} from "@/app/lib/auth"
import ReleaseProgress from "./ReleaseProgress"
import Desk from "./Desk"

export const dynamic="force-dynamic"
export default async function Admin(){
 const session=await getServerSession(authOptions)
 const user=session?.user as {id?:string;staffVerified?:boolean,adminVerified?:boolean}|undefined
 if(!user?.id||!user.staffVerified)return <main className="mx-auto max-w-xl p-8 text-white">
  <h1 className="text-3xl font-bold">Staff access required</h1>
  <p className="my-5">Only enrolled team members can open this dashboard. Customers can use the support button on this page.</p>
  <a className="underline" href={user?"/":"/login"}>{user?"Return home":"Sign in"}</a>
 </main>
 return <StaffSession owner={user.id} admin={user.adminVerified===true}>{user.adminVerified===true&&<><ReleaseProgress/><PilotFeedback/><Safeguards/>{process.env.VERCEL_ENV==="preview"&&process.env.VERCEL_GIT_COMMIT_REF==="trustcloud-development"&&<PilotCosts/>}<Integrations/><a className="block mx-auto max-w-6xl p-5 underline text-teal-200" href="/matchmaking">Review matchmaking requests and sessions</a></>}<Desk admin={user.adminVerified===true}/></StaffSession>
}
