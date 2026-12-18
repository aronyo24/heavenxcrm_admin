import { Fragment, useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ChevronDown, RefreshCw, Search } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/crm/PageHeader"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { ConfirmAction, Empty, NativeSelect, Pill, Spinner } from "../components/widgets"
import { endVisit, fetchVisit, fetchVisits } from "../lib/api"
import { useControlAuth } from "../lib/auth"
import { formatDateTime } from "../lib/format"
import type { VisitStatus, WorkspaceVisit, WorkspaceVisitDetail } from "../lib/types"

const PAGE = 50
const STATUS: Record<VisitStatus, { pill: string; label: string }> = {
  active: { pill: "active", label: "Inside now" },
  pending: { pill: "pending", label: "Opening" },
  closed: { pill: "inactive", label: "Closed" },
  unused: { pill: "warning", label: "Never opened" },
}

function duration(visit: WorkspaceVisit): string {
  if (!visit.opened_at) return "—"
  const end = visit.ended_at ?? visit.last_seen_at ?? visit.opened_at
  const minutes = Math.round((new Date(end).getTime() - new Date(visit.opened_at).getTime()) / 60_000)
  return minutes < 1 ? "under 1 min" : `${minutes} min`
}

export default function WorkspaceAccessPage() {
  const { can } = useControlAuth()
  const [visits, setVisits] = useState<WorkspaceVisit[] | null>(null)
  const [count, setCount] = useState(0)
  const [active, setActive] = useState(0)
  const [offset, setOffset] = useState(0)
  const [search, setSearch] = useState("")
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const [openId, setOpenId] = useState<number | null>(null)
  const [detail, setDetail] = useState<WorkspaceVisitDetail | null>(null)
  const [ending, setEnding] = useState<WorkspaceVisit | null>(null)

  const load = useCallback(() => {
    fetchVisits({ search: query || undefined, status: status || undefined, limit: PAGE, offset })
      .then((r) => { setVisits(r.results); setCount(r.count); setActive(r.active) })
      .catch((e) => { setVisits((v) => v ?? []); toast.error(e.message) })
  }, [query, status, offset])
  useEffect(() => { load() }, [load])

  const toggle = (id: number) => {
    setDetail(null)
    if (openId === id) { setOpenId(null); return }
    setOpenId(id)
    fetchVisit(id).then(setDetail).catch((e) => { setOpenId(null); toast.error(e.message) })
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Workspace access"
        description="Every time someone on the team opened a company's workspace: who, why, from where and what they changed. Companies have no page that shows this list."
        actions={<Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-4 w-4" /> Refresh</Button>} />

      <form className="flex flex-col gap-3 sm:flex-row sm:items-center"
        onSubmit={(e) => { e.preventDefault(); setOffset(0); setQuery(search.trim()) }}>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" aria-label="Search visits" placeholder="Company, developer, reason or IP address, then Enter" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <NativeSelect className="sm:w-44" aria-label="Status" value={status} onChange={(e) => { setOffset(0); setStatus(e.target.value) }}>
          <option value="">All visits</option>
          <option value="active">Inside now</option>
          <option value="closed">Not active</option>
        </NativeSelect>
        <span className="whitespace-nowrap text-sm text-muted-foreground">{active === 0 ? "Nobody is inside a workspace" : `${active} inside now`}</span>
      </form>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {!visits ? <div className="p-8"><Spinner /></div> : visits.length === 0 ? (
          <div className="p-6"><Empty>{query || status ? "No visits match these filters." : "No one has opened a company workspace yet. Use Open workspace on a company to start."}</Empty></div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead><TableHead>Developer</TableHead><TableHead>Company</TableHead><TableHead>Reason</TableHead>
                  <TableHead>IP address</TableHead><TableHead>Time inside</TableHead><TableHead className="text-right">Changes</TableHead>
                  <TableHead>Status</TableHead><TableHead><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visits.map((v) => (
                  <Fragment key={v.id}>
                    <TableRow>
                      <TableCell className="whitespace-nowrap text-xs">{formatDateTime(v.opened_at ?? v.created_at)}</TableCell>
                      <TableCell className="text-xs">{v.developer_email}</TableCell>
                      <TableCell><Link to={`/companies/${v.tenant_slug}`} className="text-sm font-medium hover:underline">{v.tenant_name}</Link></TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground" title={v.reason}>{v.reason}</TableCell>
                      <TableCell className="font-mono text-xs">{v.ip_address ?? "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs tabular-nums">{duration(v)}</TableCell>
                      <TableCell className="text-right tabular-nums">{v.change_count}</TableCell>
                      <TableCell title={v.end_reason || undefined}><Pill value={STATUS[v.status].pill} label={STATUS[v.status].label} className="whitespace-nowrap normal-case" /></TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {v.status === "active" && can("tenants.access") && (
                            <Button size="sm" variant="outline" onClick={() => setEnding(v)}>End</Button>
                          )}
                          <Button size="sm" variant="ghost" aria-expanded={openId === v.id} aria-label="Show what was done" onClick={() => toggle(v.id)}>
                            <ChevronDown className={cn("h-4 w-4 transition-transform", openId === v.id && "rotate-180")} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                    {openId === v.id && (
                      <TableRow>
                        <TableCell colSpan={9} className="whitespace-normal bg-muted/40 text-xs">
                          {!detail ? <Spinner /> : (
                            <div className="space-y-3 py-1">
                              <p><span className="text-muted-foreground">Reason:</span> {detail.reason}</p>
                              <p className="text-muted-foreground">
                                {detail.ended_at ? `${detail.end_reason} at ${formatDateTime(detail.ended_at)}` : detail.expires_at ? `Ends by ${formatDateTime(detail.expires_at)}` : "The link was not used"}
                                {" · "}{detail.user_agent}
                              </p>
                              {detail.actions.length === 0 ? <p>Nothing was changed or exported.</p> : (
                                <ul className="max-h-72 space-y-1 overflow-auto font-mono text-[11px]">
                                  {detail.actions.map((a) => (
                                    <li key={a.id} className="flex gap-3">
                                      <span className="shrink-0 text-muted-foreground">{formatDateTime(a.created_at)}</span>
                                      <span className="break-all">{a.target}</span>
                                      {!a.success && <span className="text-red-600">failed ({a.status})</span>}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
          <span>{count.toLocaleString()} visit{count === 1 ? "" : "s"}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</Button>
            <Button size="sm" variant="outline" disabled={offset + PAGE >= count} onClick={() => setOffset(offset + PAGE)}>Older</Button>
          </div>
        </div>
      </div>

      <ConfirmAction open={!!ending} onOpenChange={(o) => !o && setEnding(null)}
        title="End this visit?" description={ending && `${ending.developer_email} is signed out of ${ending.tenant_name} immediately.`}
        confirmText="End visit" destructive
        onConfirm={() => endVisit(ending!.id).then(() => { toast.success("Visit ended"); load() }).catch((e) => { toast.error(e.message); throw e })} />
    </div>
  )
}
