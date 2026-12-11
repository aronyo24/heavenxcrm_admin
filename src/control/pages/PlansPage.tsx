import { useEffect, useMemo, useState } from "react"
import { ArrowDown, ArrowUp, BadgePercent, Check, Copy, Eye, EyeOff, Globe, Pencil, Plus, Save, Star, Trash2, X } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/crm/PageHeader"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Empty, Field, NativeSelect, Pill, Spinner } from "../components/widgets"
import { deletePlan, fetchComparison, fetchPlans, saveComparison, savePlan } from "../lib/api"
import { useControlAuth } from "../lib/auth"
import { formatMb } from "../lib/format"
import type { ComparisonRow, ComparisonValue, Plan } from "../lib/types"

const BLANK: Partial<Plan> = {
  code: "", name: "", description: "", monthly_price: "0", yearly_price: null, currency: "USD", max_users: null,
  storage_limit_mb: 5120, features: [], is_active: true, sort_order: 0, is_public: true, is_featured: false,
  tagline: "", custom_pricing: false, cta_label: "", discount_percent: 0, discount_label: "", discount_ends: null,
}

const num = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? null : Number(v))
const money = (currency: string, v: number) => `${currency === "USD" ? "$" : `${currency} `}${v.toLocaleString(undefined, { maximumFractionDigits: 2 })}`

const off = (v: number, pct: number) => Math.round(v * (100 - pct)) / 100

function priceLine(p: Plan) {
  if (p.custom_pricing) return { main: "Custom", was: null, sub: "Quote on request — no price shown" }
  const pct = p.discount_active ? p.discount_percent : 0
  const monthly = Number(p.monthly_price)
  const yearly = num(p.yearly_price) ?? monthly * 12
  const saving = monthly > 0 ? Math.round((1 - yearly / (monthly * 12)) * 100) : 0
  return {
    main: money(p.currency, off(monthly, pct)),
    was: pct ? money(p.currency, monthly) : null,
    sub: `${money(p.currency, off(yearly, pct))} / year${saving > 0 ? ` · yearly ${saving}% off` : ""}`,
  }
}

