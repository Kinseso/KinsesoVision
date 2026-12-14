import {allowAttempt} from "./accountLimits"
import { AuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { prisma } from "@/lib/prisma"
import {createHash} from "node:crypto"
import bcrypt from "bcrypt"

const version=(s:string)=>createHash("sha256").update(s).digest("hex")
export const authOptions: AuthOptions = {

  providers: [

    CredentialsProvider({

      name: "Credentials",

      credentials: {
        email: {},
        password: {}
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

        return {
          id: user.id,
          email: user.email,
          name: user.name, credentialVersion:version(user.password)
        }

        }catch{
          console.error("Account sign-in service unavailable")
          throw Error("LoginUnavailable")
        }
      }

    })

  ],

  session: {
    strategy: "jwt"
  },

  callbacks: {
    async jwt({token,user}){
      if(user)token.version=(user as any).credentialVersion
      else if(token.sub){
        const row=await prisma.user.findUnique({where:{id:token.sub},select:{password:true}})
        if(!row?.password || token.version!==version(row.password))return null as any
      }
      return token
    },
    async session({session,token}) { if(session.user && token.sub) Object.assign(session.user,{id:token.sub}); return session } },
  secret: process.env.VERCEL_ENV==="preview" ? process.env.TRUST_PREVIEW_SECRET : process.env.NEXTAUTH_SECRET

}