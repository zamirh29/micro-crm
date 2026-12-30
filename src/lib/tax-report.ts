import {
  assessMtdLiability,
  computeIncomeTax,
  getMtdQuarterlyPeriods,
  MTD_INCOME_TAX_SCHEDULE,
  type IncomeTaxResult,
  type MtdAssessment,
  type MtdStage,
  type QuarterlyPeriod,
  type TaxYearInfo,
} from "@/lib/uk-tax"

export interface QuarterlyPeriodSummary extends QuarterlyPeriod {
  paidPence: number
  expensesPence: number
  taxableIncome: number
}

export interface TaxReportSummary {
  paidPence: number
  invoicedPence: number
  expensesPence: number
  taxableIncome: number
  tax: IncomeTaxResult
  mtd: MtdAssessment | null
  schedule: MtdStage[]
  quarterlyPeriods: QuarterlyPeriodSummary[]
}

interface InvoiceRow {
  total: number
  status: string
  created_at: string
}

interface ExpenseRow {
  amount: number
  incurred_on: string
}

function invoiceMillis(row: InvoiceRow): number {
  return new Date(row.created_at).getTime()
}

function expenseMillis(row: ExpenseRow): number {
  return new Date(`${row.incurred_on.slice(0, 10)}T00:00:00.000Z`).getTime()
}

function totalsBetween(
  invoices: InvoiceRow[],
  expenses: ExpenseRow[],
  startMillis: number,
  endMillisExclusive: number
): { paidPence: number; invoicedPence: number; expensesPence: number } {
  let paidPence = 0
  let invoicedPence = 0

  for (const invoice of invoices) {
    const time = invoiceMillis(invoice)
    if (time < startMillis || time >= endMillisExclusive) continue
    if (invoice.status === "paid") {
      paidPence += invoice.total
      invoicedPence += invoice.total
    } else if (
      invoice.status === "sent" ||
      invoice.status === "overdue"
    ) {
      invoicedPence += invoice.total
    }
  }

  let expensesPence = 0
  for (const expense of expenses) {
    const time = expenseMillis(expense)
    if (time >= startMillis && time < endMillisExclusive) {
      expensesPence += expense.amount
    }
  }

  return { paidPence, invoicedPence, expensesPence }
}

export function summarizeTaxReport(
  invoices: InvoiceRow[],
  expenses: ExpenseRow[],
  taxYear: TaxYearInfo
): TaxReportSummary {
  const start = taxYear.start.getTime()
  const end = taxYear.end.getTime()
  const totals = totalsBetween(invoices, expenses, start, end)
  const taxableIncome = Math.max(totals.paidPence - totals.expensesPence, 0) / 100
  const isIncomeTax = taxYear.kind === "income_tax"

  const quarterlyPeriods: QuarterlyPeriodSummary[] = getMtdQuarterlyPeriods(
    taxYear
  ).map((period) => {
    const quarterEndExclusive =
      new Date(`${period.end}T00:00:00.000Z`).getTime() + 86_400_000
    const cumulative = totalsBetween(invoices, expenses, start, quarterEndExclusive)
    return {
      ...period,
      ...cumulative,
      taxableIncome:
        Math.max(cumulative.paidPence - cumulative.expensesPence, 0) / 100,
    }
  })

  return {
    ...totals,
    taxableIncome,
    tax: computeIncomeTax(taxableIncome, taxYear),
    mtd: isIncomeTax ? assessMtdLiability(totals.paidPence / 100) : null,
    schedule: isIncomeTax ? MTD_INCOME_TAX_SCHEDULE : [],
    quarterlyPeriods,
  }
}
