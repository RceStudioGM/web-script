 "use client";
import {useState, type FormEvent} from "react";
import {createClient} from "@/lib/supabase/client";
export default function LoginForm(){
 const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError("");const {error}=await createClient().auth.signInWithPassword({email,password});if(error){setError("Email atau password tidak sesuai.");setBusy(false);return;}window.location.href="/dashboard";}
 return <form onSubmit={submit} className="form-stack"><label>Email admin<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>{error&&<p className="error">{error}</p>}<button className="primary-btn" disabled={busy}>{busy?"Memproses...":"Masuk Dashboard"}</button></form>;
}
