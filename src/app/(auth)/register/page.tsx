"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle, WalletCards } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const form = new FormData(event.currentTarget);
      const supabase = createClient();
      const email = String(form.get("email"));
      const password = String(form.get("password"));
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: String(form.get("full_name")), university: String(form.get("university")) },
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (authError) {
        setError(authError.message);
        return;
      }
      if (data.session) {
        router.replace("/dashboard");
        router.refresh();
      } else {
        setMessage("Account created. Check your email to verify your address before signing in.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Registration could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-side">
        <div className="auth-card">
          <Link className="brand" href="/" style={{ color:"#172033", padding:0 }}>
            <span className="brand-mark"><WalletCards size={20} /></span>Finus
          </Link>
          <h1>Create your account</h1>
          <p className="subtitle">Create a private space to keep track of your money.</p>
          <form onSubmit={submit} className="form-grid">
            <div className="field full"><label htmlFor="full_name">Full name</label><input className="input" id="full_name" name="full_name" required maxLength={80} /></div>
            <div className="field full"><label htmlFor="university">University (optional)</label><input className="input" id="university" name="university" maxLength={120} /></div>
            <div className="field full"><label htmlFor="email">Email address</label><input className="input" id="email" name="email" type="email" required /></div>
            <div className="field full"><label htmlFor="password">Password</label><input className="input" id="password" name="password" type="password" minLength={8} required /></div>
            {error && <div className="field full badge badge-red" role="alert">{error}</div>}
            {message && <div className="field full badge badge-green" role="status">{message}</div>}
            <button className="btn" style={{ gridColumn:"1/-1" }} disabled={loading}>
              {loading ? <><LoaderCircle size={17} /> Creating account...</> : "Create account"}
            </button>
          </form>
          <p style={{ marginTop:18, fontSize:13, color:"#64748b" }}>Already have an account? <Link href="/login" style={{ color:"#2563eb" }}>Sign in</Link></p>
        </div>
      </section>
      <aside className="auth-art"><div style={{ maxWidth:500, textAlign:"center", padding:40 }}><p style={{ letterSpacing:"0.14em", opacity:.75 }}>PRIVATE BY DESIGN</p><h2 style={{ fontSize:44, lineHeight:1.1 }}>Your allowance. Your accounts. Only yours.</h2></div></aside>
    </main>
  );
}
