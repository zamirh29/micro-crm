import type { SupabaseClient } from "@supabase/supabase-js"
import type { Expense, ExpenseCadence } from "@/types/database"

export const EXPENSE_CATEGORIES = [
  "Parts & materials",
  "Travel",
  "Rent & utilities",
  "Phone & internet",
  "Insurance",
  "Tools & equipment",
  "Professional fees",
  "Marketing",
  "Other",
] as const

export interface RecurrenceOption {
  value: "" | ExpenseCadence
  label: string
  description: string
}

export const RECURRENCE_OPTIONS: readonly RecurrenceOption[] = [
  {
    value: "",
    label: "One-off",
    description: "Record a single expense on the date you choose.",
  },
  {
    value: "weekly",
    label: "Weekly",
    description: "Repeats every week (or every N weeks) from the start date.",
  },
  {
    value: "monthly",
    label: "Monthly",
    description: "Repeats every month — ideal for rent and utilities.",
  },
  {
    value: "yearly",
    label: "Yearly",
    description: "Repeats every year — ideal for insurance and subscriptions.",
  },
]

export interface ExpenseInput {
  incurred_on?: string | null
  category: string
  description?: string | null
  amount: number
  recurrence_cadence?: ExpenseCadence | null
  recurrence_interval?: number | null
  recurrence_start_date?: string | null
  recurrence_end_date?: string | null
}

export interface DateRange {
  from?: string | null
  to?: string | null
}

