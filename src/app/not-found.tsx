import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight:"100vh", display:"grid", placeItems:"center", padding:24, textAlign:"center" }}>
      <div>
        <p style={{ color:"#2563eb", fontWeight:800 }}>404</p>
        <h1>Page not found</h1>
        <p style={{ color:"#64748b", marginBottom:22 }}>The page you requested does not exist or is no longer available.</p>
        <Link className="btn" href="/dashboard">Go to dashboard</Link>
      </div>
    </main>
  );
}
