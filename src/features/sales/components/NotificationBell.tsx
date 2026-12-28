"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/Popover";
import { cn } from "@/lib/utils";
import { AUTH_BYPASS } from "@/features/auth/auth.mock";
import { salesApi } from "../sales.api";
import { formatDateTime } from "../sales.helpers";
import type { SellerNotification } from "../sales.types";

/** New Aariy sales and plan reminders. Opening it marks everything read, for the whole team. */
export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<SellerNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (AUTH_BYPASS) return;
    try {
      const res = await salesApi.notifications();
      setRows(res.rows);
      setUnread(res.unread);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [load]);

  const toggle = async (next: boolean) => {
    setOpen(next);
    if (!next || !unread) return;
    // The rows keep their "new" look until the next load, so the reader sees what is new.
    try {
      await salesApi.markRead();
      setUnread(0);
    } catch {
      // Still unread: the count stays and the next opening tries again.
    }
  };

  /** A sale opens Sales; a plan reminder opens the dashboard, where the plan is. */
  const openAbout = (n: SellerNotification) => {
    setOpen(false);
    router.push(n.saleId ? "/sales" : "/dashboard");
  };

  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
          className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-full hover:bg-muted"
        >
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-[11px] font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-0">
        <div className="border-b border-border px-4 py-3 text-sm font-semibold">Notifications</div>
        {rows.length === 0 ? (
          <p className="m-0 px-4 py-6 text-center text-sm text-muted-foreground">
            {failed ? "Could not load notifications" : "Nothing new"}
          </p>
        ) : (
          <ul className="m-0 max-h-80 list-none overflow-y-auto p-0">
            {rows.map((n) => (
              <li key={n.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  onClick={() => openAbout(n)}
                  className={cn("w-full cursor-pointer px-4 py-3 text-left hover:bg-muted", !n.isRead && "bg-accent/50")}
                >
                  <span className="block text-sm font-medium">{n.title}</span>
                  <span className="block text-[13px] text-muted-foreground">{n.body}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
