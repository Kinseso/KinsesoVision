"use client";
import { SessionProvider, useSession, signOut } from "next-auth/react";
import Link from "next/link";

export default function AccountMenu() {
  const {data, status} = useSession();
  if (status === "loading") return <span aria-label="Checking account" />;
  if (!data) return <div className="flex gap-3 items-center">
    <Link href="/login">Login</Link>
    <Link href="/register" className="rounded-lg bg-blue-600 px-4 py-2">Register</Link>
  </div>;
  const user=data.user as {staffVerified?:boolean;adminVerified?:boolean;chiefVerified?:boolean;enrolledMember?:boolean}
  return <details className="relative shrink-0">
    <summary className="cursor-pointer max-w-36 truncate rounded-lg bg-blue-700 px-3 py-2">{data.user?.name || "My account"} ▾</summary>
    <div className="absolute max-h-[70dvh] overflow-y-auto z-50 top-full right-0 mt-2 grid gap-4 w-48 rounded-xl bg-zinc-900 text-white p-5 shadow-lg">
      <a href="/trust/app/dashboard">Dashboard</a>
      <a href="/trust/creators?view=friends">Friends</a>
      <a href="/trust/creators?view=earnings">Earnings</a>
      <a href="/trust/app/settings">Settings</a>
      <a href="/orders">My orders</a>
      {(user?.enrolledMember||user?.staffVerified)&&<>
        <span className="text-sm text-teal-200">Signed in as {user.chiefVerified?"Chief administrator":user.adminVerified?"Administrator":user.staffVerified?"Staff":"Member"}</span>
        {user.staffVerified&&<a href="/admin">{user.adminVerified?"Administrator dashboard":"Staff dashboard"}</a>}
        <button className="text-left underline" onClick={()=>void signOut({callbackUrl:"/login/staff"})}>Sign out and switch role</button>
      </>}
      <a href="/payments">Payments</a>
      <button className="text-left" onClick={()=>void signOut({callbackUrl:"/login"})}>Sign out</button>
    </div>
  </details>;
}
export function SessionBoundary({children}:{children:React.ReactNode}){
  return <SessionProvider refetchInterval={300}>{children}</SessionProvider>;
}
