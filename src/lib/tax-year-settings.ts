import type { SupabaseClient } from "@supabase/supabase-js"
import type { BusinessType } from "@/types/database"
import {
  DEFAULT_TAX_YEAR_CONFIG,
  defaultTaxYearTypeFor,
  isTaxYearType,
  type TaxYearType,
} from "@/lib/uk-tax"

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  sole_trader: "Sole trader / landlord",
  ltd: "Limited company (Ltd)",
  llp: "LLP",
  plc: "PLC",
  lbg: "Limited by Guarantee (LBG)",
}

export const BUSINESS_TYPES = Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]

export function isBusinessType(value: unknown): value is BusinessType {
  return BUSINESS_TYPES.includes(value as BusinessType)
}

export interface TaxYearSettings {
  taxYearType: TaxYearType
  businessType: BusinessType
  startDay: number
  startMonth: number
}

export const DEFAULT_TAX_YEAR_SETTINGS: TaxYearSettings = {
  ...DEFAULT_TAX_YEAR_CONFIG,
  taxYearType: "apr_mar",
  businessType: "sole_trader",
}

export function sanitizeStartDay(value: unknown): number {
  const day = Number(value)
  return Number.isInteger(day) && day >= 1 && day <= 31 ? day : 1
}

export function sanitizeStartMonth(value: unknown): number {
  const month = Number(value)
  return Number.isInteger(month) && month >= 1 && month <= 12 ? month : 4
}

export async function getTaxYearSettings(
  supabase: SupabaseClient,
  orgId: string
): Promise<TaxYearSettings> {
  const { data } = await supabase
    .from("organizations")
    .select(
      "tax_year_type, business_type, financial_year_start_day, financial_year_start_month"
    )
    .eq("id", orgId)
    .maybeSingle()

  const businessType = isBusinessType(data?.business_type)
    ? data.business_type
    : "sole_trader"

  return {
    businessType,
    taxYearType: isTaxYearType(data?.tax_year_type)
      ? data.tax_year_type
      : defaultTaxYearTypeFor(businessType),
    startDay: sanitizeStartDay(data?.financial_year_start_day),
    startMonth: sanitizeStartMonth(data?.financial_year_start_month),
  }
}

export async function getTaxYearType(
  supabase: SupabaseClient,
  orgId: string
): Promise<TaxYearType> {
  return (await getTaxYearSettings(supabase, orgId)).taxYearType
}
