 "use client";
import {createClient} from "@/lib/supabase/client";
export default function LogoutButton(){return <button className="ghost-btn" onClick={async()=>{await createClient().auth.signOut();window.location.href="/login";}}>Keluar</button>;}
