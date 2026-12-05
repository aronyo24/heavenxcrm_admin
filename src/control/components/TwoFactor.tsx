import { useEffect, useRef, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import {
  AlertTriangle, Check, CheckCircle2, Copy, Download, KeyRound, LifeBuoy, QrCode, RefreshCw, ShieldCheck, ShieldOff,
  Smartphone,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { mfaConfirm, mfaDisable, mfaSetup, regenerateRecoveryCodes } from "../lib/api"
import { formatDate } from "../lib/format"
import type { Developer, MfaSetup } from "../lib/types"
import { Field, Pill, Spinner } from "./widgets"

const APPS = ["Google Authenticator", "Microsoft Authenticator", "Authy", "1Password"]

const copyText = async (text: string, what: string) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`${what} copied`)
  } catch {
    toast.error("Could not copy - select the text and copy it yourself")
  }
}

/** Six separate digit boxes: auto-advance, backspace, paste a whole code. */
export function OtpInput({ value, onChange, onComplete, disabled, autoFocus }: {
  value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; disabled?: boolean; autoFocus?: boolean
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  useEffect(() => { if (autoFocus) refs.current[0]?.focus() }, [autoFocus])

  const set = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, 6)
    onChange(clean)
    refs.current[Math.min(clean.length, 5)]?.focus()
    if (clean.length === 6) onComplete?.(clean)
  }

  return (
    <div className="flex justify-center gap-2" onPaste={(e) => { e.preventDefault(); set(e.clipboardData.getData("text")) }}>
      {Array.from({ length: 6 }, (_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el }}
          aria-label={`Digit ${i + 1}`}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          disabled={disabled}
          value={value[i] ?? ""}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const digit = e.target.value.replace(/\D/g, "").slice(-1)
            if (!digit) return
            set((value.slice(0, i) + digit).slice(0, 6))
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault()
              onChange(value.slice(0, value[i] ? i : Math.max(0, i - 1)))
              refs.current[value[i] ? i : Math.max(0, i - 1)]?.focus()
            } else if (e.key === "ArrowLeft") refs.current[i - 1]?.focus()
            else if (e.key === "ArrowRight") refs.current[i + 1]?.focus()
          }}
          className={cn(
            "h-12 w-10 rounded-lg border bg-background text-center font-mono text-xl font-semibold shadow-sm outline-none transition",
            "focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/30 disabled:opacity-50 sm:w-11",
            i === 2 && "mr-2",
          )}
        />
      ))}
    </div>
  )
}

