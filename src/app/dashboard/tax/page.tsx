import Link from "next/link"
import {
  Calculator,
  Landmark,
  ShieldAlert,
  Check,
  Crown,
} from "lucide-react"
import { PRO_TRIAL_LABEL, PRO_TRIAL_MONTHS } from "@/lib/plans"
import { createClient } from "@/lib/supabase/server"
import { formatCurrency } from "@/lib/utils"
import {
  BUSINESS_TYPE_LABELS,
  getTaxYearSettings,
} from "@/lib/tax-year-settings"
import { summarizeTaxReport } from "@/lib/tax-report"
import {
  findTaxYear,
  getTaxYearForDate,
  getTaxYearOptions,
  formatDisplayDate,
  formatPounds,
  taxYearOption,
} from "@/lib/uk-tax"
import TaxEstimator from "@/components/tax-estimator"
import {
  expandExpenseOccurrences,
  fetchExpenseRowsInRange,
  inclusiveEnd,
} from "@/lib/expenses"
import TaxYearSelect from "./tax-year-select"

export const dynamic = "force-dynamic"

export default async function TaxReportPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>
}) {
  const { year: yearParam } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return null

  const { data: membership } = await supabase
    .from("memberships")
    .select("org_id")
    .eq("user_id", user.id)
    .single()

  if (!membership) return null

  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("status, plan")
    .eq("user_id", user.id)
    .maybeSingle()

  const isPro =
    subscription?.status === "active" || subscription?.status === "trialing"
      ? (subscription.plan ?? "free") === "pro"
      : false

  if (!isPro) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="rounded-lg border border-border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
            <Crown className="h-6 w-6 text-primary" />
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            Tax Reports are a Pro feature
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Track your UK tax liability, Making Tax Digital quarterly updates
            and Corporation Tax estimates. Upgrade to Pro to unlock tax reports.
          </p>
          <ul className="mx-auto mt-6 max-w-sm space-y-2 text-left text-sm">
            {[
              "Estimated tax on your invoiced income less expenses",
              "HMRC Making Tax Digital liability and quarterly updates",
              "Current and historical UK tax bands and thresholds",
            ].map((feature) => (
              <li key={feature} className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-green-500" />
                {feature}
              </li>
            ))}
          </ul>
          <Link
            href="/dashboard/billing"
            className="mt-8 inline-flex items-center gap-2 rounded-md bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            Start {PRO_TRIAL_LABEL}
          </Link>
          <p className="mt-4 text-xs text-muted-foreground">
            First {PRO_TRIAL_MONTHS} months free on Pro. Cancel anytime.
          </p>
        </div>
      </div>
    )
  }

  const settings = await getTaxYearSettings(supabase, membership.org_id)
  const config = {
    startDay: settings.startDay,
    startMonth: settings.startMonth,
    businessType: settings.businessType,
  }
  const options = getTaxYearOptions(settings.taxYearType, config)
  const taxYear =
    findTaxYear(settings.taxYearType, yearParam, config) ??
    getTaxYearForDate(undefined, settings.taxYearType, config)
  const isCompany = taxYear.kind === "corporation_tax"
  const taxLabel = isCompany ? "Corporation Tax" : "Income tax"

  const { data: invoices } = await supabase
    .from("invoices")
    .select("id, total, status, created_at")
    .eq("org_id", membership.org_id)
    .gte("created_at", taxYear.start.toISOString())
    .lt("created_at", taxYear.end.toISOString())
    .order("created_at", { ascending: false })

  const range = {
    from: taxYear.start.toISOString().slice(0, 10),
    to: inclusiveEnd(taxYear.end.toISOString().slice(0, 10)),
  }
  const rawExpenseRows = await fetchExpenseRowsInRange(
    supabase,
    membership.org_id,
    range
  )
  const expenseRows = expandExpenseOccurrences(rawExpenseRows, range).map(
    (occurrence) => ({
      amount: occurrence.row.amount,
      incurred_on: occurrence.row.incurred_on,
    })
  )

  const summary = summarizeTaxReport(invoices ?? [], expenseRows, taxYear)
  const { tax, mtd, schedule, quarterlyPeriods } = summary

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Tax Report — {taxYear.label}
          </h1>
          <p className="text-sm text-muted-foreground">
            {BUSINESS_TYPE_LABELS[settings.businessType]} · {taxYear.basisLabel}.
            Estimated {isCompany ? "Corporation Tax" : "UK income tax"} and
            Making Tax Digital readiness based on your paid invoices, less the
            expenses you have recorded.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            <Link
              href="/dashboard/settings"
              className="underline underline-offset-2"
            >
              Change business type or tax year in Settings
            </Link>
          </p>
        </div>

        <TaxYearSelect
          years={options.map(taxYearOption)}
          selectedKey={taxYear.key}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Paid income ({taxYear.label})
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50 text-green-600 dark:bg-green-950">
              <Calculator className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold">
            {formatCurrency(summary.paidPence)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {formatCurrency(summary.invoicedPence)} invoiced in total
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Expenses ({taxYear.label})
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950">
              <Calculator className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold">
            {formatCurrency(summary.expensesPence)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            <Link href="/dashboard/expenses" className="underline underline-offset-2">
              Manage expenses
            </Link>
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Taxable profit
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950">
              <Landmark className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold">
            {formatCurrency(summary.taxableIncome * 100)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Paid income less expenses
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              Estimated {taxLabel}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950">
              <ShieldAlert className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold">{formatPounds(tax.totalTax)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            ~{(tax.effectiveRate * 100).toFixed(1)}% of profit
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">
            {isCompany ? "Corporation Tax rates" : "UK Income Tax Bands"} —{" "}
            {taxYear.label}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {isCompany
              ? "UK Corporation Tax: 19% small profits up to £50,000, 25% main rate above £250,000, with marginal relief between."
              : `England, Wales and Northern Ireland. Personal Allowance ${formatPounds(taxYear.bands[0]?.to ?? 12570)}${(taxYear.bands[0]?.to ?? 0) >= 12570 ? ", tapered above £100,000" : ""}${taxYear.isCurrent ? ". Bands frozen to April 2028." : ""}`}
          </p>
          <div className="mt-4 overflow-hidden rounded-md border border-border">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody className="divide-y divide-border">
                  {tax.rows.map((row) => (
                    <tr key={row.band.label}>
                      <td className="px-4 py-2.5">{row.band.label}</td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground">
                        {row.band.to
                          ? `${formatPounds(row.band.from)} – ${formatPounds(row.band.to)}`
                          : `${formatPounds(row.band.from)}+`}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {formatPounds(row.tax)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t border-border bg-muted/50">
                    <td className="px-4 py-2.5 font-semibold">Total</td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground">
                      On {formatPounds(summary.taxableIncome)} profit
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      {formatPounds(tax.totalTax)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Estimate only — paid invoices less the expenses recorded in
            MicroCRM. Your real liability depends on allowances, other income,
            and what HMRC will accept. Always confirm with HMRC or an
            accountant.
          </p>
        </div>

        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">Making Tax Digital</h2>
          {isCompany || !mtd ? (
            <div className="mt-4 rounded-md bg-blue-50 p-4 text-sm dark:bg-blue-950">
              <p className="font-semibold text-blue-800 dark:text-blue-300">
                MTD for Income Tax applies to sole traders and landlords
              </p>
              <p className="mt-1 text-blue-700 dark:text-blue-300">
                Limited companies are taxed under Corporation Tax rather than
                Self Assessment, so MTD for Income Tax quarterly updates do not
                apply to this report.
              </p>
            </div>
          ) : (
            <>
              <p className="mt-1 text-xs text-muted-foreground">
                HMRC requires most sole traders and landlords to keep digital
                records and submit quarterly updates.
              </p>

              {mtd.liable && mtd.stage ? (
                <div className="mt-4 rounded-md bg-green-50 p-4 text-sm dark:bg-green-950">
                  <p className="font-semibold text-green-800 dark:text-green-300">
                    You need to use Making Tax Digital for Income Tax
                  </p>
                  <p className="mt-1 text-green-700 dark:text-green-300">
                    Based on {formatPounds(summary.paidPence / 100)} income, you
                    fall within MTD&apos;s {mtd.stage.mtdStart} requirement.
                  </p>
                </div>
              ) : (
                <div className="mt-4 rounded-md bg-amber-50 p-4 text-sm dark:bg-amber-950">
                  <p className="font-semibold text-amber-800 dark:text-amber-300">
                    Not yet required — but plan ahead
                  </p>
                  <p className="mt-1 text-amber-700 dark:text-amber-300">
                    You&apos;re under the current MTD threshold. If your income
                    rises above {formatPounds(mtd.nextStage?.threshold ?? 0)},
                    MTD will apply from{" "}
                    {mtd.nextStage ? mtd.nextStage.mtdStart : "a future date"}.
                  </p>
                </div>
              )}

              <div className="mt-4 space-y-3">
                {schedule.map((stage) => {
                  const crossed = summary.paidPence / 100 > stage.threshold
                  return (
                    <div
                      key={stage.assessmentYear}
                      className={`flex items-start gap-3 rounded-md border p-3 text-sm ${
                        crossed
                          ? "border-green-300 bg-green-50 dark:border-green-800 dark:bg-green-950"
                          : "border-border"
                      }`}
                    >
                      <Check
                        aria-hidden
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          crossed ? "text-green-600" : "text-muted-foreground"
                        }`}
                      />
                      <div>
                        <p className="font-medium">
                          From {stage.mtdStart} — income over{" "}
                          {formatPounds(stage.threshold)} (assessed on{" "}
                          {stage.assessmentYear} return)
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {stage.description}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {quarterlyPeriods.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">
            MTD quarterly updates (cumulative) — {taxYear.label}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {taxYear.basisLabel} · Each cumulative summary runs from the start
            of the period to the quarter end, so you can check what would be
            reported to HMRC.
          </p>
          <div className="mt-4 overflow-hidden rounded-md border border-border">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5">Quarter</th>
                    <th className="px-4 py-2.5">Cumulative dates</th>
                    <th className="px-4 py-2.5 text-right">Paid income</th>
                    <th className="px-4 py-2.5 text-right">Expenses</th>
                    <th className="px-4 py-2.5 text-right">Taxable profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {quarterlyPeriods.map((period) => (
                    <tr key={period.label}>
                      <td className="px-4 py-2.5 font-medium">{period.label}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {formatDisplayDate(period.start)} –{" "}
                        {formatDisplayDate(period.end)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {formatCurrency(period.paidPence)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {formatCurrency(period.expensesPence)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {formatPounds(period.taxableIncome)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <TaxEstimator initialIncome={summary.taxableIncome} taxYear={taxYear} />
    </div>
  )
}
