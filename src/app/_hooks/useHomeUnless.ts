"use client";

import type {Capability} from "@/app/_lib/auth/permissions";
import useCan from "@/app/_hooks/useCan";
import {useTransitionRouter} from "@/app/_lib/viewTransitions";
import useAuthStore from "@/app/_store/authStore";
import {useEffect, useRef} from "react";

/**
 * Whether the player may do `cap`; while `active`, anyone who may not is sent to Početna, as Sponzori and Lokacije do.
 * For a page opened by its address (issue #87): the admin's computer pages render nothing for them and leave. Only UI:
 * every endpoint checks the same map on the server.
 */
export default function useHomeUnless(cap: Capability, active = true): boolean {
  const allowed = useCan(cap);
  const user = useAuthStore((s) => s.user);
  const router = useTransitionRouter();
  // an old stored user may not say yet (can undefined): /api/auth/me fills it in
  const notAllowed = user != null && (user.can != null || user.is_admin != null) && !allowed;
  const left = useRef(false);
  useEffect(() => {
    if (!active || !notAllowed || left.current) return;
    left.current = true;
    router.replace("/", "back");
  }, [active, notAllowed, router]);
  return allowed;
}
