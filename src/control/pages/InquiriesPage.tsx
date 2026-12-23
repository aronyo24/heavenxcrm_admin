import { useEffect, useState } from "react"
import {
  CalendarCheck, Copy, CreditCard, Inbox, Mail, MessageCircle, Phone, PhoneCall, Search, Trash2, Trophy, UserCheck,
} from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/crm/PageHeader"
import { StatTile } from "@/components/crm/StatTile"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { useControlAuth } from "../lib/auth"
import { ConfirmAction, Empty, Field, NativeSelect, Pill, Spinner } from "../components/widgets"
import { deleteInquiry, fetchInquiries, updateInquiry } from "../lib/api"
import { formatDateTime, timeAgo } from "../lib/format"
import type { Inquiry, InquiryKind, InquiryList, InquiryStatus } from "../lib/types"

const PAGE = 50

const STATUSES: { value: InquiryStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "demo_scheduled", label: "Demo scheduled" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Closed / lost" },
  { value: "spam", label: "Spam" },
]
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label])) as Record<InquiryStatus, string>
const STATUS_EDGE: Record<InquiryStatus, string> = {
  new: "border-l-sky-500",
  contacted: "border-l-amber-500",
  demo_scheduled: "border-l-violet-500",
  won: "border-l-emerald-500",
  lost: "border-l-slate-400",
  spam: "border-l-red-400",
}

/** Lets the sidebar badge refresh straight away. */
const changed = () => window.dispatchEvent(new Event("control:inquiries-changed"))

function planText(i: Inquiry) {
  if (!i.plan_name) return null
  return i.billing ? `${i.plan_name} · ${i.billing === "yearly" ? "Yearly" : "Monthly"}` : i.plan_name
}

function whatsappUrl(phone: string) {
  const digits = phone.replace(/\D/g, "")
  return digits.length >= 8 ? `https://wa.me/${digits}` : null
}

