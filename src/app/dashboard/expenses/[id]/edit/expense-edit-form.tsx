"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { unstable_rethrow } from "next/navigation"
import { updateExpense } from "../../actions"
import ExpenseFields from "../../expense-fields"
import type { Expense } from "@/types/database"

interface ExpenseEditFormProps {
  expense: Expense
  categories: readonly string[]
  backHref: string
}

export default function ExpenseEditForm({
  expense,
  categories,
  backHref,
}: ExpenseEditFormProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(e.currentTarget)

    try {
      await updateExpense(expense.id, formData)
      router.push(backHref)
      router.refresh()
    } catch (err) {
      unstable_rethrow(err)
      setError(err instanceof Error ? err.message : "Something went wrong")
      setLoading(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-border bg-card p-6"
    >
      {error && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <ExpenseFields
        categories={categories}
        defaults={{
          incurred_on: expense.incurred_on,
          category: expense.category,
          amount: (expense.amount / 100).toFixed(2),
          description: expense.description ?? "",
          recurrence_cadence: expense.recurrence_cadence,
          recurrence_interval: expense.recurrence_interval,
          recurrence_start_date: expense.recurrence_start_date,
          recurrence_end_date: expense.recurrence_end_date,
        }}
      />

      <div className="flex items-center justify-end gap-3 pt-2">
        <Link
          href={backHref}
          className="rounded-md border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  )
}
