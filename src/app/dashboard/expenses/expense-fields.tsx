"use client"

export interface ExpenseFieldDefaults {
  incurred_on?: string
  category?: string
  amount?: string
  description?: string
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
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="incurred_on"
            className="block text-sm font-medium text-foreground"
          >
            Date
          </label>
          <input
            id="incurred_on"
            name="incurred_on"
            type="date"
            required
            defaultValue={
              defaults?.incurred_on ?? new Date().toISOString().slice(0, 10)
            }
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
    </>
  )
}