export default function InquiriesPage() {
  const { can } = useControlAuth()
  const [data, setData] = useState<InquiryList | null>(null)
  const [offset, setOffset] = useState(0)
  const [status, setStatus] = useState<InquiryStatus | "open" | "all">("open")
  const [kind, setKind] = useState<InquiryKind | "">("")
  const [q, setQ] = useState("")
  const [selected, setSelected] = useState<Inquiry | null>(null)

  const load = (off = 0) => fetchInquiries({ status, kind, q: q.trim() || undefined, limit: PAGE, offset: off })
    .then((r) => { setData(r); setOffset(off) })
    .catch((e) => toast.error(e.message))
  useEffect(() => { void load(0) }, [status, kind]) // eslint-disable-line react-hooks/exhaustive-deps

  const onSaved = (item: Inquiry) => {
    setSelected(item)
    changed()
    void load(offset)
  }

  if (!can("sales.manage")) {
    return <Empty>You need the “sales.manage” permission to see website requests.</Empty>
  }

  const counts = data?.counts
  const tile = (value: InquiryStatus) => ({
    active: status === value,
    onClick: () => setStatus(status === value ? "open" : value),
  })

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Business" title="Website requests"
        description="Demo requests and plan enquiries sent from the HeavenxCRM website. Contact the visitor, then move the request along: contacted, demo scheduled, won or closed." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="New — not handled yet" value={counts?.new ?? "—"} icon={Inbox} tone={counts?.new ? "sky" : "emerald"} {...tile("new")} />
        <StatTile label="Contacted" value={counts?.contacted ?? "—"} icon={PhoneCall} tone="amber" {...tile("contacted")} />
        <StatTile label="Demo scheduled" value={counts?.demo_scheduled ?? "—"} icon={CalendarCheck} tone="violet" {...tile("demo_scheduled")} />
        <StatTile label="Won" value={counts?.won ?? "—"} icon={Trophy} tone="emerald" {...tile("won")} />
      </div>

      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void load(0) }}>
        <NativeSelect className="sm:w-52" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="open">Open (new, contacted, demo)</option>
          <option value="all">All requests</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </NativeSelect>
        <NativeSelect className="sm:w-44" value={kind} onChange={(e) => setKind(e.target.value as InquiryKind | "")}>
          <option value="">Demo & plan</option>
          <option value="demo">Demo requests</option>
          <option value="plan">Plan enquiries</option>
        </NativeSelect>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Name, company, email, phone or plan" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button type="submit" variant="outline">Search</Button>
      </form>

      {!data ? <div className="flex justify-center p-10"><Spinner className="h-5 w-5" /></div> : data.results.length === 0 ? (
        <Empty>{status === "open" && !q ? "No open requests. New demo and plan requests from the website will appear here." : "No requests match."}</Empty>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Contact</TableHead>
                <TableHead>Request</TableHead>
                <TableHead>Email & phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Assigned to</TableHead>
                <TableHead className="pr-4 text-right">Received</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.results.map((i) => (
                <TableRow
                  key={i.id} tabIndex={0} aria-label={`Open the request from ${i.name}`}
                  onClick={() => setSelected(i)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(i) } }}
                  className={cn("cursor-pointer outline-none focus-visible:bg-muted/60", ["lost", "spam"].includes(i.status) && "opacity-70")}
                >
                  <TableCell className={cn("border-l-4 pl-3", STATUS_EDGE[i.status])}>
                    <div className="flex min-w-[190px] items-center gap-3">
                      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-violet-500 text-sm font-bold text-white">
                        {(i.name || "?")[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{i.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{i.company}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="max-w-[240px]">
                      {i.kind === "plan" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-500/30 dark:text-sky-300">
                          <CreditCard className="h-3 w-3" /> {planText(i)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-500/30 dark:text-violet-300">
                          <CalendarCheck className="h-3 w-3" /> Demo{i.plan_name ? ` · ${i.plan_name}` : ""}
                        </span>
                      )}
                      {i.team_size ? <p className="mt-1 text-xs text-muted-foreground">Team: {i.team_size}</p> : null}
                      {i.message ? <p className="mt-0.5 truncate text-xs text-muted-foreground" title={i.message}>“{i.message}”</p> : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      <p className="flex items-center gap-1.5 whitespace-nowrap"><Mail className="h-3 w-3 text-muted-foreground" />{i.email}</p>
                      {i.phone ? <p className="flex items-center gap-1.5 whitespace-nowrap tabular-nums text-muted-foreground"><Phone className="h-3 w-3" />{i.phone}</p> : null}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap [&_span]:whitespace-nowrap"><Pill value={i.status} label={STATUS_LABEL[i.status]} /></TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {i.assigned_to_name
                      ? <span className="inline-flex items-center gap-1"><UserCheck className="h-3 w-3 text-muted-foreground" />{i.assigned_to_name}</span>
                      : <span className="text-muted-foreground">Nobody</span>}
                  </TableCell>
                  <TableCell className="whitespace-nowrap pr-4 text-right text-xs">
                    <p className="font-medium">{timeAgo(i.created_at)}</p>
                    <p className="text-muted-foreground">{formatDateTime(i.created_at)}</p>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <div className="flex items-center justify-between border-t px-4 py-2.5 text-xs text-muted-foreground">
            <span>{data.count.toLocaleString()} request(s)</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => load(Math.max(0, offset - PAGE))}>Newer</Button>
              <Button size="sm" variant="outline" disabled={offset + PAGE >= data.count} onClick={() => load(offset + PAGE)}>Older</Button>
            </div>
          </div>
        </div>
      )}

      <InquirySheet
        key={selected?.id ?? "none"}
        item={selected}
        assignees={data?.assignees ?? []}
        onClose={() => setSelected(null)}
        onSaved={onSaved}
        onDeleted={() => { setSelected(null); changed(); void load(offset) }}
      />
    </div>
  )
}

