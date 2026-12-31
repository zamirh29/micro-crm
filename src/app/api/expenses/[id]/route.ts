import { NextResponse } from "next/server"
import { z } from "zod"
import { requireApiUser } from "@/lib/api-auth"
import { jsonError, readJson, errorFromThrown } from "@/lib/api-utils"
import { deleteExpenseRecord, updateExpenseRecord } from "@/lib/expenses"

const DATE_SCHEMA = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")

const patchSchema = z
  .object({
    incurred_on: DATE_SCHEMA.optional(),
    category: z.string().trim().min(1, "Category is required").max(50).optional(),
    description: z.string().trim().max(500).nullish(),
    amount: z
      .number()
      .int("Amount must be in pence")
      .min(1, "Amount is required")
      .max(100_000_000, "Amount is too large")
      .optional(),
    recurrence_cadence: z.enum(["weekly", "monthly", "yearly"]).nullish(),
    recurrence_interval: z.number().int().min(1).max(100).nullish(),
    recurrence_start_date: DATE_SCHEMA.nullish(),
    recurrence_end_date: DATE_SCHEMA.nullish(),
  })
  .refine((data) => Object.keys(data).length > 0, "No fields to update")

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  const { id } = await params

  const parsed = await readJson(request, patchSchema)
  if (!parsed.ok) return parsed.response

  const { data: existing, error: findError } = await auth.supabase
    .from("expenses")
    .select("*")
    .eq("id", id)
    .eq("org_id", auth.orgId)
    .maybeSingle()

  if (findError) return jsonError(findError.message, 400)
  if (!existing) return jsonError("Expense not found", 404)

  const patch = parsed.data
  const input = {
    incurred_on: patch.incurred_on ?? existing.incurred_on,
    category: patch.category ?? existing.category,
    description: "description" in patch ? patch.description : existing.description,
    amount: patch.amount ?? existing.amount,
    recurrence_cadence:
      "recurrence_cadence" in patch
        ? patch.recurrence_cadence
        : existing.recurrence_cadence,
    recurrence_interval:
      "recurrence_interval" in patch
        ? patch.recurrence_interval
        : existing.recurrence_interval,
    recurrence_start_date:
      "recurrence_start_date" in patch
        ? patch.recurrence_start_date
        : existing.recurrence_start_date,
    recurrence_end_date:
      "recurrence_end_date" in patch
        ? patch.recurrence_end_date
        : existing.recurrence_end_date,
  }

  try {
    const expense = await updateExpenseRecord(auth.supabase, {
      orgId: auth.orgId,
      userId: auth.user.id,
      id,
      input,
    })
    return NextResponse.json({ expense })
  } catch (err) {
    return errorFromThrown(err)
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  const { id } = await params

  try {
    const expense = await deleteExpenseRecord(auth.supabase, {
      orgId: auth.orgId,
      id,
    })
    return NextResponse.json({ deleted: true, id: expense.id })
  } catch (err) {
    return errorFromThrown(err)
  }
}