/** One-time recovery codes, shown once, with copy/download. */
export function RecoveryCodes({ codes, account }: { codes: string[]; account: string }) {
  const text = codes.join("\n")
  const download = () => {
    const body = `HeavenxCRM Control Center - 2FA recovery codes\nAccount: ${account}\nCreated: ${new Date().toLocaleString()}\n\n`
      + `Each code works once. Keep them somewhere safe (a password manager).\n\n${text}\n`
    const url = URL.createObjectURL(new Blob([body], { type: "text/plain" }))
    const a = Object.assign(document.createElement("a"), { href: url, download: "heavenxcrm-control-recovery-codes.txt" })
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-3 font-mono text-sm">
        {codes.map((c) => <span key={c} className="rounded bg-background px-2 py-1 text-center tracking-wider">{c}</span>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => copyText(text, "Recovery codes")}><Copy className="h-4 w-4" /> Copy</Button>
        <Button type="button" variant="outline" size="sm" onClick={download}><Download className="h-4 w-4" /> Download .txt</Button>
      </div>
    </div>
  )
}

function Steps({ step }: { step: number }) {
  const labels = ["Scan QR code", "Enter code", "Save recovery codes"]
  return (
    <ol className="mb-5 flex items-center gap-2 text-xs">
      {labels.map((label, i) => (
        <li key={label} className="flex flex-1 items-center gap-2">
          <span className={cn(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-1",
            i < step ? "bg-emerald-500 text-white ring-emerald-500" : i === step ? "bg-cyan-500 text-white ring-cyan-500" : "text-muted-foreground ring-border",
          )}>{i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}</span>
          <span className={cn("hidden truncate sm:inline", i === step ? "font-semibold" : "text-muted-foreground")}>{label}</span>
          {i < labels.length - 1 && <span className="h-px flex-1 bg-border" />}
        </li>
      ))}
    </ol>
  )
}

/** The whole 2FA card on "My security": setup wizard, status and management. */
export function TwoFactorPanel({ developer, setDeveloper }: { developer: Developer; setDeveloper: (d: Developer) => void }) {
  const [setup, setSetup] = useState<MfaSetup | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [saved, setSaved] = useState(false)
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [showKey, setShowKey] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<"disable" | "regenerate" | null>(null)
  const [password, setPassword] = useState("")
  const [dialogCode, setDialogCode] = useState("")
  const [newCodes, setNewCodes] = useState<string[] | null>(null)

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError(null)
    try { await fn() } catch (e) { setError((e as Error).message) } finally { setBusy(false) }
  }
  const start = () => run(async () => { setSetup(await mfaSetup()); setCode(""); setShowKey(false) })
  const verify = (value = code) => run(async () => {
    const res = await mfaConfirm(value)
    setCodes(res.recovery_codes)
    setDeveloper(res.developer)
  }).catch(() => {})
  const closeDialog = () => { setDialog(null); setPassword(""); setDialogCode(""); setNewCodes(null); setError(null) }

  // Step 3 - recovery codes right after turning it on (shown once).
  if (codes) {
    return (
      <div>
        <Steps step={2} />
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div><p className="font-semibold">Two-factor authentication is on.</p>
            <p className="text-muted-foreground">Save these recovery codes. If you lose your phone, each one signs you in once. They will not be shown again.</p></div>
        </div>
        <RecoveryCodes codes={codes} account={developer.email} />
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-cyan-600" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          I have saved my recovery codes somewhere safe
        </label>
        <Button className="mt-3 w-full" disabled={!saved} onClick={() => { setCodes(null); setSetup(null); setSaved(false); toast.success("2FA is set up") }}>
          Done
        </Button>
      </div>
    )
  }

  // Enabled - status and management.
  if (developer.mfa_enabled) {
    const left = developer.recovery_codes_left
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600"><ShieldCheck className="h-5 w-5" /></div>
          <div className="min-w-0 text-sm">
            <p className="font-semibold">Authenticator app</p>
            <p className="text-xs text-muted-foreground">
              {developer.mfa_enabled_at ? `Turned on ${formatDate(developer.mfa_enabled_at)}` : "Turned on"} · a code is asked at every sign-in
            </p>
          </div>
        </div>
        <div className={cn("flex items-center justify-between gap-3 rounded-lg border p-3 text-sm", left <= 3 && "border-amber-500/40 bg-amber-500/5")}>
          <div className="flex items-center gap-2">
            {left <= 3 ? <AlertTriangle className="h-4 w-4 text-amber-600" /> : <LifeBuoy className="h-4 w-4 text-muted-foreground" />}
            <span><span className="font-semibold">{left}</span> recovery code{left === 1 ? "" : "s"} left{left <= 3 && " - make new ones"}</span>
          </div>
          <Button size="sm" variant="outline" onClick={() => setDialog("regenerate")}><RefreshCw className="h-4 w-4" /> New codes</Button>
        </div>
        {developer.mfa_required ? (
          <p className="text-xs text-muted-foreground">2FA is required for every developer. If you lose your phone and codes, an owner can reset it from Team.</p>
        ) : (
          <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={() => setDialog("disable")}>
            <ShieldOff className="h-4 w-4" /> Turn off 2FA
          </Button>
        )}

        <Dialog open={dialog !== null} onOpenChange={(open) => { if (!open) closeDialog() }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{dialog === "disable" ? "Turn off two-factor authentication?" : newCodes ? "Your new recovery codes" : "Make new recovery codes"}</DialogTitle>
              <DialogDescription>
                {dialog === "disable"
                  ? "Your account will be protected by your password only."
                  : newCodes ? "Your old codes no longer work. Save these now - they will not be shown again." : "Your old codes will stop working."}
              </DialogDescription>
            </DialogHeader>
            {newCodes ? <RecoveryCodes codes={newCodes} account={developer.email} /> : (
              <form id="mfa-dialog" className="space-y-4" onSubmit={(e) => {
                e.preventDefault()
                void run(async () => {
                  if (dialog === "disable") {
                    setDeveloper((await mfaDisable(password)).developer); closeDialog(); toast.success("2FA turned off")
                  } else {
                    const res = await regenerateRecoveryCodes(password, dialogCode)
                    setDeveloper(res.developer); setNewCodes(res.recovery_codes)
                  }
                })
              }}>
                {error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
                <Field label="Your password"><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus /></Field>
                {dialog === "regenerate" && (
                  <Field label="Code from your authenticator app"><OtpInput value={dialogCode} onChange={setDialogCode} /></Field>
                )}
              </form>
            )}
            <DialogFooter>
              {newCodes ? <Button onClick={closeDialog}>Done</Button> : (
                <>
                  <Button variant="outline" onClick={closeDialog}>Cancel</Button>
                  <Button type="submit" form="mfa-dialog" variant={dialog === "disable" ? "destructive" : "default"}
                    disabled={busy || !password || (dialog === "regenerate" && dialogCode.length !== 6)}>
                    {busy && <Spinner />} {dialog === "disable" ? "Turn off" : "Make new codes"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  // Not set up yet - intro.
  if (!setup) {
    return (
      <div className="space-y-4 text-sm">
        <div className="flex gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-600"><Smartphone className="h-5 w-5" /></div>
          <p className="text-muted-foreground">
            Sign in with your password <span className="font-medium text-foreground">and</span> a 6-digit code from your phone.
            Even if someone learns your password, they can't get in. Takes about a minute.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">Works with {APPS.join(", ")} or any authenticator app.</p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button className="w-full" disabled={busy} onClick={start}>{busy ? <Spinner /> : <QrCode className="h-4 w-4" />} Set up with QR code</Button>
      </div>
    )
  }

  // Steps 1 + 2 - scan and verify.
  const grouped = setup.secret.match(/.{1,4}/g)?.join(" ") ?? setup.secret
  return (
    <div>
      <Steps step={code.length === 6 || error ? 1 : 0} />
      <div className="grid gap-5 sm:grid-cols-[auto,1fr] sm:items-start">
        <div className="mx-auto rounded-xl border bg-white p-3 shadow-sm">
          <QRCodeSVG value={setup.otpauth_uri} size={176} level="M" marginSize={0} title="Scan with your authenticator app" />
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">1. Scan this QR code</p>
          <p className="text-muted-foreground">Open your authenticator app, tap <span className="font-medium text-foreground">+</span> or “Add account”, then scan.</p>
          <p className="text-xs text-muted-foreground">It will show as <span className="font-medium text-foreground">{setup.issuer}</span> ({setup.account}).</p>
          {showKey ? (
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Choose “Enter a setup key”, time-based:</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 break-all rounded-md bg-muted px-2 py-1.5 font-mono text-xs tracking-widest">{grouped}</code>
                <Button type="button" size="icon" variant="outline" className="h-8 w-8" title="Copy key" onClick={() => copyText(setup.secret, "Setup key")}>
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <button type="button" className="flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => setShowKey(true)}>
              <KeyRound className="h-3.5 w-3.5" /> Can't scan? Enter a key instead
            </button>
          )}
        </div>
      </div>

      <form className="mt-6 space-y-3 border-t pt-5" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void verify() }}>
        <p className="text-sm font-semibold">2. Enter the 6-digit code from the app</p>
        <OtpInput value={code} onChange={(v) => { setCode(v); setError(null) }} onComplete={(v) => void verify(v)} disabled={busy} autoFocus />
        {error && <p className="text-center text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => { setSetup(null); setError(null) }} disabled={busy}>Cancel</Button>
          <Button type="submit" className="flex-1" disabled={busy || code.length !== 6}>{busy && <Spinner />} Verify and turn on</Button>
        </div>
      </form>
    </div>
  )
}

export function TwoFactorStatusPill({ developer }: { developer: Developer }) {
  return developer.mfa_enabled ? <Pill value="active" label="On" /> : <Pill value={developer.mfa_required ? "critical" : "warning"} label={developer.mfa_required ? "Required" : "Off"} />
}
