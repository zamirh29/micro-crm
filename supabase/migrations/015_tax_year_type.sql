-- Reporting period settings for each organisation:
--   apr_mar   = 6 April - 5 April (Self Assessment / MTD UK tax year; default for sole traders & landlords)
--   jan_dec   = 1 January - 31 December (calendar year)
--   financial = custom 12-month financial year starting on financial_year_start_day/month
--               (default 1 April - 31 March for limited companies)
alter table public.organizations
  add column if not exists tax_year_type text not null default 'apr_mar',
  add column if not exists financial_year_start_day integer not null default 1,
  add column if not exists financial_year_start_month integer not null default 4;

-- Existing limited companies default to a 1 April - 31 March financial year.
update public.organizations
set tax_year_type = 'financial',
    financial_year_start_day = 1,
    financial_year_start_month = 4
where business_type in ('ltd', 'llp', 'plc', 'lbg')
  and tax_year_type = 'apr_mar';

do $$
begin
  alter table public.organizations
    drop constraint if exists organizations_tax_year_type_check;
  alter table public.organizations
    add constraint organizations_tax_year_type_check
    check (tax_year_type in ('apr_mar', 'jan_dec', 'financial'));

  if not exists (
    select 1 from pg_constraint
    where conname = 'organizations_financial_year_start_day_check'
      and conrelid = 'public.organizations'::regclass
  ) then
    alter table public.organizations
      add constraint organizations_financial_year_start_day_check
      check (financial_year_start_day between 1 and 31);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'organizations_financial_year_start_month_check'
      and conrelid = 'public.organizations'::regclass
  ) then
    alter table public.organizations
      add constraint organizations_financial_year_start_month_check
      check (financial_year_start_month between 1 and 12);
  end if;
end $$;
