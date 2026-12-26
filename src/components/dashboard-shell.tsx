"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { History, LayoutDashboard, Menu, Plus, Settings, WalletCards, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { FinusLogo } from "@/components/finus-logo";
import { QuickAdd } from "@/components/quick-add";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/history", label: "History", icon: History },
  { href: "/money", label: "Money", icon: WalletCards },
  { href: "/plan", label: "Plan", icon: WalletCards },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function DashboardShell({
  children,
  email,
}: {
  children: React.ReactNode;
  email?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <Link className="brand" href="/dashboard" onClick={() => setOpen(false)}><FinusLogo /></Link>
        <nav aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return <Link key={item.href} href={item.href} className={`nav-link ${active ? "active" : ""}`} onClick={() => setOpen(false)}><Icon size={18} />{item.label}</Link>;
          })}
        </nav>
        <button className="nav-link" style={{ width:"100%", border:0, background:"transparent", cursor:"pointer", marginTop:14 }} onClick={logout}>
          <X size={18} /> Sign out
        </button>
      </aside>
      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} style={{ position:"fixed", inset:0, zIndex:35, border:0, background:"rgba(15,23,42,.35)" }} />}
      <main className="main-area">
        <header className="topbar">
          <button className="btn btn-secondary mobile-menu icon-btn" aria-label="Open navigation" onClick={() => setOpen(true)}><Menu size={19} /></button>
          <div />
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <button className="btn" onClick={() => setAddOpen(true)}><Plus size={17} /> Add</button>
            <div style={{ width:36, height:36, borderRadius:"50%", display:"grid", placeItems:"center", background:"#e8eef7", color:"#2563eb", fontWeight:800, fontSize:13 }}>
              {(email?.[0] ?? "F").toUpperCase()}
            </div>
          </div>
        </header>
        {children}
      </main>
      {addOpen && <QuickAdd onClose={() => setAddOpen(false)} />}
    </div>
  );
}