function InquirySheet({ item, assignees, onClose, onSaved, onDeleted }: {
  item: Inquiry | null
  assignees: { id: number; name: string }[]
  onClose: () => void
  onSaved: (item: Inquiry) => void
  onDeleted: () => void
}) {
  const { developer } = useControlAuth()
  // Remounted for each request (key), so these start from the request itself.
  const [status, setStatus] = useState<InquiryStatus>(item?.status ?? "new")
  const [notes, setNotes] = useState(item?.notes ?? "")
  const [assigned, setAssigned] = useState<number | null>(item?.assigned_to ?? null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (!item) return <Sheet open={false} onOpenChange={onClose}><SheetContent /></Sheet>

  const dirty = status !== item.status || notes !== item.notes || assigned !== item.assigned_to
  const save = async (patch: Partial<Pick<Inquiry, "status" | "notes" | "assigned_to">>) => {
    setBusy(true)
    try {
      const saved = await updateInquiry(item.id, patch)
      toast.success("Request updated")
      onSaved(saved)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const wa = item.phone ? whatsappUrl(item.phone) : null
  const subject = encodeURIComponent(item.kind === "plan" && item.plan_name ? `Your HeavenxCRM ${item.plan_name} plan request` : "Your HeavenxCRM demo request")
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast.success("Copied"), () => toast.error("Copy failed"))

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="pr-8">
          <div className="flex flex-wrap items-center gap-2">
            <Pill value={item.status} label={STATUS_LABEL[item.status]} />
            <span className="text-xs text-muted-foreground">{item.kind_label} · {formatDateTime(item.created_at)}</span>
          </div>
          <SheetTitle className="text-xl">{item.name}</SheetTitle>
          <SheetDescription>{item.company}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          <section className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Button asChild variant="outline" size="sm"><a href={`mailto:${item.email}?subject=${subject}`}><Mail className="h-4 w-4" /> Email</a></Button>
            {item.phone && <Button asChild variant="outline" size="sm"><a href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}><Phone className="h-4 w-4" /> Call</a></Button>}
            {wa && <Button asChild variant="outline" size="sm"><a href={wa} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" /> WhatsApp</a></Button>}
          </section>

          <dl className="divide-y rounded-xl border text-sm">
            {[
              ["Email", <span className="flex items-center gap-2 break-all">{item.email}<button type="button" title="Copy" onClick={() => copy(item.email)} className="text-muted-foreground hover:text-foreground"><Copy className="h-3.5 w-3.5" /></button></span>],
              ["Phone / WhatsApp", item.phone || "—"],
              ["Request", item.kind_label],
              ["Plan", planText(item) ?? "Not sure yet"],
              ["Team size", item.team_size || "—"],
              ["Sent", `${formatDateTime(item.created_at)} (${timeAgo(item.created_at)})`],
              ...(item.handled_at ? [["First handled", `${item.handled_by_name ?? "—"}, ${formatDateTime(item.handled_at)}`]] : []),
            ].map(([label, value]) => (
              <div key={label as string} className="grid grid-cols-[130px_1fr] gap-3 px-4 py-2.5">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 font-medium">{value}</dd>
              </div>
            ))}
          </dl>

          {item.message && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Their message</p>
              <p className="whitespace-pre-wrap rounded-xl bg-muted/50 p-4 text-sm">{item.message}</p>
            </div>
          )}

          <div className="space-y-4 rounded-xl border p-4">
            <p className="text-sm font-semibold">Follow-up</p>
            <div className="flex flex-wrap gap-1.5">
              {STATUSES.map((s) => (
                <button key={s.value} type="button" onClick={() => setStatus(s.value)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset transition",
                    status === s.value ? "bg-foreground text-background ring-foreground" : "text-muted-foreground ring-border hover:text-foreground",
                  )}>
                  {s.label}
                </button>
              ))}
            </div>
            <Field label="Assigned to">
              <div className="flex gap-2">
                <NativeSelect value={assigned ?? ""} onChange={(e) => setAssigned(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Nobody</option>
                  {assignees.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </NativeSelect>
                {developer && assigned !== developer.id && (
                  <Button type="button" variant="outline" size="sm" className="h-9 flex-shrink-0" onClick={() => setAssigned(developer.id)}>Me</Button>
                )}
              </div>
            </Field>
            <Field label="Internal notes" hint="Only your team sees these.">
              <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Called on Monday, demo booked for Thursday 3 pm" />
            </Field>
            <div className="flex justify-end">
              <Button disabled={!dirty || busy} onClick={() => save({ status, notes, assigned_to: assigned })}>
                {busy && <Spinner className="mr-1" />} Save
              </Button>
            </div>
          </div>

          <div className="space-y-1 text-xs text-muted-foreground">
            {item.page_url && <p className="break-all">Sent from: {item.page_url}</p>}
            {item.ip_address && <p>IP address: {item.ip_address}</p>}
          </div>

          <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-500/10 hover:text-red-600" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="h-4 w-4" /> Delete request
          </Button>
        </div>

        <ConfirmAction open={confirmDelete} onOpenChange={setConfirmDelete} destructive confirmText="Delete"
          title="Delete this request?"
          description="It is removed for good. To keep it but take it off the list, mark it Closed / lost or Spam instead."
          onConfirm={() => deleteInquiry(item.id).then(() => { toast.success("Request deleted"); onDeleted() }).catch((e) => toast.error(e.message))} />
      </SheetContent>
    </Sheet>
  )
}
