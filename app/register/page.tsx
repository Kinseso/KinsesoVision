import AccountForm from "../AccountForm"
import {getServerSession} from "next-auth"
import {authOptions} from "../lib/auth"
import {redirect} from "next/navigation"
export default async function Page(){
 if((await getServerSession(authOptions))?.user)redirect("/")
 if(process.env.RESEND_API_KEY && process.env.MAIL_FROM && process.env.ACCOUNT_ORIGIN)return <AccountForm register recovery/>
 if(process.env.RESEND_API_KEY||process.env.MAIL_FROM)return <main className="suite"><h1>Registration temporarily unavailable</h1><p>Email delivery setup is incomplete.</p><a href="/login">Sign in with an existing account</a></main>
 return <AccountForm register={true}/>
}
