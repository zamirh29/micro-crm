"use client"

import { useState } from "react"
import { RECURRENCE_OPTIONS } from "@/lib/expenses"
import type { ExpenseCadence } from "@/types/database"

export interface ExpenseFieldDefaults {
  incurred_on?: string
  category?: string
  amount?: string
  description?: string
  recurrence_cadence?: ExpenseCadence | null
  recurrence_interval?: number | null
  recurrence_start_date?: string | null
  recurrence_end_date?: string | null
}

interface ExpenseFieldsProps {
  categories: readonly string[]
  defaults?: ExpenseFieldDefaults
}

const INPUT_CLASS =
  "mt-1 block w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring"

export default function ExpenseFields({
  categories,
  defaults,
}: ExpenseFieldsProps) {
  const [cadence, setCadence] = useState<string>(defaults?.recurrence_cadence ?? "")
  const recurring = cadence !== ""
  const defaultDate =
    defaults?.recurrence_start_date ??
    defaults?.incurred_on ??
    new Date().toISOString().slice(0, 10)

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="incurred_on"
            className="block text-sm font-medium text-foreground"
          >
            {recurring ? "Start date" : "Date"}
          </label>
          <input
            id="incurred_on"
            name="incurred_on"
            type="date"
            required
            defaultValue={defaultDate}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label
            htmlFor="category"
            className="block text-sm font-medium text-foreground"
          >
            Category <span className="text-destructive">*</span>
          </label>
          <input
            id="category"
            name="category"
            type="text"
            required
            maxLength={50}
            list="expense-categories"
            defaultValue={defaults?.category ?? ""}
            placeholder="Pick a category or type your own"
            className={INPUT_CLASS}
          />
          <datalist id="expense-categories">
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor="amount"
            className="block text-sm font-medium text-foreground"
          >
            Amount (£) <span className="text-destructive">*</span>
          </label>
          <input
            id="amount"
            name="amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            defaultValue={defaults?.amount ?? ""}
            placeholder="0.00"
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="description"
          className="block text-sm font-medium text-foreground"
        >
          Description
        </label>
        <input
          id="description"
          name="description"
          type="text"
          maxLength={500}
          defaultValue={defaults?.description ?? ""}
          placeholder="What was this for?"
          className={INPUT_CLASS}
        />
      </div>

      <fieldset className="rounded-md border border-border p-4">
        <legend className="px-1 text-sm font-semibold">
          Repeat this expense?
        </legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {RECURRENCE_OPTIONS.map((option) => {
            const active = cadence === option.value
            return (
              <label
                key={option.value || "once"}
                className={`flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm transition-colors ${
                  active ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                }`}
              >
                <input
                  type="radio"
                  name="recurrence_cadence"
                  value={option.value}
                  checked={active}
                  onChange={() => setCadence(option.value)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block font-medium text-foreground">
                    {option.label}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {option.description}
                  </span>
                </span>
              </label>
            )
          })}
        </div>
      </fieldset>

      {recurring && (
        <div className="grid gap-4 rounded-md border border-border bg-muted/30 p-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="recurrence_interval"
              className="block text-sm font-medium text-foreground"
            >
              Repeat every (in {cadence === "weekly" ? "weeks" : cadence === "monthly" ? "months" : "years"})
            </label>
            <input
              id="recurrence_interval"
              name="recurrence_interval"
              type="number"
              inputMode="numeric"
              min="1"
              max="100"
              step="1"
              required
              defaultValue={defaults?.recurrence_interval ?? 1}
              className={INPUT_CLASS}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              The date above is the first occurrence.
            </p>
          </div>

          <div>
            <label
              htmlFor="recurrence_end_date"
              className="block text-sm font-medium text-foreground"
            >
              End date (optional)
            </label>
            <input
              id="recurrence_end_date"
              name="recurrence_end_date"
              type="date"
              defaultValue={defaults?.recurrence_end_date ?? ""}
              className={INPUT_CLASS}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Inclusive — no more occurrences after this date.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
