"use client";

import { useEffect, useState } from "react";
import { ChipTabs, PageHeader } from "@/shared/ui/seller";
import { useTeamStore } from "../team.store";
import { MembersTab } from "./MembersTab";
import { RolesTab } from "./RolesTab";

type Tab = "MEMBERS" | "ROLES";

/** Owner only (TEAM_MANAGE): members and the roles they can be given. */
export default function TeamPage() {
  const { members, roles, fetchTeam, fetchRoles } = useTeamStore();
  const [tab, setTab] = useState<Tab>("MEMBERS");

  // Both tabs use roles (invite dropdown, member counts), so load both up front.
  useEffect(() => {
    fetchTeam();
    fetchRoles();
  }, [fetchTeam, fetchRoles]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Team" />
      <ChipTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "MEMBERS", label: "Members", count: members.length || undefined },
          { value: "ROLES", label: "Roles", count: roles.length || undefined },
        ]}
      />
      {tab === "MEMBERS" ? <MembersTab /> : <RolesTab />}
    </div>
  );
}
