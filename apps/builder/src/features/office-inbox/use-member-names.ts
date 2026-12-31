"use client"

import { useMemo } from "react"
import {
  useWorkspaceMembers,
  workspaceMemberLabel,
} from "@/features/users/provider/user-hook"
import { useWorkspaceId } from "@/hooks/routing"

/** The workspace members' names by user id, from the shared members query. */
export function useMemberNames(): ReadonlyMap<string, string> {
  const { data: members } = useWorkspaceMembers(useWorkspaceId())
  return useMemo(
    () =>
      new Map(
        (members ?? []).flatMap((member) =>
          member.user?.id
            ? [[member.user.id, workspaceMemberLabel(member)] as const]
            : [],
        ),
      ),
    [members],
  )
}
