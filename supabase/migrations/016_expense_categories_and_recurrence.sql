-- Custom, org-scoped expense categories and recurring expense templates.
-- Occurrences are expanded at read time from the recurrence columns below; they
-- are never stored as separate rows.

CREATE TABLE public.expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (char_length(category) BETWEEN 1 AND 50),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, category)
);

CREATE INDEX expense_categories_org_id_category_idx
  ON public.expense_categories (org_id, category);

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view expense categories in their organizations"
  ON public.expense_categories FOR SELECT
  USING (org_id IN (SELECT public.get_user_org_ids()));

CREATE POLICY "Members and above can insert expense categories"
  ON public.expense_categories FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin', 'member')
    )
  );

CREATE POLICY "Members and above can delete expense categories"
  ON public.expense_categories FOR DELETE
  USING (
    org_id IN (
      SELECT org_id FROM public.memberships
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin', 'member')
    )
  );

-- Recurrence fields are either all NULL (a one-off expense) or all consistent.
-- incurred_on holds the first occurrence for recurring templates, and
-- recurrence_start_date mirrors it so queries can target the series directly.
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS recurrence_cadence TEXT
    CHECK (recurrence_cadence IN ('weekly', 'monthly', 'yearly')),
  ADD COLUMN IF NOT EXISTS recurrence_interval INTEGER,
  ADD COLUMN IF NOT EXISTS recurrence_start_date DATE,
  ADD COLUMN IF NOT EXISTS recurrence_end_date DATE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'expenses_recurrence_check'
  ) THEN
    ALTER TABLE public.expenses
      ADD CONSTRAINT expenses_recurrence_check CHECK (
        (recurrence_cadence IS NULL
          AND recurrence_interval IS NULL
          AND recurrence_start_date IS NULL
          AND recurrence_end_date IS NULL)
        OR
        (recurrence_cadence IS NOT NULL
          AND recurrence_interval BETWEEN 1 AND 100
          AND recurrence_start_date IS NOT NULL
          AND (recurrence_end_date IS NULL OR recurrence_end_date >= recurrence_start_date))
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS expenses_recurrence_start_date_idx
  ON public.expenses (org_id, recurrence_start_date)
  WHERE recurrence_cadence IS NOT NULL;

-- Existing expenses RLS policies already govern SELECT / INSERT / UPDATE / DELETE
-- on all columns, including the new recurrence columns.
