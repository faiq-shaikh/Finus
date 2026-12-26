import { afterEach, describe, expect, it } from "vitest";
import { getAuthRedirectUrl } from "@/lib/env";

const originalAppUrl = process.env.NEXT_PUBLIC_APP_URL;

afterEach(() => {
  if (originalAppUrl === undefined) {
    delete process.env.NEXT_PUBLIC_APP_URL;
  } else {
    process.env.NEXT_PUBLIC_APP_URL = originalAppUrl;
  }
});

describe("getAuthRedirectUrl", () => {
  it("uses the configured public app URL for email links", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://finus.vercel.app/";

    expect(getAuthRedirectUrl("/dashboard")).toBe("https://finus.vercel.app/dashboard");
  });
});
