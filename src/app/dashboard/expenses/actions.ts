"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import {
  createExpenseRecord,
  deleteExpenseRecord,
  updateExpenseRecord,
  type ExpenseInput,
} from "@/lib/expenses"

async function getSession() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) throw new Error("Unauthorized")

  const { data: membership } = await supabase
    .from("memberships")
    .select("org_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle()

  if (!membership) throw new Error("No organization found")

  return { supabase, user, orgId: membership.org_id }
}

function toPence(value: FormDataEntryValue | null): number {
  const raw = typeof value === "string" ? value.trim() : ""
  const pounds = Number.parseFloat(raw)
  if (!Number.isFinite(pounds) || pounds <= 0) {
    throw new Error("Enter an amount greater than zero")
  }
  return Math.round(pounds * 100)
}

function toExpenseInput(formData: FormData): ExpenseInput {
  const category =
    typeof formData.get("category") === "string"
      ? (formData.get("category") as string).trim()
      : ""
  if (!category || category.length > 50) {
    throw new Error("Enter a category (up to 50 characters)")
  }

  const description =
    typeof formData.get("description") === "string"
      ? (formData.get("description") as string).trim()
      : ""
  if (description.length > 500) {
    throw new Error("Description must be 500 characters or fewer")
  }

  const incurredOn =
    typeof formData.get("incurred_on") === "string"
      ? (formData.get("incurred_on") as string).trim()
      : ""

  return {
    incurred_on: incurredOn || null,
    category,
    description: description || null,
    amount: toPence(formData.get("amount")),
  }
}

export async function createExpense(formData: FormData) {
  const { supabase, user, orgId } = await getSession()

  await createExpenseRecord(supabase, {
    orgId,
    userId: user.id,
    input: toExpenseInput(formData),
  })

  revalidatePath("/dashboard/expenses")
}

export async function updateExpense(id: string, formData: FormData) {
  const { supabase, orgId } = await getSession()

  await updateExpenseRecord(supabase, {
    orgId,
    id,
    input: toExpenseInput(formData),
  })

  revalidatePath("/dashboard/expenses")
  revalidatePath("/dashboard/tax")
}

export async function deleteExpense(id: string) {
  const { supabase, orgId } = await getSession()

  await deleteExpenseRecord(supabase, { orgId, id })

  revalidatePath("/dashboard/expenses")
  revalidatePath("/dashboard/tax")
}
