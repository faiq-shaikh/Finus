"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle, WalletCards } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const form = new FormData(event.currentTarget);
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: String(form.get("email")),
        password: String(form.get("password")),
      });
      if (authError) {
        setError(authError.message);
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Sign-in could not be completed.");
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
          <h1>Welcome back</h1>
          <p className="subtitle">Sign in to manage your money.</p>
          <form onSubmit={submit} className="form-grid">
            <div className="field full">
              <label htmlFor="email">Email address</label>
              <input className="input" id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="field full">
              <label htmlFor="password">Password</label>
              <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            {error && <div className="field full badge badge-red" role="alert">{error}</div>}
            <button className="btn full" style={{ gridColumn:"1/-1" }} disabled={loading}>
              {loading ? <><LoaderCircle size={17} /> Signing in...</> : "Sign in"}
            </button>
          </form>
          <p style={{ marginTop:18, fontSize:13, color:"#64748b" }}>
            <Link href="/forgot-password" style={{ color:"#2563eb" }}>Forgot password?</Link>
            {" · "}
            <Link href="/register" style={{ color:"#2563eb" }}>Create account</Link>
          </p>
        </div>
      </section>
      <aside className="auth-art">
        <div style={{ maxWidth:500, textAlign:"center", padding:40 }}>
          <p style={{ fontSize:13, fontWeight:800, letterSpacing:".12em", textTransform:"uppercase", opacity:.75 }}>Personal finance, made clear</p>
          <h2 style={{ fontSize:44, lineHeight:1.1, margin:"18px 0" }}>Know where every rupee goes.</h2>
          <p style={{ color:"#dbeafe", lineHeight:1.7 }}>Track allowance, accounts, expenses, and realistic daily spending from one private workspace.</p>
        </div>
      </aside>
    </main>
  );
}
