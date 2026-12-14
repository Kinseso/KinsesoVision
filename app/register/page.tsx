import AccountForm from "../AccountForm"
import {getServerSession} from "next-auth"
import {authOptions} from "../lib/auth"
import {redirect} from "next/navigation"
export default async function Page(){
 if((await getServerSession(authOptions))?.user)redirect("/")
 if(process.env.RESEND_API_KEY && process.env.MAIL_FROM && process.env.ACCOUNT_ORIGIN)redirect("/access?mode=register")
 return <AccountForm register={true}/>
}
