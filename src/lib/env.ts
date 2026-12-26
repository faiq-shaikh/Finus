export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      url.startsWith("http") &&
      !url.includes("your-project-ref") &&
      !key.includes("your-supabase-anon-key")
  );
}

export function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function getAuthRedirectUrl(path: "/dashboard" | "/reset-password"): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const browserOrigin = typeof window !== "undefined" ? window.location.origin : undefined;
  const isLocalUrl = (value: string) => {
    try {
      const hostname = new URL(value).hostname;
      return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    } catch {
      return false;
    }
  };

  const baseUrl =
    configuredUrl && !isLocalUrl(configuredUrl)
      ? configuredUrl
      : browserOrigin && !isLocalUrl(browserOrigin)
        ? browserOrigin
        : configuredUrl || browserOrigin || "http://localhost:3000";

  return new URL(path, `${baseUrl.replace(/\/+$/, "")}/`).toString();
}

export function getSupportEmail(): string {
  return process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@example.com";
}

export function isAIConfigured(): boolean {
  return Boolean(process.env.AI_API_KEY && process.env.AI_API_KEY.trim().length > 10);
}