export interface ExpandedExpense<T> {
  row: T & { incurred_on: string }
  key: string
  isRecurring: boolean
  isGenerated: boolean
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_OCCURRENCES = 1000
const CADENCES: readonly ExpenseCadence[] = ["weekly", "monthly", "yearly"]

export function isMonth(value: string): boolean {
  return MONTH_RE.test(value)
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

/** Inclusive `YYYY-MM-DD` bounds for a `YYYY-MM` month. */
export function monthRange(month: string): { start: string; end: string } {
  const [year, mon] = month.split("-").map(Number)
  const endYear = mon === 12 ? year + 1 : year
  const endMonth = mon === 12 ? 1 : mon + 1
  const pad = (n: number) => String(n).padStart(2, "0")
  return {
    start: `${year}-${pad(mon)}-01`,
    end: `${endYear}-${pad(endMonth)}-01`,
  }
}

/** Inclusive end date for an exclusive `YYYY-MM-DD` upper bound. */
export function inclusiveEnd(exclusiveEnd: string): string {
  const [year, month, day] = exclusiveEnd.split("-").map(Number)
  const date = new Date(Date.UTC(year, month - 1, day - 1))
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

export async function getExpenseCategories(
  supabase: SupabaseClient,
  orgId: string
): Promise<string[]> {
  const { data, error } = await supabase
    .from("expense_categories")
    .select("category")
    .eq("org_id", orgId)
    .order("category")

  if (error) throw new Error(error.message)

  const custom = (data ?? []).map((row) => row.category as string)
  return Array.from(new Set<string>([...EXPENSE_CATEGORIES, ...custom]))
}

/** Persists user-typed categories so they appear for future expenses. */
export async function registerExpenseCategory(
  supabase: SupabaseClient,
  params: { orgId: string; category: string; userId?: string }
): Promise<void> {
  const category = params.category.trim()
  if (!category || category.length > 50) {
    throw new Error("Enter a category (up to 50 characters)")
  }
  if ((EXPENSE_CATEGORIES as readonly string[]).includes(category)) return

  const { error } = await supabase
    .from("expense_categories")
    .upsert(
      {
        org_id: params.orgId,
        category,
        created_by: params.userId ?? null,
      },
      { onConflict: "org_id,category", ignoreDuplicates: true }
    )

  if (error) throw new Error(error.message)
}

export function parseRecurrenceCadence(value: unknown): ExpenseCadence | null {
  if (value === null || value === undefined || value === "" || value === "once" || value === "none") {
    return null
  }
  if (typeof value === "string" && (CADENCES as readonly string[]).includes(value)) {
    return value as ExpenseCadence
  }
  throw new Error("Recurrence must be weekly, monthly, or yearly")
}

export function parseRecurrenceInterval(value: unknown): number {
  if (value === null || value === undefined || value === "") return 1
  const raw = typeof value === "string" ? value.trim() : value
  const interval = typeof raw === "number" ? raw : Number(raw)
  if (!Number.isInteger(interval) || interval < 1 || interval > 100) {
    throw new Error("Repeat interval must be between 1 and 100")
  }
  return interval
}

export function parseRecurrenceDate(value: unknown, label: string): string | null {
  if (value === null || value === undefined || value === "") return null
  if (!isDate(value)) throw new Error(`${label} must be YYYY-MM-DD`)
  return value
}

interface RecurrenceColumns {
  recurrence_cadence: ExpenseCadence | null
  recurrence_interval: number | null
  recurrence_start_date: string | null
  recurrence_end_date: string | null
}

function normalizeRecurrence(
  cadenceRaw: unknown,
  intervalRaw: unknown,
  startDateRaw: unknown,
  endDateRaw: unknown,
  fallbackDate: string
): RecurrenceColumns {
  const cadence = parseRecurrenceCadence(cadenceRaw)
  if (!cadence) {
    return {
      recurrence_cadence: null,
      recurrence_interval: null,
      recurrence_start_date: null,
      recurrence_end_date: null,
    }
  }

  const interval = parseRecurrenceInterval(intervalRaw)
  const startDate = parseRecurrenceDate(startDateRaw, "Start date") ?? fallbackDate
  const endDate = parseRecurrenceDate(endDateRaw, "End date")
  if (endDate && endDate < startDate) {
    throw new Error("End date must be on or after the start date")
  }

  return {
    recurrence_cadence: cadence,
    recurrence_interval: interval,
    recurrence_start_date: startDate,
    recurrence_end_date: endDate,
  }
}

export function addRecurrenceStep(
  start: string,
  cadence: ExpenseCadence,
  step: number,
  interval: number
): string {
  const [year, month, day] = start.split("-").map(Number)
  const pad = (n: number) => String(n).padStart(2, "0")
  const lastDayOfMonth = (y: number, m: number) =>
    new Date(Date.UTC(y, m + 1, 0)).getUTCDate()

  if (cadence === "weekly") {
    const date = new Date(Date.UTC(year, month - 1, day + step * interval * 7))
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
  }

  if (cadence === "yearly") {
    const targetYear = year + step * interval
    return `${targetYear}-${pad(month)}-${pad(Math.min(day, lastDayOfMonth(targetYear, month - 1)))}`
  }

  const totalMonths = month - 1 + step * interval
  const targetYear = year + Math.floor(totalMonths / 12)
  const targetMonth = ((totalMonths % 12) + 12) % 12
  return `${targetYear}-${pad(targetMonth + 1)}-${pad(
    Math.min(day, lastDayOfMonth(targetYear, targetMonth))
  )}`
}

/**
 * Expands recurring templates into individual occurrences for the given
 * inclusive date range. Occurrences are never stored; they are derived at read
 * time so edits to the template apply to the whole series.
 */
export function expandExpenseOccurrences<
  T extends Partial<RecurrenceColumns> & { id: string; incurred_on: string },
>(rows: T[], range: DateRange = {}): ExpandedExpense<T>[] {
  const from = range.from ?? null
  const to = range.to ?? todayIso()
  const results: ExpandedExpense<T>[] = []

  for (const row of rows) {
    if (!row.recurrence_cadence) {
      if ((!from || row.incurred_on >= from) && row.incurred_on <= to) {
        results.push({
          row: { ...row, incurred_on: row.incurred_on },
          key: `${row.id}:${row.incurred_on}`,
          isRecurring: false,
          isGenerated: false,
        })
      }
      continue
    }

    const start = row.recurrence_start_date ?? row.incurred_on
    const end = row.recurrence_end_date
    const interval = Math.max(1, Math.min(100, row.recurrence_interval ?? 1))

    for (let step = 0; step < MAX_OCCURRENCES; step++) {
      const date = addRecurrenceStep(start, row.recurrence_cadence, step, interval)
      if (date > to) break
      if (end && date > end) break
      if (from && date < from) continue
      results.push({
        row: { ...row, incurred_on: date },
        key: `${row.id}:${date}`,
        isRecurring: true,
        isGenerated: step > 0,
      })
    }
  }

  return results.sort((a, b) => b.row.incurred_on.localeCompare(a.row.incurred_on))
}

/**
 * Fetches raw template rows that can produce an occurrence in an inclusive
 * date range. Use with `expandExpenseOccurrences` to get actual expenses.
 */
export async function fetchExpenseRowsInRange(
  supabase: SupabaseClient,
  orgId: string,
  range: DateRange = {}
): Promise<Expense[]> {
  let oneOff = supabase
    .from("expenses")
    .select("*")
    .eq("org_id", orgId)
    .is("recurrence_cadence", null)

  let recurring = supabase
    .from("expenses")
    .select("*")
    .eq("org_id", orgId)
    .not("recurrence_cadence", "is", null)

  if (range.from) oneOff = oneOff.gte("incurred_on", range.from)
  if (range.to) oneOff = oneOff.lte("incurred_on", range.to)
  if (range.to) recurring = recurring.lte("recurrence_start_date", range.to)
  if (range.from) {
    recurring = recurring.or(
      `recurrence_end_date.is.null,recurrence_end_date.gte.${range.from}`
    )
  }

  const [oneOffResult, recurringResult] = await Promise.all([oneOff, recurring])
  if (oneOffResult.error) throw new Error(oneOffResult.error.message)
  if (recurringResult.error) throw new Error(recurringResult.error.message)

  return [...(oneOffResult.data ?? []), ...(recurringResult.data ?? [])] as Expense[]
}

export async function createExpenseRecord(
  supabase: SupabaseClient,
  params: { orgId: string; userId: string; input: ExpenseInput }
): Promise<Expense> {
  const { orgId, userId, input } = params

  const baseDate = input.incurred_on && isDate(input.incurred_on)
    ? input.incurred_on
    : todayIso()
  const recurrence = normalizeRecurrence(
    input.recurrence_cadence,
    input.recurrence_interval,
    input.recurrence_start_date,
    input.recurrence_end_date,
    baseDate
  )
  const incurred_on = recurrence.recurrence_start_date ?? baseDate

  await registerExpenseCategory(supabase, {
    orgId,
    userId,
    category: input.category,
  })

  const { data, error } = await supabase
    .from("expenses")
    .insert({
      org_id: orgId,
      created_by: userId,
      incurred_on,
      category: input.category.trim(),
      description: input.description || null,
      amount: input.amount,
      ...recurrence,
    })
    .select("*")
    .single()

  if (error) throw new Error(error.message)
  return data as Expense
}

export async function updateExpenseRecord(
  supabase: SupabaseClient,
  params: { orgId: string; id: string; input: ExpenseInput; userId?: string }
): Promise<Expense> {
  const { orgId, id, input } = params

  const baseDate = input.incurred_on && isDate(input.incurred_on)
    ? input.incurred_on
    : todayIso()
  const recurrence = normalizeRecurrence(
    input.recurrence_cadence,
    input.recurrence_interval,
    input.recurrence_start_date,
    input.recurrence_end_date,
    baseDate
  )
  const incurred_on = recurrence.recurrence_start_date ?? baseDate

  await registerExpenseCategory(supabase, {
    orgId,
    userId: params.userId,
    category: input.category,
  })

  const { data, error } = await supabase
    .from("expenses")
    .update({
      incurred_on,
      category: input.category.trim(),
      description: input.description || null,
      amount: input.amount,
      ...recurrence,
    })
    .eq("id", id)
    .eq("org_id", orgId)
    .select("*")
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) throw new Error("Expense not found")
  return data as Expense
}

export async function deleteExpenseRecord(
  supabase: SupabaseClient,
  params: { orgId: string; id: string }
): Promise<Expense> {
  const { data, error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", params.id)
    .eq("org_id", params.orgId)
    .select("*")
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) throw new Error("Expense not found")
  return data as Expense
}
