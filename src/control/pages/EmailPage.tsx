import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react"
import {
  AlertTriangle, BellRing, CheckCircle2, CircleDashed, Eye, Inbox, KeyRound, LifeBuoy, Mail, Pencil, RefreshCw, Search,
  Send, Server, Trash2, XCircle,
} from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/crm/PageHeader"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { ConfirmAction, Empty, Field, NativeSelect, Panel, Spinner } from "../components/widgets"
import {
  fetchEmailLog, fetchEmailPreviews, fetchPlatformEmail, removeMailbox, saveMailbox, saveMailSettings, testMailbox,
} from "../lib/api"
import { useControlAuth } from "../lib/auth"
import { formatDateTime, timeAgo } from "../lib/format"
import type {
  EmailLogPage, EmailPreview, MailboxDraft, MailboxRow, MailPurpose, MailSettings, PlatformEmailState,
} from "../lib/types"

const ICONS: Record<MailPurpose, typeof Mail> = { account: KeyRound, support: LifeBuoy, sales: Inbox }
const EXAMPLES: Record<MailPurpose, { name: string; email: string }> = {
  account: { name: "HeavenxCRM", email: "no-reply@heavenxcrm.com" },
  support: { name: "HeavenxCRM Support", email: "support@heavenxcrm.com" },
  sales: { name: "HeavenxCRM Sales", email: "sales@heavenxcrm.com" },
}
const VIA_LABEL: Record<string, string> = {
  account: "Password reset mailbox", support: "Support mailbox", sales: "Website requests mailbox",
  server: "Server default (.env)", company: "Company's own mailbox", "?": "Unknown",
}
const KIND_LABEL: Record<string, string> = {
  password_reset: "Password reset", test: "Test email", inquiry_team: "Website request → team",
  inquiry_visitor: "Website request → visitor", ticket_team: "New ticket → team", ticket_requester: "New ticket → requester",
  ticket_team_reply: "Ticket reply → team", ticket_reply: "Support reply → requester", workspace_welcome: "Workspace welcome",
  workspace_invite: "Workspace invitation", security_alert: "Security alert", storage_alert: "Storage alert",
}

export default function EmailPage() {
  const [state, setState] = useState<PlatformEmailState | null>(null)
  const load = () => fetchPlatformEmail().then(setState).catch((e) => toast.error(e.message))
  useEffect(() => { void load() }, [])

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Administration" title="Email"
        description="The mailboxes the platform sends from, who is told about new website requests and support tickets, and what each email looks like."
        actions={<Button variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" /> Refresh</Button>} />

      {!state ? <div className="flex justify-center p-10"><Spinner className="h-5 w-5" /></div> : (
        <>
          <Summary state={state} />
          <Tabs defaultValue="mailboxes">
            <TabsList className="flex-wrap">
              <TabsTrigger value="mailboxes"><Server className="h-3.5 w-3.5" /> Mailboxes</TabsTrigger>
              <TabsTrigger value="notifications"><BellRing className="h-3.5 w-3.5" /> Automatic emails</TabsTrigger>
              <TabsTrigger value="previews"><Eye className="h-3.5 w-3.5" /> Previews</TabsTrigger>
              <TabsTrigger value="log"><Send className="h-3.5 w-3.5" /> Delivery log</TabsTrigger>
            </TabsList>
            <TabsContent value="mailboxes" className="mt-4"><Mailboxes state={state} onChange={setState} /></TabsContent>
            <TabsContent value="notifications" className="mt-4"><Notifications key={state.settings.updated_at ?? "default"} state={state} onChange={setState} /></TabsContent>
            <TabsContent value="previews" className="mt-4"><Previews /></TabsContent>
            <TabsContent value="log" className="mt-4"><DeliveryLog /></TabsContent>
          </Tabs>
        </>
      )}
    </div>
  )
}

// -- summary -----------------------------------------------------------------------------

