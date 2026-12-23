import { useCallback, useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { AlertTriangle, Building2, CornerUpLeft, Inbox, MessageSquareText, Search, UserCheck } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/crm/PageHeader"
import { StatTile } from "@/components/crm/StatTile"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import { Empty, NativeSelect, Spinner } from "../components/widgets"
import { PriorityLabel, StatusBadge } from "../components/support-parts"
import { fetchSupportTickets } from "../lib/api"
import { useControlAuth } from "../lib/auth"
import { formatDateTime, timeAgo } from "../lib/format"
import type { SupportTicket, SupportTicketList, TicketFilter, TicketPriority } from "../lib/types"

const PAGE = 30

const STATUS_OPTIONS: { value: TicketFilter; label: string }[] = [
  { value: "active", label: "Active (open, in progress, waiting)" },
  { value: "needs_reply", label: "Needs a reply from us" },
  { value: "open", label: "Open" },
  { value: "in_progress", label: "In progress" },
  { value: "waiting", label: "Waiting for customer" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All tickets" },
]

const PRIORITY_EDGE: Record<TicketPriority, string> = {
  urgent: "border-l-red-500",
  high: "border-l-amber-500",
  normal: "border-l-sky-500",
  low: "border-l-slate-300",
}

export default function SupportPage() {
  const { can } = useControlAuth()
  const [data, setData] = useState<SupportTicketList | null>(null)
  const [offset, setOffset] = useState(0)
  const [status, setStatus] = useState<TicketFilter>("active")
  const [priority, setPriority] = useState<TicketPriority | "">("")
  const [tenant, setTenant] = useState("")
  const [assigned, setAssigned] = useState<"me" | "none" | "">("")
  const [q, setQ] = useState("")

  const load = useCallback((off = 0, query = q) => fetchSupportTickets({
    status, priority, tenant: tenant || undefined, assigned, q: query.trim() || undefined, limit: PAGE, offset: off,
  })
    .then((r) => { setData(r); setOffset(off) })
    .catch((e) => toast.error(e.message)), [status, priority, tenant, assigned]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { void load(0) }, [load])
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void load(offset) }
    const timer = setInterval(refresh, 60000)
    window.addEventListener("control:support-changed", refresh)
    return () => { clearInterval(timer); window.removeEventListener("control:support-changed", refresh) }
  }, [load, offset])

  if (!can("support.manage")) {
    return <Empty>You need the “support.manage” permission to answer support tickets.</Empty>
  }

  const counts = data?.counts
  const quick = (next: { status?: TicketFilter; assigned?: "me" | "none" | "" }) => {
    setStatus(next.status ?? "active")
    setAssigned(next.assigned ?? "")
    setPriority("")
  }

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Business" title="Support tickets"
        description="Questions and problems sent by company staff from Help & support in their CRM. Oldest waiting and most urgent come first. Every reply is emailed to the person who asked." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Needs a reply" value={counts?.needs_reply ?? "—"} icon={CornerUpLeft} tone={counts?.needs_reply ? "amber" : "emerald"}
          hint="Customer is waiting for us" active={status === "needs_reply" && !assigned} onClick={() => quick({ status: "needs_reply" })} />
        <StatTile label="Unassigned" value={counts?.unassigned ?? "—"} icon={Inbox} tone="sky" hint="Active, nobody owns it"
          active={status === "active" && assigned === "none"} onClick={() => quick({ assigned: "none" })} />
        <StatTile label="Assigned to me" value={counts?.mine ?? "—"} icon={UserCheck} tone="violet" hint="Active tickets you own"
          active={status === "active" && assigned === "me"} onClick={() => quick({ assigned: "me" })} />
        <StatTile label="High & urgent" value={counts?.urgent ?? "—"} icon={AlertTriangle} tone={counts?.urgent ? "red" : "slate"} hint="Active tickets" />
      </div>

      <form className="flex flex-col gap-3 lg:flex-row" onSubmit={(e) => { e.preventDefault(); void load(0) }}>
        <NativeSelect className="lg:w-64" value={status} onChange={(e) => setStatus(e.target.value as TicketFilter)} aria-label="Status">
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}{counts && s.value in counts ? ` (${counts[s.value as keyof typeof counts] ?? 0})` : ""}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect className="lg:w-36" value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority | "")} aria-label="Priority">
          <option value="">Any priority</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="normal">Normal</option>
          <option value="low">Low</option>
        </NativeSelect>
        <NativeSelect className="lg:w-48" value={tenant} onChange={(e) => setTenant(e.target.value)} aria-label="Company">
          <option value="">All companies</option>
          {data?.companies.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </NativeSelect>
        <NativeSelect className="lg:w-40" value={assigned} onChange={(e) => setAssigned(e.target.value as "me" | "none" | "")} aria-label="Assigned">
          <option value="">Anyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
        </NativeSelect>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Subject, person, email, company or HX number" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button type="submit" variant="outline">Search</Button>
      </form>

      {!data ? <div className="flex justify-center p-10"><Spinner className="h-5 w-5" /></div> : data.results.length === 0 ? (
        <Empty>{status === "needs_reply" ? "Nobody is waiting for a reply. Nice work." : status === "active" && !q ? "No active tickets." : "No tickets match."}</Empty>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Ticket</TableHead>
                <TableHead>Company & person</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Assigned to</TableHead>
                <TableHead className="pr-4 text-right">Last activity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.results.map((t) => <TicketRow key={t.id} ticket={t} />)}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between border-t px-4 py-2.5 text-xs text-muted-foreground">
            <span>{data.count.toLocaleString()} ticket(s)</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => load(Math.max(0, offset - PAGE))}>Previous</Button>
              <Button size="sm" variant="outline" disabled={offset + PAGE >= data.count} onClick={() => load(offset + PAGE)}>Next</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function TicketRow({ ticket: t }: { ticket: SupportTicket }) {
  const navigate = useNavigate()
  const ours = t.awaiting === "support" && ["open", "in_progress", "waiting"].includes(t.status)
  const since = t.last_reply_at ?? t.created_at
  const path = `/support/${t.id}`
  return (
    <TableRow
      onClick={() => navigate(path)}
      className={cn("cursor-pointer", ["resolved", "closed"].includes(t.status) && "opacity-75")}
    >
      <TableCell className={cn("border-l-4 pl-3", PRIORITY_EDGE[t.priority])}>
        <div className="min-w-[220px] max-w-[300px]">
          <div className="flex items-center gap-2">
            {t.unread && <span className="h-2 w-2 flex-shrink-0 rounded-full bg-amber-500" title="New message you haven't opened" />}
            <span className="text-xs font-medium tabular-nums tracking-wide text-muted-foreground">{t.number}</span>
            <span className="truncate text-xs text-muted-foreground">· {t.category_label}</span>
            {(t.message_count ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground" title={`${t.message_count} message(s)`}>
                <MessageSquareText className="h-3 w-3" />{t.message_count}
              </span>
            )}
          </div>
          {/* A real link, so the ticket can also open in a new tab. */}
          <Link to={path} onClick={(e) => e.stopPropagation()}
            className={cn("mt-0.5 block truncate hover:underline", t.unread ? "font-bold" : "font-semibold")} title={t.subject}>
            {t.subject}
          </Link>
          {ours && (
            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
              <CornerUpLeft className="h-3 w-3" /> Reply needed
            </span>
          )}
        </div>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <p className="flex items-center gap-1.5 text-sm"><Building2 className="h-3.5 w-3.5 text-muted-foreground" />{t.tenant_name}</p>
        <p className="text-xs text-muted-foreground">{t.requester_name} · {t.requester_role_label}</p>
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs"><PriorityLabel priority={t.priority} label={t.priority_label} /></TableCell>
      <TableCell className="whitespace-nowrap"><StatusBadge status={t.status} /></TableCell>
      <TableCell className="whitespace-nowrap text-xs">
        {t.assigned_name
          ? <span className="inline-flex items-center gap-1"><UserCheck className="h-3 w-3 text-muted-foreground" />{t.assigned_name.split(" · ")[0]}</span>
          : <span className="text-muted-foreground">Unassigned</span>}
      </TableCell>
      <TableCell className="whitespace-nowrap pr-4 text-right text-xs">
        <p title={formatDateTime(since)} className={cn("font-medium", ours && "text-amber-700 dark:text-amber-400")}>
          {ours ? waitingText(since) : `Updated ${timeAgo(t.updated_at)}`}
        </p>
        <p className="text-muted-foreground">Opened {formatDateTime(t.created_at)}</p>
      </TableCell>
    </TableRow>
  )
}

function waitingText(since: string) {
  const ago = timeAgo(since)
  return ago === "just now" ? "Waiting since just now" : `Waiting ${ago.replace(" ago", "")}`
}
