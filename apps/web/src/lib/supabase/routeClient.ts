import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { authCookieOptions } from "./authCookieOptions";
import { requireSupabaseEnv } from "./env";

/** Cookie-backed Supabase client for Route Handlers (session refresh on write). */
export function createRouteHandlerClient(request: NextRequest) {
  const { url, anonKey } = requireSupabaseEnv();
  // Not NextResponse.next(): its middleware header makes Next throw when a route
  // handler copies these headers onto its response.
  const cookieResponse = new NextResponse();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) =>
          cookieResponse.cookies.set(name, value, options)
        );
      }
    }
  });

  return { supabase, cookieResponse };
}
