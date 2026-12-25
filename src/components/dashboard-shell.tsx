"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  BarChart3, Bell, Bot, ChevronDown, ChevronRight, CircleDollarSign,
  CreditCard, History, Landmark, LayoutDashboard, Menu, MoreHorizontal,
  ReceiptText, Settings, UtensilsCrossed, WalletCards, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const PRIMARY_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/expenses", label: "Spending", icon: ReceiptText },
  { href: "/accounts", label: "Accounts", icon: WalletCards },
  { href: "/history", label: "History", icon: History },
];

const MORE_NAV_ITEMS = [
  { href: "/allowance", label: "Allowance", icon: CircleDollarSign },
  { href: "/budgets", label: "Budgets", icon: Landmark },
  { href: "/upcoming", label: "Upcoming expenses", icon: CreditCard },
  { href: "/debts", label: "People & debts", icon: History },
  { href: "/food-prices", label: "Food prices", icon: UtensilsCrossed },
  { href: "/assistant", label: "AI assistant", icon: Bot },
  { href: "/reports", label: "Reports", icon: BarChart3 },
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
  const moreIsActive = MORE_NAV_ITEMS.some((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  const [moreOpen, setMoreOpen] = useState(moreIsActive);

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <Link className="brand" href="/dashboard" onClick={() => setOpen(false)}>
          <span className="brand-mark"><WalletCards size={20} /></span>
          Finus
        </Link>
        <nav aria-label="Primary navigation">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${active ? "active" : ""}`}
                onClick={() => setOpen(false)}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            className={`nav-link ${moreIsActive ? "active" : ""}`}
            style={{ width:"100%", border:0, background:moreIsActive ? "#2563eb" : "transparent", cursor:"pointer", justifyContent:"space-between" }}
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((value) => !value)}
          >
            <span style={{ display:"flex", alignItems:"center", gap:11 }}><MoreHorizontal size={18} /> More</span>
            {moreOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
          {moreOpen && MORE_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return <Link key={item.href} href={item.href} className={`nav-link ${active ? "active" : ""}`} style={{ marginLeft:12, minHeight:38, fontSize:13 }} onClick={() => setOpen(false)}><Icon size={16} />{item.label}</Link>;
          })}
        </nav>
        <button className="nav-link" style={{ width: "100%", border: 0, background: "transparent", cursor: "pointer", marginTop: 14 }} onClick={logout}>
          <X size={18} /> Sign out
        </button>
      </aside>
      {open && <button aria-label="Close menu" onClick={() => setOpen(false)} style={{ position:"fixed", inset:0, zIndex:35, border:0, background:"rgba(15,23,42,.35)" }} />}
      <main className="main-area">
        <header className="topbar">
          <button className="btn btn-secondary mobile-menu icon-btn" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <Menu size={19} />
          </button>
          <div />
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <Link className="btn btn-secondary icon-btn" href="/notifications" aria-label="Notifications"><Bell size={18} /></Link>
            <div style={{ width:36, height:36, borderRadius:"50%", display:"grid", placeItems:"center", background:"#e8eef7", color:"#2563eb", fontWeight:800, fontSize:13 }}>
              {(email?.[0] ?? "S").toUpperCase()}
            </div>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
