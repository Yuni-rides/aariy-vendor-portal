"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/Dialog";
import { Btn } from "@/shared/ui/seller";
import type { MemberLogin } from "../team.types";

/**
 * Shows the sign-in the API made for an invited member (temporaryPassword).
 * It is shown once: the owner shares it with the member, who changes it at first sign-in.
 */
export function LoginDialog({ login, onClose }: { login: MemberLogin | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = login
    ? [login.email && `Email: ${login.email}`, login.phone && `Phone: ${login.phone}`, `Temporary password: ${login.temporaryPassword}`]
        .filter(Boolean)
        .join("\n")
    : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog
      open={!!login}
      onOpenChange={(o) => {
        if (!o) {
          setCopied(false);
          onClose();
        }
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Share this sign-in</DialogTitle>
          <DialogDescription>
            Send these details to your team member privately. They will be asked to set their own password when they
            first sign in.
          </DialogDescription>
        </DialogHeader>
        {login && (
          <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-xl bg-secondary p-4 text-sm">
            {login.email && (
              <>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="m-0 break-all font-medium">{login.email}</dd>
              </>
            )}
            {login.phone && (
              <>
                <dt className="text-muted-foreground">Phone</dt>
                <dd className="m-0 font-medium">{login.phone}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Password</dt>
            <dd className="m-0 break-all font-mono font-medium">{login.temporaryPassword}</dd>
          </dl>
        )}
        <p className="m-0 text-xs text-muted-foreground">This password is shown only once. Copy it before closing.</p>
        <div className="flex justify-end gap-2.5">
          <Btn className="border border-input bg-white" onClick={copy}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? "Copied" : "Copy details"}
          </Btn>
          <Btn primary onClick={onClose}>
            Done
          </Btn>
        </div>
      </DialogContent>
    </Dialog>
  );
}
