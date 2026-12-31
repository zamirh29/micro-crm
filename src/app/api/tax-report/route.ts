import { NextResponse } from "next/server"
import { requireApiUser } from "@/lib/api-auth"
import { jsonError } from "@/lib/api-utils"
import { isProUser } from "@/lib/pro"
import { getTaxYearSettings } from "@/lib/tax-year-settings"
import { summarizeTaxReport } from "@/lib/tax-report"
import {
  findTaxYear,
  getTaxYearForDate,
  getTaxYearOptions,
  taxYearOption,
} from "@/lib/uk-tax"
import {
  expandExpenseOccurrences,
  fetchExpenseRowsInRange,
  inclusiveEnd,
} from "@/lib/expenses"

export async function GET(request: Request) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  if (!(await isProUser(auth.supabase, auth.user.id))) {
    return jsonError("Tax Reports are a Pro feature", 403)
  }

  const settings = await getTaxYearSettings(auth.supabase, auth.orgId)
  const config = {
    startDay: settings.startDay,
    startMonth: settings.startMonth,
    businessType: settings.businessType,
  }
  const yearParam = new URL(request.url).searchParams.get("year")

  let taxYear = getTaxYearForDate(undefined, settings.taxYearType, config)
  if (yearParam) {
    const selected = findTaxYear(settings.taxYearType, yearParam, config)
    if (!selected) return jsonError("Invalid tax year", 400)
    taxYear = selected
  }

  const { data: invoices, error: invoiceError } = await auth.supabase
    .from("invoices")
    .select("total, status, created_at")
    .eq("org_id", auth.orgId)
    .gte("created_at", taxYear.start.toISOString())
    .lt("created_at", taxYear.end.toISOString())

  if (invoiceError) return jsonError(invoiceError.message, 400)

  const range = {
    from: taxYear.start.toISOString().slice(0, 10),
    to: inclusiveEnd(taxYear.end.toISOString().slice(0, 10)),
  }
  const rawExpenseRows = await fetchExpenseRowsInRange(
    auth.supabase,
    auth.orgId,
    range
  )
  const expenseRows = expandExpenseOccurrences(rawExpenseRows, range).map(
    (occurrence) => ({
      amount: occurrence.row.amount,
      incurred_on: occurrence.row.incurred_on,
    })
  )

  const summary = summarizeTaxReport(invoices ?? [], expenseRows, taxYear)

  return NextResponse.json({
    taxYear: {
      key: taxYear.key,
      label: taxYear.label,
      basisLabel: taxYear.basisLabel,
      type: taxYear.type,
      kind: taxYear.kind,
      start: taxYear.start.toISOString(),
      end: taxYear.end.toISOString(),
      isCurrent: taxYear.isCurrent,
      bands: taxYear.bands,
    },
    taxYearType: settings.taxYearType,
    businessType: settings.businessType,
    isCompany: taxYear.kind === "corporation_tax",
    basisLabel: taxYear.basisLabel,
    availableYears: getTaxYearOptions(settings.taxYearType, config).map(
      taxYearOption
    ),
    ...summary,
    tax: {
      gross: summary.tax.gross,
      totalTax: summary.tax.totalTax,
      effectiveRate: summary.tax.effectiveRate,
      rows: summary.tax.rows.map((row) => ({
        label: row.band.label,
        from: row.band.from,
        to: row.band.to,
        rate: row.band.rate,
        taxable: row.taxable,
        tax: row.tax,
      })),
    },
  })
}
