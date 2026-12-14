import {getServerSession} from "next-auth"
import {authOptions} from "../lib/auth"
import Studio from "./Studio"

export const dynamic="force-dynamic"
export default async function Page(){
 const session=await getServerSession(authOptions)
 if(!session?.user)return <main className="max-w-3xl mx-auto p-8"><h1 className="text-3xl">AI Creative Pilot</h1><p className="my-4">Sign in to access private projects.</p><a className="underline" href="/login">Sign in</a></main>
 return <Studio/>
}
