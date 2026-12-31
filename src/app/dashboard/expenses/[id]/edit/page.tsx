import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { getExpenseCategories } from "@/lib/expenses"
import type { Expense } from "@/types/database"
import ExpenseEditForm from "./expense-edit-form"

export default async function EditExpensePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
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

  const { data: expense } = await supabase
    .from("expenses")
    .select("*")
    .eq("id", id)
    .eq("org_id", membership.org_id)
    .single()

  if (!expense) notFound()

  const row = expense as Expense
  const categories = await getExpenseCategories(supabase, membership.org_id)

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href={`/dashboard/expenses?month=${row.incurred_on.slice(0, 7)}`}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to expenses
      </Link>

      <div>
        <h1 className="text-2xl font-bold tracking-tight">Edit Expense</h1>
        <p className="text-sm text-muted-foreground">
          Update the date, category, amount, description or recurrence. For a
          recurring expense, changes apply to every occurrence. Your tax report
          will reflect the change.
        </p>
      </div>

      <ExpenseEditForm
        expense={row}
        categories={categories}
        backHref={`/dashboard/expenses?month=${row.incurred_on.slice(0, 7)}`}
      />
    </div>
  )
}
