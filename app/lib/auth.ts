import { AuthOptions } from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { prisma } from "@/lib/prisma"
import bcrypt from "bcrypt"

export const authOptions: AuthOptions = {

  providers: [

    CredentialsProvider({

      name: "Credentials",

      credentials: {
        email: {},
        password: {}
      },

      async authorize(credentials) {

        if (!credentials?.email || !credentials?.password) {
          return null
        }

        const user = await prisma.user.findFirst({
          where: { email: {equals: credentials.email.trim(), mode:"insensitive"} },
          select: {
            id: true,
            email: true,
            name: true,
            password: true
          }
        })

        if (!user || !user.password) {
          return null
        }

        const valid = await bcrypt.compare(
          credentials.password,
          user.password
        )

        if (!valid) {
          return null
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name
        }

      }

    })

  ],

  session: {
    strategy: "jwt"
  },

  callbacks: { async session({session,token}) { if(session.user && token.sub) Object.assign(session.user,{id:token.sub}); return session } },
  secret: process.env.VERCEL ? process.env.TRUST_PREVIEW_SECRET : process.env.NEXTAUTH_SECRET

}