function mailboxStatus(row: MailboxRow): { tone: "ok" | "warn" | "bad" | "off"; label: string } {
  const box = row.mailbox
  if (!box) return { tone: "off", label: row.route.via === "server" ? "Uses server default" : "Uses password reset mailbox" }
  if (!box.is_enabled) return { tone: "off", label: "Switched off" }
  if (box.last_test_ok === false) return { tone: "bad", label: "Last test failed" }
  if (box.last_test_ok) return { tone: "ok", label: "Connected" }
  return { tone: "warn", label: "Not tested yet" }
}

const TONES = {
  ok: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/30 dark:text-emerald-300",
  warn: "bg-amber-500/10 text-amber-700 ring-amber-500/30 dark:text-amber-300",
  bad: "bg-red-500/10 text-red-700 ring-red-500/30 dark:text-red-300",
  off: "bg-slate-500/10 text-slate-600 ring-slate-500/30 dark:text-slate-300",
}
const STATUS_ICON = { ok: CheckCircle2, warn: AlertTriangle, bad: XCircle, off: CircleDashed }

function StatusPill({ row }: { row: MailboxRow }) {
  const s = mailboxStatus(row)
  const Icon = STATUS_ICON[s.tone]
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", TONES[s.tone])}>
      <Icon className="h-3 w-3" /> {s.label}
    </span>
  )
}

