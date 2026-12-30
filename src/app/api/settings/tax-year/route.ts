import { NextResponse } from "next/server"
import { z } from "zod"
import { requireApiUser } from "@/lib/api-auth"
import { jsonError, readJson } from "@/lib/api-utils"
import {
  BUSINESS_TYPE_LABELS,
  getTaxYearSettings,
  isBusinessType,
  sanitizeStartDay,
  sanitizeStartMonth,
  type TaxYearSettings,
} from "@/lib/tax-year-settings"
import {
  TAX_YEAR_TYPE_LABELS,
  defaultTaxYearTypeFor,
  getTaxYearForDate,
  isCompanyBusinessType,
  isTaxYearType,
} from "@/lib/uk-tax"

const schema = z.object({
  business_type: z
    .enum(["sole_trader", "ltd", "llp", "plc", "lbg"])
    .optional(),
  tax_year_type: z.enum(["apr_mar", "jan_dec", "financial"]).optional(),
  financial_year_start_day: z.number().int().min(1).max(31).optional(),
  financial_year_start_month: z.number().int().min(1).max(12).optional(),
})

function settingsResponse(settings: TaxYearSettings) {
  const current = getTaxYearForDate(undefined, settings.taxYearType, {
    startDay: settings.startDay,
    startMonth: settings.startMonth,
    businessType: settings.businessType,
  })
  return {
    businessType: settings.businessType,
    businessTypeLabel: BUSINESS_TYPE_LABELS[settings.businessType],
    isCompany: isCompanyBusinessType(settings.businessType),
    taxYearType: settings.taxYearType,
    label: TAX_YEAR_TYPE_LABELS[settings.taxYearType],
    financialYearStartDay: settings.startDay,
    financialYearStartMonth: settings.startMonth,
    basisLabel: current.basisLabel,
    currentPeriodLabel: current.label,
    currentPeriodStart: current.start.toISOString().slice(0, 10),
    currentPeriodEnd: current.end.toISOString().slice(0, 10),
  }
}

export async function GET(request: Request) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  const settings = await getTaxYearSettings(auth.supabase, auth.orgId)
  return NextResponse.json(settingsResponse(settings))
}

export async function PATCH(request: Request) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  const parsed = await readJson(request, schema)
  if (!parsed.ok) return parsed.response

  const current = await getTaxYearSettings(auth.supabase, auth.orgId)
  const businessType =
    parsed.data.business_type && isBusinessType(parsed.data.business_type)
      ? parsed.data.business_type
      : current.businessType

  let taxYearType =
    parsed.data.tax_year_type && isTaxYearType(parsed.data.tax_year_type)
      ? parsed.data.tax_year_type
      : current.taxYearType

  let startDay = sanitizeStartDay(
    parsed.data.financial_year_start_day ?? current.startDay
  )
  let startMonth = sanitizeStartMonth(
    parsed.data.financial_year_start_month ?? current.startMonth
  )

  // Switching between company and sole trader/landlord applies sensible defaults
  // unless the caller explicitly chose a tax year type in the same request.
  if (parsed.data.business_type && !parsed.data.tax_year_type) {
    const wasCompany = isCompanyBusinessType(current.businessType)
    const willBeCompany = isCompanyBusinessType(businessType)
    if (wasCompany !== willBeCompany) {
      taxYearType = defaultTaxYearTypeFor(businessType)
      if (willBeCompany) {
        startDay = 1
        startMonth = 4
      }
    }
  }

  const { data, error } = await auth.supabase
    .from("organizations")
    .update({
      business_type: businessType,
      tax_year_type: taxYearType,
      financial_year_start_day: startDay,
      financial_year_start_month: startMonth,
    })
    .eq("id", auth.orgId)
    .select(
      "business_type, tax_year_type, financial_year_start_day, financial_year_start_month"
    )
    .maybeSingle()

  if (error) return jsonError(error.message, 400)
  if (!data) return jsonError("Organization not found", 404)

  return NextResponse.json(
    settingsResponse({
      businessType: isBusinessType(data.business_type)
        ? data.business_type
        : businessType,
      taxYearType: isTaxYearType(data.tax_year_type)
        ? data.tax_year_type
        : taxYearType,
      startDay: sanitizeStartDay(data.financial_year_start_day),
      startMonth: sanitizeStartMonth(data.financial_year_start_month),
    })
  )
}
