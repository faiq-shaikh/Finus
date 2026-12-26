"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ExpenseCategory } from "@/types/database";

export function CategoryManager({ categories }: { categories:ExpenseCategory[] }) {
  const router = useRouter();
  const [error,setError] = useState("");
  const [success,setSuccess] = useState("");

  async function add(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name")).trim();
    const { data:{user} } = await createClient().auth.getUser();
    if (!user) { setError("Please sign in again."); return; }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
    const { error:addError } = await createClient().from("expense_categories").insert({
      user_id:user.id, name, slug, description:null, color:"#64748b", icon:"tag", is_default:false, is_essential:false,
    });
    if (addError) setError(addError.message);
    else { setSuccess("Category added."); event.currentTarget.reset(); router.refresh(); }
  }

  return <section className="card card-pad">
    <h2 style={{ margin:"0 0 10px",fontSize:16 }}>Categories</h2>
    <form onSubmit={add} style={{ display:"flex",gap:8,marginBottom:14 }}>
      <input className="input" name="name" aria-label="New category name" placeholder="Add a category" maxLength={40} required />
      <button className="btn"><Plus size={16} /> Add</button>
    </form>
    {error && <p className="stat-sub" role="alert" style={{ color:"#dc2626" }}>{error}</p>}
    {success && <p className="stat-sub" role="status" style={{ color:"#059669" }}>{success}</p>}
    <div style={{ display:"flex", flexWrap:"wrap", gap:7 }}>{categories.map((category) => <span className="badge" key={category.id}>{category.name}</span>)}</div>
  </section>;
}