function Summary({ state }: { state: PlatformEmailState }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {state.mailboxes.map((row) => {
        const Icon = ICONS[row.purpose]
        return (
          <div key={row.purpose} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Icon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" /> {row.label}
            </div>
            <p className="mt-2 truncate text-sm font-semibold" title={row.route.from}>{row.route.from}</p>
            <div className="mt-2"><StatusPill row={row} /></div>
          </div>
        )
      })}
      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Send className="h-4 w-4 text-cyan-600 dark:text-cyan-400" /> Last 7 days</div>
        <p className="mt-2 text-sm"><b className="text-lg tabular-nums">{state.stats.sent_7d}</b> sent</p>
        <p className={cn("mt-1 text-xs", state.stats.failed_7d ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground")}>
          {state.stats.failed_7d} failed
        </p>
      </div>
    </div>
  )
}

// -- mailboxes ---------------------------------------------------------------------------

function Mailboxes({ state, onChange }: { state: PlatformEmailState; onChange: (s: PlatformEmailState) => void }) {
  const { developer } = useControlAuth()
  const [editing, setEditing] = useState<MailboxRow | null>(null)
  const [testing, setTesting] = useState<MailboxRow | null>(null)
  const [removing, setRemoving] = useState<MailboxRow | null>(null)

  return (
    <div className="space-y-4">
      {!state.server_default.sends_real_mail && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>The server has no mail server in its .env, so any email without a mailbox below is <b>not delivered</b>.
            Set up at least the password reset mailbox: the others use it until they have their own.</p>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        {state.mailboxes.map((row) => {
          const Icon = ICONS[row.purpose]
          const box = row.mailbox
          return (
            <section key={row.purpose} className="flex flex-col rounded-xl border bg-card p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-700 dark:text-cyan-300">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-semibold">{row.label}</h3>
                  <p className="text-xs text-muted-foreground">{row.description}</p>
                </div>
              </div>
              <div className="mt-4 flex-1 space-y-2 text-sm">
                <StatusPill row={row} />
                {box ? (
                  <dl className="space-y-1.5 text-xs">
                    <Info label="Sends as">{box.from_name ? `${box.from_name} <${box.from_email}>` : box.from_email}</Info>
                    {box.reply_to && <Info label="Replies go to">{box.reply_to}</Info>}
                    <Info label="Server">{box.host}:{box.port} · {box.security === "ssl" ? "SSL/TLS" : box.security === "starttls" ? "STARTTLS" : "no encryption"}</Info>
                    {box.last_test_at && <Info label="Last test">{timeAgo(box.last_test_at)}{box.last_test_ok ? " · delivered" : " · failed"}</Info>}
                    {box.last_test_ok === false && box.last_test_error && (
                      <p className="rounded-md bg-red-500/10 p-2 text-red-700 dark:text-red-300">{box.last_test_error}</p>
                    )}
                  </dl>
                ) : (
                  <p className="rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                    Not set up. This mail is sent by <b>{VIA_LABEL[row.route.via]}</b> as {row.route.from}.
                  </p>
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setEditing(row)}>
                  {box ? <><Pencil className="h-3.5 w-3.5" /> Edit</> : <><Mail className="h-3.5 w-3.5" /> Set up mailbox</>}
                </Button>
                {box && <Button size="sm" variant="outline" onClick={() => setTesting(row)}><Send className="h-3.5 w-3.5" /> Send test</Button>}
                {box && <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setRemoving(row)} title="Remove"><Trash2 className="h-3.5 w-3.5" /></Button>}
              </div>
            </section>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Platform email never goes out through a company's own connected mailbox. Passwords are stored encrypted and never shown again.
      </p>

      {editing && (
        <MailboxEditor row={editing} presets={state.presets} onClose={() => setEditing(null)}
          onSaved={(s, test) => {
            onChange(s)
            const row = s.mailboxes.find((m) => m.purpose === editing.purpose)!
            setEditing(null)
            if (test) setTesting(row)
          }} />
      )}
      {testing && <TestDialog row={testing} defaultTo={developer?.email ?? ""} onClose={() => setTesting(null)} onDone={onChange} />}
      <ConfirmAction open={!!removing} onOpenChange={(o) => !o && setRemoving(null)} title={`Remove the ${removing?.label.toLowerCase()} mailbox?`}
        description={removing?.purpose === "account"
          ? "Password resets (and every mailbox that is not set up) will be sent by the server's .env mail settings."
          : "This mail will be sent by the password reset mailbox instead."}
        confirmText="Remove" destructive
        onConfirm={() => removeMailbox(removing!.purpose).then((s) => { onChange(s); toast.success("Mailbox removed") }).catch((e) => toast.error(e.message))} />
    </div>
  )
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-2">
      <dt className="w-24 flex-shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  )
}

function MailboxEditor({ row, presets, onClose, onSaved }: {
  row: MailboxRow; presets: PlatformEmailState["presets"]; onClose: () => void; onSaved: (s: PlatformEmailState, test: boolean) => void
}) {
  const box = row.mailbox
  const example = EXAMPLES[row.purpose]
  const [d, setD] = useState<MailboxDraft>(() => ({
    is_enabled: box?.is_enabled ?? true, from_name: box?.from_name ?? example.name, from_email: box?.from_email ?? "",
    reply_to: box?.reply_to ?? "", host: box?.host ?? "", port: box?.port ?? 587, security: box?.security ?? "starttls",
    username: box?.username ?? "", password: "",
  }))
  const [preset, setPreset] = useState(() => presets.find((p) => p.host && p.host === box?.host)?.key ?? (box ? "custom" : ""))
  const [busy, setBusy] = useState(false)
  const hint = presets.find((p) => p.key === preset)?.hint
  const set = (patch: Partial<MailboxDraft>) => setD((prev) => ({ ...prev, ...patch }))

  const pick = (key: string) => {
    setPreset(key)
    const p = presets.find((x) => x.key === key)
    if (p) set({ host: p.host, port: p.port, security: p.security })
  }

  const submit = async (test: boolean) => {
    setBusy(true)
    try {
      const body = { ...d, username: d.username || d.from_email }
      onSaved(await saveMailbox(row.purpose, body), test)
      toast.success("Mailbox saved")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{box ? "Edit" : "Set up"} the {row.label.toLowerCase()} mailbox</DialogTitle>
          <DialogDescription>{row.description}</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); void submit(false) }}>
          <fieldset className="space-y-3">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">How it looks to the reader</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Sender name"><Input value={d.from_name} onChange={(e) => set({ from_name: e.target.value })} placeholder={example.name} /></Field>
              <Field label="Sender email"><Input type="email" required value={d.from_email} onChange={(e) => set({ from_email: e.target.value })} placeholder={example.email} /></Field>
            </div>
            <Field label="Replies go to (optional)" hint="Leave empty to receive replies at the sender email.">
              <Input type="email" value={d.reply_to} onChange={(e) => set({ reply_to: e.target.value })} placeholder={row.purpose === "account" ? "support@heavenxcrm.com" : ""} />
            </Field>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mail server (SMTP)</legend>
            <Field label="Email provider">
              <NativeSelect value={preset} onChange={(e) => pick(e.target.value)}>
                <option value="" disabled>Choose your provider…</option>
                {presets.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </NativeSelect>
            </Field>
            {hint && <p className="rounded-md bg-sky-500/10 p-2.5 text-xs text-sky-900 dark:text-sky-100">{hint}</p>}
            <div className="grid gap-3 sm:grid-cols-[1fr_90px_130px]">
              <Field label="Host"><Input required value={d.host} onChange={(e) => set({ host: e.target.value.trim() })} placeholder="smtp.gmail.com" /></Field>
              <Field label="Port"><Input type="number" required min={1} max={65535} value={d.port} onChange={(e) => set({ port: Number(e.target.value) })} /></Field>
              <Field label="Security">
                <NativeSelect value={d.security} onChange={(e) => set({ security: e.target.value as MailboxDraft["security"] })}>
                  <option value="starttls">STARTTLS</option><option value="ssl">SSL/TLS</option><option value="none">None</option>
                </NativeSelect>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Username" hint="Usually the full email address.">
                <Input value={d.username} onChange={(e) => set({ username: e.target.value })} placeholder={d.from_email || "name@yourdomain.com"} autoComplete="off" />
              </Field>
              <Field label="Password" hint={box?.has_password ? "Saved. Leave empty to keep it." : "Gmail / Microsoft 365: an App Password."}>
                <Input type="password" value={d.password} onChange={(e) => set({ password: e.target.value })}
                  placeholder={box?.has_password ? "••••••••••" : ""} autoComplete="new-password" />
              </Field>
            </div>
          </fieldset>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-cyan-600" checked={d.is_enabled} onChange={(e) => set({ is_enabled: e.target.checked })} />
            <span><span className="font-medium">Use this mailbox</span>
              <span className="block text-xs text-muted-foreground">Turn off to keep the settings but send this mail from the {row.purpose === "account" ? "server default" : "password reset mailbox"} for now.</span></span>
          </label>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="outline" disabled={busy}>Save</Button>
            <Button type="button" disabled={busy} onClick={(e) => { const f = (e.currentTarget.closest("form") as HTMLFormElement); if (f.reportValidity()) void submit(true) }}>
              {busy && <Spinner />} Save and send test
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TestDialog({ row, defaultTo, onClose, onDone }: {
  row: MailboxRow; defaultTo: string; onClose: () => void; onDone: (s: PlatformEmailState) => void
}) {
  const [to, setTo] = useState(defaultTo)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; error: string; to: string } | null>(null)

  const run = async () => {
    setBusy(true)
    setResult(null)
    try {
      const res = await testMailbox(row.purpose, to)
      setResult(res)
      onDone(res.state)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Send a test email</DialogTitle>
          <DialogDescription>A real email through the {row.label.toLowerCase()} mailbox, to check it can send.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run() }}>
          <Field label="Send to"><Input type="email" required value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          {result && (result.ok ? (
            <p className="flex items-start gap-2 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" /> The server accepted it. Check the inbox of {result.to} (and the spam folder).
            </p>
          ) : (
            <p className="flex items-start gap-2 rounded-lg bg-red-500/10 p-3 text-sm text-red-800 dark:text-red-200">
              <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {result.error}
            </p>
          ))}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Close</Button>
            <Button type="submit" disabled={busy}>{busy ? <Spinner /> : <Send className="h-4 w-4" />} {result ? "Send again" : "Send test"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// -- automatic emails ---------------------------------------------------------------------

type SettingsDraft = Omit<MailSettings, "inquiry_recipients" | "ticket_recipients"> & { inquiry_recipients: string; ticket_recipients: string }

function toDraft(s: MailSettings): SettingsDraft {
  return { ...s, inquiry_recipients: s.inquiry_recipients.join(", "), ticket_recipients: s.ticket_recipients.join(", ") }
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors hover:bg-muted/40">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-cyan-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span><span className="font-medium">{label}</span>{hint && <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>}</span>
    </label>
  )
}

function Recipients({ value, onChange, effective, fallback, disabled }: {
  value: string; onChange: (v: string) => void; effective: string[]; fallback: string; disabled?: boolean
}) {
  return (
    <Field label="Send the team alert to" hint={`One or more addresses, separated by commas. Empty = ${fallback}.`}>
      <Textarea rows={2} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} placeholder="sales@heavenxcrm.com, manager@heavenxcrm.com" />
      {!value.trim() && (
        <p className="text-[11px] text-muted-foreground">Right now: {effective.length ? effective.join(", ") : <b className="text-red-600">nobody</b>}</p>
      )}
    </Field>
  )
}

function Notifications({ state, onChange }: { state: PlatformEmailState; onChange: (s: PlatformEmailState) => void }) {
  const [d, setD] = useState<SettingsDraft>(() => toDraft(state.settings))
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<SettingsDraft>) => setD((prev) => ({ ...prev, ...patch }))
  const route = (p: MailPurpose) => state.mailboxes.find((m) => m.purpose === p)!.route
  const accountReady = state.mailboxes.find((m) => m.purpose === "account")!.ready
  const dirty = useMemo(() => JSON.stringify(d) !== JSON.stringify(toDraft(state.settings)), [d, state.settings])

  const save = async () => {
    setBusy(true)
    try {
      onChange(await saveMailSettings({
        reset_sender: d.reset_sender, footer_text: d.footer_text,
        inquiry_notify_team: d.inquiry_notify_team, inquiry_recipients: d.inquiry_recipients, inquiry_autoreply: d.inquiry_autoreply,
        ticket_notify_team: d.ticket_notify_team, ticket_notify_replies: d.ticket_notify_replies,
        ticket_recipients: d.ticket_recipients, ticket_autoreply: d.ticket_autoreply,
      }))
      toast.success("Saved")
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const sentBy = (p: MailPurpose) => (
    <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px]"><Mail className="h-3 w-3" /> Sent from {route(p).from}</span>
  )

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Forgot password emails" description="When a company's admin, manager, counselor or partner presses “Forgot password”." action={sentBy("account")}>
          <div className="space-y-2">
            {([
              ["platform", "Always from the password reset mailbox", "One trusted sender for every company. Recommended."],
              ["company", "From the company's own mailbox when it has one", "Uses the mailbox the company connected in its admin panel; otherwise the password reset mailbox."],
            ] as const).map(([value, label, hint]) => (
              <label key={value} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors", d.reset_sender === value ? "border-cyan-500/60 bg-cyan-500/5" : "hover:bg-muted/40")}>
                <input type="radio" name="reset_sender" className="mt-0.5 h-4 w-4 accent-cyan-600" checked={d.reset_sender === value} onChange={() => set({ reset_sender: value })} />
                <span><span className="font-medium">{label}</span><span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span></span>
              </label>
            ))}
            {!accountReady && d.reset_sender === "platform" && (
              <p className="flex items-start gap-2 rounded-md bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-100">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" /> The password reset mailbox is not set up yet, so resets use the company's mailbox or the server default until it is.
              </p>
            )}
          </div>
        </Panel>

        <Panel title="Email footer" description="Small print under every platform email (company address, website…).">
          <Textarea rows={3} maxLength={300} value={d.footer_text} onChange={(e) => set({ footer_text: e.target.value })}
            placeholder="HeavenxCRM by Technoheaven · Dhaka, Bangladesh · www.heavenxcrm.com" />
        </Panel>

        <Panel title="Website requests" description="Someone asks for a demo or a plan on the HeavenxCRM website." action={sentBy("sales")}>
          <div className="space-y-3">
            <Toggle checked={d.inquiry_notify_team} onChange={(v) => set({ inquiry_notify_team: v })} label="Email the team about every new request"
              hint="With all the details. Press Reply to answer the visitor directly." />
            <Recipients value={d.inquiry_recipients} onChange={(v) => set({ inquiry_recipients: v })} disabled={!d.inquiry_notify_team}
              effective={state.settings.effective_inquiry_recipients} fallback="everyone who handles website requests" />
            <Toggle checked={d.inquiry_autoreply} onChange={(v) => set({ inquiry_autoreply: v })} label="Send the visitor a thank-you email"
              hint="Confirms we received their request and will contact them soon." />
          </div>
        </Panel>

        <Panel title="Support tickets" description="Company staff open a ticket from Help & support in their CRM." action={sentBy("support")}>
          <div className="space-y-3">
            <Toggle checked={d.ticket_notify_team} onChange={(v) => set({ ticket_notify_team: v })} label="Email the team about every new ticket" />
            <Toggle checked={d.ticket_notify_replies} onChange={(v) => set({ ticket_notify_replies: v })} label="Email the team when a company replies" />
            <Recipients value={d.ticket_recipients} onChange={(v) => set({ ticket_recipients: v })} disabled={!d.ticket_notify_team && !d.ticket_notify_replies}
              effective={state.settings.effective_ticket_recipients} fallback="everyone who answers support tickets" />
            <Toggle checked={d.ticket_autoreply} onChange={(v) => set({ ticket_autoreply: v })} label="Confirm to the requester that we received it"
              hint="With the ticket number and a link to follow it. Replies from your team are always emailed." />
            <p className="text-[11px] text-muted-foreground">The team member a ticket is assigned to is always told about replies.</p>
          </div>
        </Panel>
      </div>

      <div className="sticky bottom-4 flex items-center justify-end gap-3 rounded-xl border bg-card/95 p-3 shadow-sm backdrop-blur">
        <span className="mr-auto text-xs text-muted-foreground">
          {state.settings.updated_by ? `Last changed by ${state.settings.updated_by}, ${formatDateTime(state.settings.updated_at)}` : "Default settings"}
        </span>
        <Button variant="outline" disabled={!dirty || busy} onClick={() => setD(toDraft(state.settings))}>Discard</Button>
        <Button disabled={!dirty || busy} onClick={() => void save()}>{busy && <Spinner />} Save changes</Button>
      </div>
    </div>
  )
}

// -- previews ------------------------------------------------------------------------------

function Previews() {
  const [items, setItems] = useState<Record<string, EmailPreview> | null>(null)
  const [active, setActive] = useState("password_reset")
  useEffect(() => { fetchEmailPreviews().then(setItems).catch((e) => toast.error(e.message)) }, [])
  if (!items) return <div className="flex justify-center p-10"><Spinner className="h-5 w-5" /></div>
  const current = items[active]

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <div className="space-y-1.5">
        {Object.entries(items).map(([key, item]) => {
          const Icon = ICONS[item.purpose]
          return (
            <button key={key} type="button" onClick={() => setActive(key)}
              className={cn("flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                key === active ? "border-cyan-500/60 bg-cyan-500/5" : "bg-card hover:bg-muted/40")}>
              <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-cyan-600 dark:text-cyan-400" />
              <span className="min-w-0"><span className="block text-sm font-medium">{item.label}</span>
                <span className="block text-xs text-muted-foreground">{item.when}</span></span>
            </button>
          )
        })}
        <p className="px-1 pt-2 text-[11px] text-muted-foreground">Examples with made-up data. The footer text you save is shown in them.</p>
      </div>
      {current && (
        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
          <div className="border-b px-4 py-3 text-sm">
            <span className="text-muted-foreground">Subject: </span><b>{current.subject}</b>
          </div>
          <iframe title={current.label} srcDoc={current.html} sandbox="" className="h-[640px] w-full bg-[#eef2f7]" />
        </div>
      )}
    </div>
  )
}

// -- delivery log ----------------------------------------------------------------------------

function DeliveryLog() {
  const [data, setData] = useState<EmailLogPage | null>(null)
  const [filters, setFilters] = useState({ status: "", purpose: "", q: "" })
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<number | null>(null)

  const load = (p = page) => {
    fetchEmailLog({ page: p, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) })
      .then((r) => { setData(r); setPage(p) })
      .catch((e) => toast.error(e.message))
  }
  useEffect(() => { load(1) }, [filters.status, filters.purpose]) // eslint-disable-line react-hooks/exhaustive-deps
  const pages = data ? Math.max(1, Math.ceil(data.count / data.page_size)) : 1

  return (
    <div className="space-y-3">
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); load(1) }}>
        <Input placeholder="Search recipient, subject or company" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        <NativeSelect className="sm:w-52" value={filters.purpose} onChange={(e) => setFilters({ ...filters, purpose: e.target.value })}>
          <option value="">All emails</option><option value="account">Password reset & account</option>
          <option value="support">Support</option><option value="sales">Website requests</option>
        </NativeSelect>
        <NativeSelect className="sm:w-36" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
          <option value="">Any result</option><option value="sent">Sent</option><option value="failed">Failed</option>
        </NativeSelect>
        <Button type="submit" variant="outline"><Search className="h-4 w-4" /></Button>
      </form>
      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {!data ? <div className="p-8"><Spinner /></div> : data.results.length === 0 ? <div className="p-6"><Empty>No emails yet.</Empty></div> : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>When</TableHead><TableHead>Email</TableHead><TableHead>To</TableHead><TableHead>Sent by</TableHead><TableHead>Result</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {data.results.map((r) => (
                <Fragment key={r.id}>
                  <TableRow className={cn(!r.ok && "cursor-pointer")} onClick={() => !r.ok && setOpen(open === r.id ? null : r.id)}>
                    <TableCell className="whitespace-nowrap text-xs" title={formatDateTime(r.created_at)}>{timeAgo(r.created_at)}</TableCell>
                    <TableCell className="max-w-xs">
                      <span className="block text-sm font-medium">{KIND_LABEL[r.kind] ?? r.kind}</span>
                      <span className="block truncate text-xs text-muted-foreground" title={r.subject}>{r.subject}</span>
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-xs" title={r.to}>
                      {r.to}{r.tenant_slug && <span className="block font-mono text-[10px] text-muted-foreground">{r.tenant_slug}</span>}
                    </TableCell>
                    <TableCell className="text-xs" title={r.from_email}>{VIA_LABEL[r.sent_via] ?? r.sent_via}</TableCell>
                    <TableCell>
                      {r.ok
                        ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Sent</span>
                        : <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300"><XCircle className="h-3.5 w-3.5" /> Failed</span>}
                    </TableCell>
                  </TableRow>
                  {open === r.id && (
                    <TableRow>
                      <TableCell colSpan={5} className="bg-red-500/5 text-xs text-red-800 dark:text-red-200">{r.error}</TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        )}
        <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
          <span>{data?.count.toLocaleString() ?? 0} emails · kept 90 days</span>
          <div className="flex items-center gap-2">
            <span>Page {page} of {pages}</span>
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => load(page - 1)}>Newer</Button>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => load(page + 1)}>Older</Button>
          </div>
        </div>
      </div>
    </div>
  )
}
