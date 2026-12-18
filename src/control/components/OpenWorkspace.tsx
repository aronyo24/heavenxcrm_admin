import { useState } from "react"
import { DoorOpen } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { openWorkspace } from "../lib/api"
import { useControlAuth } from "../lib/auth"
import type { Tenant } from "../lib/types"
import { ConfirmAction } from "./widgets"

/** Opens the company's CRM in a new tab as "HeavenxCRM Support". */
export function OpenWorkspaceButton({ tenant, compact = false }: { tenant: Tenant; compact?: boolean }) {
  const { can } = useControlAuth()
  const [open, setOpen] = useState(false)
  if (!can("tenants.access")) return null

  const blocked = !!tenant.block_reason
  const start = async ({ reason }: { reason: string }) => {
    // The tab must open inside the click itself, or browsers block it as a popup.
    const tab = window.open("about:blank", "_blank")
    if (!tab) {
      toast.error("Your browser blocked the new tab. Allow pop-ups for the Control Center and try again.")
      throw new Error("popup blocked")
    }
    try {
      const { url } = await openWorkspace(tenant.slug, reason)
      tab.opener = null
      tab.location.replace(url)
    } catch (e) {
      tab.close()
      toast.error((e as Error).message)
      throw e
    }
  }

  return (
    <>
      <Button size="sm" variant={compact ? "outline" : "default"} disabled={blocked} onClick={() => setOpen(true)}
        title={blocked ? "This workspace is closed. Activate the company or end maintenance first." : undefined}>
        <DoorOpen className="h-4 w-4" /> {compact ? "Open" : "Open workspace"}
      </Button>
      <ConfirmAction open={open} onOpenChange={setOpen}
        title={`Open ${tenant.name}`}
        description="You get full CRM and admin access in a new tab, signed in as HeavenxCRM Support. The visit and every change you make are logged here. The company's sign-in log does not show it, but records you change there carry the name HeavenxCRM Support."
        requireReason confirmText="Open workspace" onConfirm={start} />
    </>
  )
}
