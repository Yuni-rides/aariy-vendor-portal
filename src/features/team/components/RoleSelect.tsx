"use client";

import { fieldClass } from "@/shared/ui/seller";
import { roleValueOf } from "../team.api";
import type { TeamRoleOption } from "../team.types";

/**
 * Role choices for invite and role change: built-in roles, then "Your roles".
 * Only invitable roles (never Owner). The value sent is id ?? role.
 */
export function RoleSelect({
  id,
  roles,
  value,
  onChange,
  disabled,
}: {
  id: string;
  roles: TeamRoleOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const invitable = roles.filter((r) => r.invitable);
  const builtIn = invitable.filter((r) => r.builtIn);
  const custom = invitable.filter((r) => !r.builtIn);
  return (
    <select id={id} className={fieldClass} value={value} disabled={disabled || !invitable.length} onChange={(e) => onChange(e.target.value)}>
      {!invitable.length && <option value="">Loading roles...</option>}
      {builtIn.length > 0 && (
        <optgroup label="Built-in">
          {builtIn.map((r) => (
            <option key={roleValueOf(r)} value={roleValueOf(r)}>
              {r.name}
            </option>
          ))}
        </optgroup>
      )}
      {custom.length > 0 && (
        <optgroup label="Your roles">
          {custom.map((r) => (
            <option key={roleValueOf(r)} value={roleValueOf(r)}>
              {r.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
