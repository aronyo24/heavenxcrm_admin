import { useEffect, useMemo, useRef, useState } from "react"
import { Check, ChevronsUpDown, Search } from "lucide-react"

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { COUNTRIES, findCountry, splitPhone, type Country } from "../lib/countries"

const KEEPS_LEADING_ZERO = new Set(["IT", "SM", "VA"])

/** Searchable list of every country (flag, name, dial code). Stores the country name. */
export function CountrySelect({ value, onChange, disabled }: {
  value: string; onChange: (country: Country) => void; disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const selected = findCountry(value)

  const results = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\+/, "")
    if (!q) return COUNTRIES
    return COUNTRIES.filter((c) =>
      c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q || c.dial.slice(1).startsWith(q))
  }, [query])

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  const pick = (c: Country) => { onChange(c); setOpen(false); setQuery("") }

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQuery("") }}>
      <PopoverTrigger asChild>
        <button
          type="button" disabled={disabled} role="combobox" aria-expanded={open}
          className="flex h-9 w-full items-center gap-2 rounded-md border border-input bg-transparent px-3 text-left text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
        >
          {selected ? (
            <><span className="text-base leading-none">{selected.flag}</span><span className="flex-1 truncate">{selected.name}</span></>
          ) : (
            <span className="flex-1 truncate text-muted-foreground">{value || "Select a country"}</span>
          )}
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0" align="start">
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setActive(0) }} placeholder="Search country or code…"
            className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(i + 1, results.length - 1)) }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
              else if (e.key === "Enter") { e.preventDefault(); if (results[active]) pick(results[active]) }
            }}
          />
        </div>
        <ul ref={listRef} role="listbox" className="max-h-72 overflow-y-auto p-1">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No country found.</li>}
          {results.map((c, i) => (
            <li key={c.code} data-index={i} role="option" aria-selected={selected?.code === c.code}
              onMouseEnter={() => setActive(i)} onClick={() => pick(c)}
              className={cn("flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm", i === active && "bg-muted")}>
              <span className="text-base leading-none">{c.flag}</span>
              <span className="flex-1 truncate">{c.name}</span>
              <span className="font-mono text-xs text-muted-foreground">{c.dial}</span>
              <Check className={cn("h-4 w-4 text-cyan-600", selected?.code === c.code ? "opacity-100" : "opacity-0")} />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

/** Phone number with the selected country's dial code in front (stored as "+880 1712345678"). */
export function PhoneInput({ value, country, onChange, disabled }: {
  value: string; country: string; onChange: (phone: string) => void; disabled?: boolean
}) {
  const c = findCountry(country)
  const { dial, number } = splitPhone(value, c)
  const shownDial = c?.dial ?? dial
  return (
    <div className={cn(
      "flex h-9 w-full items-center overflow-hidden rounded-md border border-input shadow-xs dark:bg-input/30",
      "focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50",
      disabled && "opacity-50",
    )}>
      <span className="flex h-full shrink-0 items-center gap-1.5 border-r bg-muted/50 px-3 text-sm" title={c ? c.name : "Pick a country first"}>
        {c ? <span className="text-base leading-none">{c.flag}</span> : null}
        <span className="font-mono text-muted-foreground">{shownDial || "+"}</span>
      </span>
      <input
        type="tel" inputMode="tel" autoComplete="tel-national" disabled={disabled}
        value={number}
        placeholder={c ? "Mobile number" : "Select a country first"}
        onChange={(e) => {
          let digits = e.target.value.replace(/[^\d\s-]/g, "")
          // Drop the national trunk "0" (01712... -> +880 1712...); Italy-style numbers keep it.
          if (shownDial && !KEEPS_LEADING_ZERO.has(c?.code ?? "")) digits = digits.replace(/^0+(?=\d)/, "")
          onChange(digits.trim() ? `${shownDial} ${digits}`.trim() : "")
        }}
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
      />
    </div>
  )
}