function discountNote(p: Partial<Plan>) {
  if (!p.discount_percent) return null
  const ends = p.discount_ends ? new Date(`${p.discount_ends}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null
  return `${p.discount_percent}% off${p.discount_label ? ` · ${p.discount_label}` : ""}${ends ? ` · until ${ends}` : ""}`
}

export default function PlansPage() {
  const { can } = useControlAuth()
  const canManage = can("plans.manage")
  const [plans, setPlans] = useState<Plan[] | null>(null)
  const [editing, setEditing] = useState<Partial<Plan> | null>(null)
  const load = () => fetchPlans().then((ps) => setPlans([...ps].sort((a, b) => a.sort_order - b.sort_order || Number(a.monthly_price) - Number(b.monthly_price)))).catch((e) => toast.error(e.message))
  useEffect(() => { void load() }, [])

  const websitePlans = useMemo(() => (plans ?? []).filter((p) => p.is_public && p.is_active), [plans])

  const remove = async (plan: Plan) => {
    try { await deletePlan(plan.id); toast.success("Plan deleted"); void load() } catch (e) { toast.error((e as Error).message) }
  }
  const quick = async (plan: Plan, change: Partial<Plan>, message: string) => {
    try { await savePlan({ id: plan.id, ...change }); toast.success(message); void load() } catch (e) { toast.error((e as Error).message) }
  }
  const move = async (index: number, dir: -1 | 1) => {
    if (!plans) return
    const next = [...plans]
    const [item] = next.splice(index, 1)
    next.splice(index + dir, 0, item)
    setPlans(next)
    try {
      await Promise.all(next.map((p, i) => (p.sort_order === i ? null : savePlan({ id: p.id, sort_order: i }))))
      void load()
    } catch (e) { toast.error((e as Error).message); void load() }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Business"
        title="Plans & website pricing"
        description="Packages set each company's user limit and storage. Packages marked “On website” appear on the HeavenxCRM website's pricing section, in this order."
        actions={canManage && <Button onClick={() => setEditing({ ...BLANK, sort_order: plans?.length ?? 0 })}><Plus className="h-4 w-4" /> New plan</Button>}
      />

      <Tabs defaultValue="packages">
        <TabsList>
          <TabsTrigger value="packages">Packages</TabsTrigger>
          <TabsTrigger value="comparison">Website comparison table</TabsTrigger>
        </TabsList>

        <TabsContent value="packages" className="mt-4 space-y-4">
          {plans && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-sm">
              <Globe className="h-4 w-4 text-sky-600" />
              <span><b>{websitePlans.length}</b> of {plans.length} packages are shown on the website.</span>
              <span className="text-muted-foreground">Changes appear on the website within about a minute.</span>
            </div>
          )}
          {!plans ? <Spinner /> : plans.length === 0 ? <Empty>No plans yet. Run <code>manage.py seed_plans</code> or create one.</Empty> : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {plans.map((p, i) => {
                const price = priceLine(p)
                return (
                  <div key={p.id} className={`flex flex-col rounded-xl border bg-card p-5 shadow-sm ${p.is_featured && p.is_public ? "ring-2 ring-sky-500" : ""}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-widest text-sky-600">{p.code}</p>
                        <h3 className="truncate text-lg font-bold">{p.name}</h3>
                      </div>
                      {canManage && (
                        <div className="flex shrink-0">
                          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} onClick={() => move(i, -1)} title="Move left"><ArrowUp className="h-3.5 w-3.5 -rotate-90" /></Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === plans.length - 1} onClick={() => move(i, 1)} title="Move right"><ArrowDown className="h-3.5 w-3.5 -rotate-90" /></Button>
                        </div>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {p.is_public && p.is_active
                        ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"><Eye className="h-3 w-3" /> On website</span>
                        : <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground"><EyeOff className="h-3 w-3" /> Not on website</span>}
                      {p.is_featured && <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-500/10 dark:text-sky-400"><Star className="h-3 w-3" /> Most popular</span>}
                      {!p.custom_pricing && p.discount_percent > 0 && (
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.discount_active ? "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400" : "bg-muted text-muted-foreground line-through"}`}
                          title={p.discount_active ? "Discount shown on the website" : "Discount has ended"}>
                          <BadgePercent className="h-3 w-3" /> {discountNote(p)}
                        </span>
                      )}
                      {!p.is_active && <Pill value="inactive" />}
                    </div>
                    <p className="mt-3 text-2xl font-bold">
                      {price.was && <span className="mr-2 text-base font-medium text-muted-foreground line-through">{price.was}</span>}
                      {price.main}{!p.custom_pricing && <span className="text-sm font-normal text-muted-foreground">/month</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">{price.sub}</p>
                    {(p.tagline || p.description) && <p className="mt-2 text-sm text-muted-foreground">{p.tagline || p.description}</p>}
                    <ul className="mt-4 flex-1 space-y-1.5 text-sm">
                      <li className="flex gap-2 font-medium"><Check className="h-4 w-4 shrink-0 text-emerald-500" /> {p.max_users ? `Up to ${p.max_users} users` : "Unlimited users"}</li>
                      <li className="flex gap-2 font-medium"><Check className="h-4 w-4 shrink-0 text-emerald-500" /> {formatMb(p.storage_limit_mb)} storage</li>
                      {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-500" /> {f}</li>)}
                    </ul>
                    <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                      <span>{p.tenant_count ?? 0} compan{p.tenant_count === 1 ? "y" : "ies"}</span>
                      {canManage && (
                        <div className="flex gap-0.5">
                          <Button size="icon" variant="ghost" className="h-8 w-8" title={p.is_public ? "Hide from website" : "Show on website"}
                            onClick={() => quick(p, { is_public: !p.is_public }, p.is_public ? "Hidden from website" : "Shown on website")}>
                            {p.is_public ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Duplicate"
                            onClick={() => setEditing({ ...p, id: undefined, code: `${p.code}-copy`, name: `${p.name} (copy)`, is_public: false, is_featured: false, sort_order: plans.length })}>
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Edit" onClick={() => setEditing(p)}><Pencil className="h-4 w-4" /></Button>
                          {!p.tenant_count && <Button size="icon" variant="ghost" className="h-8 w-8" title="Delete" onClick={() => remove(p)}><Trash2 className="h-4 w-4" /></Button>}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="comparison" className="mt-4">
          {!plans ? <Spinner /> : <ComparisonEditor plans={websitePlans} canManage={canManage} />}
        </TabsContent>
      </Tabs>

      {editing && <PlanDialog key={editing.id ?? `new-${editing.code}`} plan={editing} plans={plans ?? []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load() }} />}
    </div>
  )
}

// -- edit / create dialog ------------------------------------------------------

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</legend>
      {children}
    </fieldset>
  )
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-sky-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  )
}

function PlanDialog({ plan, plans, onClose, onSaved }: { plan: Partial<Plan>; plans: Plan[]; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<Partial<Plan>>(plan)
  const [featuresText, setFeaturesText] = useState((plan.features ?? []).join("\n"))
  const [storageGb, setStorageGb] = useState(String(+((plan.storage_limit_mb ?? 5120) / 1024).toFixed(2)))
  const [busy, setBusy] = useState(false)

  const set = <K extends keyof Plan>(k: K, v: Plan[K] | null) => setForm((p) => ({ ...p, [k]: v }))
  const monthly = Number(form.monthly_price || 0)

  const save = async () => {
    const gb = Number(storageGb)
    if (!form.code?.trim() || !form.name?.trim()) { toast.error("Code and name are required."); return }
    if (!(gb > 0)) { toast.error("Storage must be more than 0 GB."); return }
    setBusy(true)
    try {
      const body: Partial<Plan> = {
        ...form,
        storage_limit_mb: Math.round(gb * 1024),
        yearly_price: form.yearly_price === "" ? null : form.yearly_price,
        discount_percent: Math.min(100, Math.max(0, Math.round(Number(form.discount_percent) || 0))),
        discount_ends: form.discount_ends || null,
        features: featuresText.split("\n").map((f) => f.trim()).filter(Boolean),
      }
      delete body.tenant_count
      delete body.discount_active
      const saved = await savePlan(body)
      // Only one package carries the "Most popular" badge.
      if (saved.is_featured) {
        await Promise.all(plans.filter((p) => p.is_featured && p.id !== saved.id).map((p) => savePlan({ id: p.id, is_featured: false })))
      }
      toast.success("Plan saved")
      onSaved()
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{form.id ? `Edit ${plan.name}` : "New plan"}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <Section title="Package">
            <Field label="Name"><Input value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} placeholder="Standard" /></Field>
            <Field label="Code" hint={form.id ? "Fixed after creation" : "Lowercase id, e.g. standard"}>
              <Input value={form.code ?? ""} disabled={!!form.id} onChange={(e) => set("code", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} />
            </Field>
            <Field label="Max staff users" hint="Empty = unlimited"><Input type="number" min={1} value={form.max_users ?? ""} onChange={(e) => set("max_users", e.target.value ? Number(e.target.value) : null)} /></Field>
            <Field label="Document storage (GB)" hint={`${Math.round(Number(storageGb || 0) * 1024).toLocaleString()} MB`}><Input type="number" min={0.5} step={0.5} value={storageGb} onChange={(e) => setStorageGb(e.target.value)} /></Field>
            <Field label="Internal note" className="sm:col-span-2" hint="Only seen in the Control Center"><Input value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} /></Field>
            <div className="sm:col-span-2"><Toggle checked={!!form.is_active} onChange={(v) => set("is_active", v)} label="Available" hint="Can be given to new companies. Inactive packages are also hidden from the website." /></div>
          </Section>

          <Section title="Price">
            <div className="sm:col-span-2"><Toggle checked={!!form.custom_pricing} onChange={(v) => set("custom_pricing", v)} label="Custom pricing" hint="The website shows “Custom” and a talk-to-sales button instead of a price." /></div>
            {!form.custom_pricing && (
              <>
                <Field label="Monthly price"><Input type="number" min={0} step="0.01" value={form.monthly_price ?? ""} onChange={(e) => set("monthly_price", e.target.value)} /></Field>
                <Field label="Currency"><Input maxLength={3} value={form.currency ?? ""} onChange={(e) => set("currency", e.target.value.toUpperCase())} /></Field>
                <Field label="Yearly price (full year)" hint={`Empty = 12 × monthly (${(monthly * 12).toLocaleString()})`}>
                  <Input type="number" min={0} step="0.01" value={form.yearly_price ?? ""} onChange={(e) => set("yearly_price", e.target.value)} />
                </Field>
                <div className="flex items-end gap-2 pb-0.5">
                  <Button type="button" size="sm" variant="outline" onClick={() => set("yearly_price", String(monthly * 10))}>2 months free</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => set("yearly_price", null)}>No discount</Button>
                </div>
              </>
            )}
          </Section>

          {!form.custom_pricing && (
            <Section title="Discount">
              <Field label="Discount (%)" hint="0 = no discount. Applies to monthly and yearly prices.">
                <Input type="number" min={0} max={100} step={1} value={form.discount_percent ?? 0}
                  onChange={(e) => set("discount_percent", e.target.value === "" ? 0 : Number(e.target.value))} />
              </Field>
              <div className="flex flex-wrap items-end gap-1.5 pb-0.5">
                {[0, 10, 15, 20, 25, 30, 50].map((v) => (
                  <Button key={v} type="button" size="sm" variant={Number(form.discount_percent) === v ? "default" : "outline"} className="h-8 px-2.5"
                    onClick={() => set("discount_percent", v)}>{v === 0 ? "None" : `${v}%`}</Button>
                ))}
              </div>
              {Number(form.discount_percent) > 0 && (
                <>
                  <Field label="Offer label" hint="Optional, e.g. Launch offer"><Input maxLength={40} value={form.discount_label ?? ""} onChange={(e) => set("discount_label", e.target.value)} /></Field>
                  <Field label="Last day of offer" hint="Optional. Empty = until you remove it.">
                    <div className="flex gap-1.5">
                      <Input type="date" value={form.discount_ends ?? ""} onChange={(e) => set("discount_ends", e.target.value || null)} />
                      {form.discount_ends && <Button type="button" size="icon" variant="ghost" onClick={() => set("discount_ends", null)} title="Clear date"><X className="h-4 w-4" /></Button>}
                    </div>
                  </Field>
                  <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-800 sm:col-span-2 dark:bg-rose-500/10 dark:text-rose-300">
                    Website shows <b>{money(form.currency || "USD", off(monthly, Number(form.discount_percent)))}</b>/month instead of{" "}
                    <span className="line-through">{money(form.currency || "USD", monthly)}</span>
                    {" · "}yearly <b>{money(form.currency || "USD", off(num(form.yearly_price) ?? monthly * 12, Number(form.discount_percent)))}</b>
                  </p>
                </>
              )}
            </Section>
          )}

          <Section title="Website">
            <Toggle checked={!!form.is_public} onChange={(v) => set("is_public", v)} label="Show on website" hint="Appears in the pricing section." />
            <Toggle checked={!!form.is_featured} onChange={(v) => set("is_featured", v)} label="Most popular" hint="Highlighted card. Only one package." />
            <Field label="Tagline" className="sm:col-span-2"><Input maxLength={160} value={form.tagline ?? ""} onChange={(e) => set("tagline", e.target.value)} placeholder="For growing teams running paid lead campaigns." /></Field>
            <Field label="Button text" hint={`Empty = “${form.custom_pricing ? "Talk to sales" : `Choose ${form.name || "…"}`}”`}><Input maxLength={40} value={form.cta_label ?? ""} onChange={(e) => set("cta_label", e.target.value)} /></Field>
            <Field label="Highlights (one per line)" className="sm:col-span-2" hint="Shown as ticks on the package card. Only list features the CRM really has.">
              <Textarea rows={6} value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} />
            </Field>
          </Section>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy && <Spinner />} Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// -- comparison table editor -----------------------------------------------------

type EditRow = { key: string; label: string; values: Record<string, ComparisonValue> }
type EditGroup = { key: string; name: string; rows: EditRow[] }

let seq = 0
const uid = () => `k${++seq}`

function toGroups(rows: ComparisonRow[]): EditGroup[] {
  const groups: EditGroup[] = []
  for (const r of rows) {
    let g = groups.find((x) => x.name === r.group)
    if (!g) { g = { key: uid(), name: r.group, rows: [] }; groups.push(g) }
    g.rows.push({ key: uid(), label: r.label, values: { ...r.values } })
  }
  return groups
}

function swap<T>(list: T[], i: number, j: number): T[] {
  if (j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

function CellEditor({ value, onChange, disabled }: { value: ComparisonValue | undefined; onChange: (v: ComparisonValue) => void; disabled: boolean }) {
  const mode = value === true ? "yes" : typeof value === "string" ? "text" : "no"
  return (
    <div className="space-y-1">
      <NativeSelect value={mode} disabled={disabled} className="h-8 text-xs"
        onChange={(e) => onChange(e.target.value === "yes" ? true : e.target.value === "no" ? false : typeof value === "string" ? value : "")}>
        <option value="yes">✓ Included</option>
        <option value="no">— Not included</option>
        <option value="text">Text…</option>
      </NativeSelect>
      {mode === "text" && <Input className="h-8 text-xs" maxLength={40} disabled={disabled} value={value as string} placeholder="e.g. Priority" onChange={(e) => onChange(e.target.value)} />}
    </div>
  )
}

function ComparisonEditor({ plans, canManage }: { plans: Plan[]; canManage: boolean }) {
  const [groups, setGroups] = useState<EditGroup[] | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => { fetchComparison().then((rows) => setGroups(toGroups(rows))).catch((e) => toast.error(e.message)) }, [])

  const update = (fn: (gs: EditGroup[]) => EditGroup[]) => { setGroups((gs) => (gs ? fn(gs) : gs)); setDirty(true) }
  const updateGroup = (gi: number, fn: (g: EditGroup) => EditGroup) => update((gs) => gs.map((g, i) => (i === gi ? fn(g) : g)))
  const updateRow = (gi: number, ri: number, fn: (r: EditRow) => EditRow) => updateGroup(gi, (g) => ({ ...g, rows: g.rows.map((r, i) => (i === ri ? fn(r) : r)) }))

  const save = async () => {
    if (!groups) return
    const rows: ComparisonRow[] = []
    for (const g of groups) {
      if (!g.name.trim()) { toast.error("Every group needs a name."); return }
      for (const r of g.rows) {
        if (!r.label.trim()) { toast.error(`A feature in “${g.name}” has no name.`); return }
        rows.push({ group: g.name.trim(), label: r.label.trim(), values: r.values })
      }
    }
    setBusy(true)
    try {
      const saved = await saveComparison(rows)
      setGroups(toGroups(saved)); setDirty(false); toast.success("Comparison table saved")
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(false) }
  }

  if (!groups) return <Spinner />
  if (plans.length === 0) return <Empty>No package is shown on the website yet. Turn on “Show on website” for a package first.</Empty>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          The “Compare every plan” table on the website. Users and storage rows are added automatically from each package.
        </p>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => update((gs) => [...gs, { key: uid(), name: "New group", rows: [{ key: uid(), label: "", values: {} }] }])}><Plus className="h-4 w-4" /> Add group</Button>
            <Button onClick={save} disabled={busy || !dirty}>{busy ? <Spinner /> : <Save className="h-4 w-4" />} {dirty ? "Save changes" : "Saved"}</Button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b bg-muted/40 text-left">
              <th className="p-3 font-semibold">Feature</th>
              {plans.map((p) => <th key={p.id} className="w-40 p-3 text-center font-semibold">{p.name}</th>)}
              {canManage && <th className="w-28 p-3" />}
            </tr>
          </thead>
          <tbody>
            {groups.length === 0 && (
              <tr><td colSpan={plans.length + 2} className="p-6 text-center text-muted-foreground">No rows yet. Add a group to start.</td></tr>
            )}
            {groups.map((g, gi) => (
              <GroupBlock key={g.key} g={g} gi={gi} count={groups.length} plans={plans} canManage={canManage}
                onGroup={(fn) => updateGroup(gi, fn)}
                onRow={(ri, fn) => updateRow(gi, ri, fn)}
                onMoveGroup={(dir) => update((gs) => swap(gs, gi, gi + dir))}
                onRemoveGroup={() => update((gs) => gs.filter((_, i) => i !== gi))} />
            ))}
          </tbody>
        </table>
      </div>
      {dirty && <p className="text-xs text-amber-600">You have unsaved changes.</p>}
    </div>
  )
}

function GroupBlock({ g, gi, count, plans, canManage, onGroup, onRow, onMoveGroup, onRemoveGroup }: {
  g: EditGroup; gi: number; count: number; plans: Plan[]; canManage: boolean
  onGroup: (fn: (g: EditGroup) => EditGroup) => void
  onRow: (ri: number, fn: (r: EditRow) => EditRow) => void
  onMoveGroup: (dir: -1 | 1) => void
  onRemoveGroup: () => void
}) {
  const cols = plans.length + (canManage ? 2 : 1)
  return (
    <>
      <tr className="border-b bg-muted/60">
        <td colSpan={cols} className="p-2">
          <div className="flex items-center gap-2">
            {canManage
              ? <Input className="h-8 max-w-xs text-xs font-bold uppercase tracking-wider" value={g.name} onChange={(e) => onGroup((x) => ({ ...x, name: e.target.value }))} />
              : <span className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">{g.name}</span>}
            {canManage && (
              <div className="ml-auto flex items-center gap-0.5">
                <Button size="sm" variant="ghost" onClick={() => onGroup((x) => ({ ...x, rows: [...x.rows, { key: uid(), label: "", values: {} }] }))}><Plus className="h-3.5 w-3.5" /> Feature</Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={gi === 0} onClick={() => onMoveGroup(-1)} title="Move group up"><ArrowUp className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={gi === count - 1} onClick={() => onMoveGroup(1)} title="Move group down"><ArrowDown className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={onRemoveGroup} title="Delete group"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            )}
          </div>
        </td>
      </tr>
      {g.rows.map((r, ri) => (
        <tr key={r.key} className="border-b last:border-0">
          <td className="p-2 pl-3 align-top">
            {canManage
              ? <Input className="h-8" value={r.label} placeholder="Feature name" onChange={(e) => onRow(ri, (x) => ({ ...x, label: e.target.value }))} />
              : <span className="text-sm">{r.label}</span>}
          </td>
          {plans.map((p) => (
            <td key={p.id} className="p-2 align-top">
              {canManage
                ? <CellEditor value={r.values[String(p.id)]} disabled={!canManage} onChange={(v) => onRow(ri, (x) => ({ ...x, values: { ...x.values, [String(p.id)]: v } }))} />
                : <ReadCell v={r.values[String(p.id)]} />}
            </td>
          ))}
          {canManage && (
            <td className="p-2 align-top">
              <div className="flex justify-end gap-0.5">
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={ri === 0} onClick={() => onGroup((x) => ({ ...x, rows: swap(x.rows, ri, ri - 1) }))} title="Move up"><ArrowUp className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={ri === g.rows.length - 1} onClick={() => onGroup((x) => ({ ...x, rows: swap(x.rows, ri, ri + 1) }))} title="Move down"><ArrowDown className="h-3.5 w-3.5" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => onGroup((x) => ({ ...x, rows: x.rows.filter((_, i) => i !== ri) }))} title="Delete row"><X className="h-3.5 w-3.5" /></Button>
              </div>
            </td>
          )}
        </tr>
      ))}
    </>
  )
}

function ReadCell({ v }: { v: ComparisonValue | undefined }) {
  if (v === true) return <Check className="mx-auto h-4 w-4 text-emerald-500" />
  if (typeof v === "string" && v) return <p className="text-center text-xs font-medium">{v}</p>
  return <p className="text-center text-muted-foreground">—</p>
}
