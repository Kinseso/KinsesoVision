import AccountForm from "../../AccountForm"
import {getServerSession} from "next-auth"
import {authOptions} from "../../lib/auth"
import {redirect} from "next/navigation"

export const metadata={robots:{index:false,follow:false}}
export default async function StaffLogin(){
 if((await getServerSession(authOptions))?.user)redirect("/")
 return <AccountForm register={false} staff recovery={!!(process.env.RESEND_API_KEY && process.env.MAIL_FROM && process.env.ACCOUNT_ORIGIN)}/>
}
