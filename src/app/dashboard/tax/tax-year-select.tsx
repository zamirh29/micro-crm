"use client"

import { useRouter } from "next/navigation"
import type { TaxYearOption } from "@/lib/uk-tax"

interface TaxYearSelectProps {
  years: TaxYearOption[]
  selectedKey: string
}

export default function TaxYearSelect({
  years,
  selectedKey,
}: TaxYearSelectProps) {
  const router = useRouter()

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label
        htmlFor="tax-year"
        className="text-sm font-medium text-muted-foreground"
      >
        Tax year
      </label>
      <select
        id="tax-year"
        value={selectedKey}
        onChange={(e) => {
          const key = e.target.value
          const current = years.find((y) => y.isCurrent)
          router.push(
            current && key === current.key
              ? "/dashboard/tax"
              : `/dashboard/tax?year=${encodeURIComponent(key)}`
          )
        }}
        className="rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
      >
        {years.map((year) => (
          <option key={year.key} value={year.key}>
            {year.label}
            {year.isCurrent ? " (current)" : ""}
          </option>
        ))}
      </select>
    </div>
  )
}
