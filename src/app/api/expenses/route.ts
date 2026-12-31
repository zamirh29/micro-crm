import { NextResponse } from "next/server"
import { z } from "zod"
import { requireApiUser } from "@/lib/api-auth"
import { jsonError, readJson, errorFromThrown } from "@/lib/api-utils"
import {
  createExpenseRecord,
  expandExpenseOccurrences,
  fetchExpenseRowsInRange,
  inclusiveEnd,
  isMonth,
  monthRange,
  todayIso,
} from "@/lib/expenses"

const DATE_SCHEMA = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")

const createSchema = z.object({
  incurred_on: DATE_SCHEMA.nullish(),
  category: z.string().trim().min(1, "Category is required").max(50),
  description: z.string().trim().max(500).nullish(),
  amount: z
    .number()
    .int("Amount must be in pence")
    .min(1, "Amount is required")
    .max(100_000_000, "Amount is too large"),
  recurrence_cadence: z.enum(["weekly", "monthly", "yearly"]).nullish(),
  recurrence_interval: z.number().int().min(1).max(100).nullish(),
  recurrence_start_date: DATE_SCHEMA.nullish(),
  recurrence_end_date: DATE_SCHEMA.nullish(),
})

export async function GET(request: Request) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  const month = new URL(request.url).searchParams.get("month")

  if (month && !isMonth(month)) {
    return jsonError("month must be YYYY-MM", 400)
  }

  const range = month
    ? (() => {
        const { start, end } = monthRange(month)
        return { from: start, to: inclusiveEnd(end) }
      })()
    : { from: null, to: todayIso() }

  try {
    const rawRows = await fetchExpenseRowsInRange(auth.supabase, auth.orgId, range)
    const occurrences = expandExpenseOccurrences(rawRows, range)
    const rows = occurrences.map((o) => ({
      ...o.row,
      occurrence_key: o.key,
      isRecurring: o.isRecurring,
      isGenerated: o.isGenerated,
    }))
    const total = rows.reduce((sum, row) => sum + row.amount, 0)

    return NextResponse.json({ expenses: rows, total })
  } catch (err) {
    return errorFromThrown(err)
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  const parsed = await readJson(request, createSchema)
  if (!parsed.ok) return parsed.response

  try {
    const expense = await createExpenseRecord(auth.supabase, {
      orgId: auth.orgId,
      userId: auth.user.id,
      input: {
        ...parsed.data,
        description: parsed.data.description ?? null,
      },
    })
    return NextResponse.json({ expense }, { status: 201 })
  } catch (err) {
    return errorFromThrown(err)
  }
}
