"use client";

import Link from "next/link";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getAuthRedirectUrl } from "@/lib/env";
import { FinusLogo } from "@/components/finus-logo";

export default function ForgotPasswordPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const supabase = createClient();
      const { error: authError } = await supabase.auth.resetPasswordForEmail(String(form.get("email")), {
        redirectTo: getAuthRedirectUrl("/reset-password"),
      });
      if (authError) setError(authError.message);
      else setMessage("If that email exists, password reset instructions have been sent.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Password reset could not be requested.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-side">
        <div className="auth-card">
          <Link className="brand brand-auth" href="/"><FinusLogo stacked /></Link>
          <h1>Reset your password</h1>
          <p className="subtitle">Enter your email and we will send reset instructions.</p>
          <form onSubmit={submit} className="form-grid">
            <div className="field full"><label htmlFor="email">Email address</label><input className="input" id="email" name="email" type="email" required /></div>
            {error && <div className="field full badge badge-red" role="alert">{error}</div>}
            {message && <div className="field full badge badge-green" role="status">{message}</div>}
            <button className="btn" style={{ gridColumn:"1/-1" }} disabled={loading}>{loading ? <><LoaderCircle size={17} /> Sending...</> : "Send reset link"}</button>
          </form>
          <p style={{ marginTop:18, fontSize:13 }}><Link href="/login" style={{ color:"#2563eb" }}>Back to sign in</Link></p>
        </div>
      </section>
      <aside className="auth-art" />
    </main>
  );
}
