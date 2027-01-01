"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken, subscribeToSession } from "@/lib/api";

// Sends visitors without a saved login token to /login.
export default function RequireAuth({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  // undefined while rendering on the server (no localStorage there)
  const token = useSyncExternalStore(subscribeToSession, getToken, () => undefined);

  useEffect(() => {
    if (token === null) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [token, router, pathname]);

  if (!token) return null;
  return <>{children}</>;
}
