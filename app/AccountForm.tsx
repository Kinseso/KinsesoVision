"use client";

import { useState, type FormEvent } from "react";
import {accountName,nameHint} from "./lib/accountName"
import {returnTarget} from "./Directory"
import { Eye, EyeOff } from "lucide-react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

const inputStyle = "w-full rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-3 text-base outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400";

function PasswordField({label, value, change, register, confirm = false, invalid = false}: {
  label: string; value: string; change: (v: string) => void;
  register: boolean; confirm?: boolean; invalid?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const id = confirm ? "confirmation" : "password";
  const action = (visible ? "Hide " : "Show ") + (confirm ? "confirmation password" : "password");
  return <div>
    <label className="block text-sm mb-1.5" htmlFor={id}>{label}</label>
    <div className="relative">
      <input id={id} name={id} required type={visible ? "text" : "password"}
        autoComplete={register ? "new-password" : "current-password"}
        autoCapitalize="none" spellCheck={false} autoCorrect="off"
        aria-invalid={invalid} aria-describedby={register ? id + "-hint" : undefined}
        minLength={register ? 12 : undefined} className={inputStyle + " pr-14"}
        value={value} onChange={e => change(e.target.value)} />
      <button type="button" aria-label={action} title={action} aria-controls={id}
        onClick={() => setVisible(v => !v)}
        className="absolute inset-y-0 right-0 w-12 grid place-items-center text-zinc-300 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-400 rounded-lg">
        {visible ? <EyeOff size={20} aria-hidden="true"/> : <Eye size={20} aria-hidden="true"/>}
      </button>
    </div>
  </div>;
}

export default function AccountForm({register,recovery=false,staff=false}: {register: boolean;recovery?:boolean;staff?:boolean}) {
  const router = useRouter();
  const [password,setPassword] = useState("");
  const [confirmation,setConfirmation] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,showNotice]=useState("")
  const mismatch = password !== confirmation;
  const tooLong = new TextEncoder().encode(password).length > 72;
  const blocked = register && (mismatch || password.length < 12 || tooLong);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || blocked) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email")).trim();
    // Password managers can fill the DOM without dispatching a React change.
    const entered = String(fields.get("password") ?? "");
    if(register && !accountName(fields.get("name")))return setError(nameHint)
    if(register && entered !== fields.get("confirmation"))return setError("Passwords do not match.");
    setError("");
    setBusy(true);
    try {
      if (register) {
        const response = await fetch(recovery?"/api/auth/access":"/api/auth/register", {
          method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({mode:"register",name:fields.get("name"),email,password:entered})
        });
        if(recovery){
          const data=await response.json()
          if(!response.ok)return setError(data.message)
          setPassword("")
          setConfirmation("")
          showNotice(data.message)
          return
        }
        if (!response.ok) {
          setError(response.status===503?"Registration is temporarily unavailable. Please try later.":response.status===429?"Please wait 15 minutes before trying again.":response.status===409 ? "Registration unavailable. Try signing in." : "Check your details and try again.");
          return;
        }
      }
      {
        const accessMode=staff?String(fields.get("accessMode")||"member"):"member"
        const result = await signIn("credentials",{email,password:entered,...(staff?{otp:String(fields.get("otp")||""),staffLogin:"yes",accessMode}:{}),redirect:false});
        if (!result?.ok || result.error) {
          if(result?.error==="SecondFactorRequired"){
            if(staff)return setError("Enter your current six-digit authenticator code.")
            setPassword("")
            window.location.replace("/login/staff")
            return
          }
          if(result?.error==="LoginBusy")return setError("Too many attempts. Wait 15 minutes before trying again.")
          if(!result || result.error!=="CredentialsSignin")return setError("Sign-in is temporarily unavailable. Please try later or contact Account support.")
          if(register){router.push("/login");return;}
          setError(staff?"Check your credentials, choose a role assigned to you and use a fresh authenticator code.":recovery?"Check your email and password. If you just registered, confirm your email first. Already confirmed? Use Forgot password below.":"Check the email and password you registered here. Preview and live accounts are separate.");
          return;
        }
        let destination="/"
        try{
          const saved=JSON.parse(sessionStorage.getItem("kv.return")||"null")
          sessionStorage.removeItem("kv.return")
          if(saved&&Date.now()-saved.time<900000)destination=returnTarget(saved.path)
        }catch{}
        window.location.assign(accessMode==="member"?destination:"/admin");
      }
    } catch {
      setError("Unable to connect. Please try again.");
    } finally { setBusy(false); }
  }
  return <main className="min-h-screen flex items-center justify-center bg-black text-white p-4">
    <form onSubmit={submit} method="post" onInput={()=>{setError("");showNotice("")}}
      className="bg-zinc-900 border border-zinc-800 p-6 sm:p-8 rounded-2xl space-y-4 w-full max-w-md">
      <h1 className="text-2xl font-bold">{register ? "Create Account" : staff ? "Staff sign-in" : "Login"}</h1>
      {register&&recovery&&<p className="text-sm text-teal-200">Enter your details first. We’ll email you a link to confirm your address before you can sign in.</p>}
      {!recovery&&<p className="text-sm text-amber-200">Beta testing only. Email verification and password reset are unavailable. Use a unique test password and keep it in your password manager.</p>}
      {register && <label className="block text-sm">Name for your welcome message
        <input name="name" required autoComplete="name" maxLength={100} className={inputStyle+" mt-1.5"}/>
      </label>}
      <label className="block text-sm">Email
        <input name="email" required autoCapitalize="none" spellCheck={false} autoComplete={register?"email":"username"} type="email" className={inputStyle+" mt-1.5"}/>
      </label>
      <div>
        <PasswordField label="Password" value={password} change={setPassword} register={register} invalid={register && tooLong}/>
        {register && <p id="password-hint" className={"mt-1 text-sm "+(tooLong?"text-rose-300":"text-zinc-300")}>
          {tooLong ? "Password exceeds 72 bytes. Please shorten it." : "Use at least 12 characters."}
        </p>}
      </div>
      {staff&&<div className="space-y-3">
        <label className="block">Sign in as
          <select name="accessMode" defaultValue="member" className={inputStyle}>
            <option value="member">Member</option>
            <option value="staff">Staff</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        <p className="text-sm text-zinc-300">Member opens your personal account. Staff opens the support desk. Administrator adds management tools only for authorised administrators.</p>
        <label>Authenticator code<input className={inputStyle} name="otp" required pattern="[0-9]{6}" autoComplete="one-time-code" inputMode="numeric" maxLength={6}/></label>
        <small>This account requires two-step verification. Enter your email, password and a fresh six-digit code from your authenticator app. Staff and administrator sessions last 30 minutes. Select your name after signing in to switch roles.</small>
      </div>}
      {register && <div>
        <PasswordField label="Confirm password" value={confirmation} change={setConfirmation} register confirm invalid={!!confirmation && mismatch}/>
        <p id="confirmation-hint" aria-live="polite" className={"mt-1 text-sm "+(mismatch?"text-rose-300":"text-emerald-300")}>
          {confirmation && (mismatch ? "Passwords do not match." : "Passwords match.")}
        </p>
      </div>}
      {notice&&<p role="status" className="text-teal-200">{notice} <a className="underline" href="/access">Forgot password?</a></p>}
      {error && <p role="alert" className="text-rose-300 text-sm">{error}</p>}
      <button type="submit" disabled={busy || blocked} className="w-full bg-blue-600 hover:bg-blue-500 p-3 rounded-lg font-semibold disabled:opacity-50 disabled:cursor-not-allowed">
        {register ? (busy ? "Creating..." : "Register") : (busy ? "Signing in..." : "Login")}
      </button>
      {!register && recovery && <a className="block text-teal-300" href="/access">Forgot password?</a>}{!staff&&<p className="text-sm text-zinc-300">{register ? "Already have an account? " : "No account? "}
        <a className="text-blue-300 underline" href={register?"/login":"/register"}>{register?"Login":"Register"}</a>
      </p>}
    </form>
  </main>;
}
