"use client"

import { useState } from "react"
import { CalendarRange, Loader2 } from "lucide-react"
import { unstable_rethrow } from "next/navigation"
import { updateTaxYearSettings } from "./actions"
import {
  BUSINESS_TYPE_LABELS,
  BUSINESS_TYPES,
  type TaxYearSettings,
} from "@/lib/tax-year-settings"
import {
  defaultTaxYearTypeFor,
  financialYearEndDate,
  formatDayMonth,
  formatDisplayDate,
  getTaxYearForDate,
  isCompanyBusinessType,
  monthName,
  type TaxYearType,
} from "@/lib/uk-tax"
import type { BusinessType } from "@/types/database"

const OPTIONS: { value: TaxYearType; title: string; hint: string }[] = [
  {
    value: "apr_mar",
    title: "6 April – 5 April (Self Assessment / MTD)",
    hint: "HMRC tax year for sole traders and landlords, e.g. 6 April 2026 – 5 April 2027.",
  },
  {
    value: "financial",
    title: "Custom financial year",
    hint: "Default for limited companies: 1 April – 31 March. Choose any 12-month start date below.",
  },
  {
    value: "jan_dec",
    title: "1 January – 31 December (calendar year)",
    hint: "Runs from 1 January to 31 December of the same year.",
  },
]

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1)
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

export default function TaxYearForm({
  settings,
}: {
  settings: TaxYearSettings
}) {
  const [businessType, setBusinessType] = useState<BusinessType>(
    settings.businessType
  )
  const [taxYearType, setTaxYearType] = useState<TaxYearType>(
    settings.taxYearType
  )
  const [startDay, setStartDay] = useState(settings.startDay)
  const [startMonth, setStartMonth] = useState(settings.startMonth)
  const [loading, setLoading] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentPeriod = getTaxYearForDate(undefined, taxYearType, {
    startDay,
    startMonth,
    businessType,
  })
  const autoEnd = financialYearEndDate(startDay, startMonth)

  function handleBusinessTypeChange(next: BusinessType) {
    setBusinessType(next)
    const wasCompany = isCompanyBusinessType(businessType)
    const willBeCompany = isCompanyBusinessType(next)
    if (wasCompany !== willBeCompany) {
      setTaxYearType(defaultTaxYearTypeFor(next))
      if (willBeCompany) {
        setStartDay(1)
        setStartMonth(4)
      }
    }
    setSaved(false)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setSaved(false)
    setError(null)

    const formData = new FormData(e.currentTarget)

    try {
      await updateTaxYearSettings(formData)
      setSaved(true)
    } catch (err) {
      unstable_rethrow(err)
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-border bg-card p-6"
    >
      <div className="flex items-center gap-2">
        <CalendarRange className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold">Business &amp; tax year</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Choose your business type and the 12-month period used for your tax
        reports. Limited companies default to 1 April – 31 March; sole traders
        and landlords default to HMRC&apos;s 6 April – 5 April tax year. Previous
        years remain available on the tax report screen.
      </p>

      {saved && (
        <div className="rounded-md bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950 dark:text-green-300">
          Business and tax year saved.
        </div>
      )}
      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="business_type"
          className="block text-sm font-medium text-foreground"
        >
          Business type
        </label>
        <select
          id="business_type"
          name="business_type"
          value={businessType}
          onChange={(e) =>
            handleBusinessTypeChange(e.target.value as BusinessType)
          }
          className="mt-1.5 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"
        >
          {BUSINESS_TYPES.map((type) => (
            <option key={type} value={type}>
              {BUSINESS_TYPE_LABELS[type]}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-muted-foreground">
          {isCompanyBusinessType(businessType)
            ? "Company profits are estimated using UK Corporation Tax rates."
            : "Self-employment and property income uses UK Income Tax bands and MTD quarterly updates."}
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Reporting period</p>
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors ${
              taxYearType === option.value
                ? "border-primary bg-primary/5"
                : "border-border hover:bg-muted/50"
            }`}
          >
            <input
              type="radio"
              name="tax_year_type"
              value={option.value}
              checked={taxYearType === option.value}
              onChange={() => {
                setTaxYearType(option.value)
                setSaved(false)
              }}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <span>
              <span className="block font-medium text-foreground">
                {option.title}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {option.hint}
              </span>
            </span>
          </label>
        ))}
      </div>

      {taxYearType === "financial" && (
        <div className="space-y-3 rounded-md border border-border bg-muted/30 p-4">
          <p className="text-sm font-medium">Financial year start date</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="financial_year_start_day"
                className="block text-xs text-muted-foreground"
              >
                Start day
              </label>
              <select
                id="financial_year_start_day"
                name="financial_year_start_day"
                value={startDay}
                onChange={(e) => {
                  setStartDay(Number(e.target.value))
                  setSaved(false)
                }}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {DAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="financial_year_start_month"
                className="block text-xs text-muted-foreground"
              >
                Start month
              </label>
              <select
                id="financial_year_start_month"
                name="financial_year_start_month"
                value={startMonth}
                onChange={(e) => {
                  setStartMonth(Number(e.target.value))
                  setSaved(false)
                }}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {MONTHS.map((month) => (
                  <option key={month} value={month}>
                    {monthName(month)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="block text-xs text-muted-foreground">
                Auto end date (12 months)
              </span>
              <p className="mt-1 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium">
                {formatDayMonth(autoEnd)} {autoEnd.getUTCFullYear()}
              </p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Current period: {formatDisplayDate(currentPeriod.start.toISOString().slice(0, 10))} –{" "}
            {formatDisplayDate(currentPeriod.end.toISOString().slice(0, 10))}.
          </p>
        </div>
      )}

      {taxYearType !== "financial" && (
        <>
          <input
            type="hidden"
            name="financial_year_start_day"
            value={startDay}
            readOnly
          />
          <input
            type="hidden"
            name="financial_year_start_month"
            value={startMonth}
            readOnly
          />
        </>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? "Saving..." : "Save business & tax year"}
        </button>
      </div>
    </form>
  )
}
