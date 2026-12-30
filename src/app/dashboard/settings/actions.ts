"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import {
  isBusinessType,
  sanitizeStartDay,
  sanitizeStartMonth,
} from "@/lib/tax-year-settings"
import { defaultTaxYearTypeFor, isTaxYearType } from "@/lib/uk-tax"

export async function updateCompanyProfile(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const { data: membership } = await supabase
    .from("memberships")
    .select("org_id")
    .eq("user_id", user.id)
    .single()

  if (!membership) redirect("/login")

  const name = (formData.get("name") as string)?.trim() || null
  const logoData = (formData.get("logo_data") as string) || null
  const address = (formData.get("address") as string)?.trim() || null
  const phone = (formData.get("phone") as string)?.trim() || null
  const email = (formData.get("email") as string)?.trim() || null
  const website = (formData.get("website") as string)?.trim() || null
  const currency = ((formData.get("currency") as string) || "").trim()

  const { error } = await supabase
    .from("organizations")
    .update({
      name,
      logo_data: logoData,
      address,
      phone,
      email,
      website,
      currency: currency || "GBP",
    })
    .eq("id", membership.org_id)

  if (error) throw error

  revalidatePath("/dashboard/settings")
  revalidatePath("/dashboard/quotes")
  revalidatePath("/dashboard/invoices")
  revalidatePath("/dashboard/reports/customers")
  revalidatePath("/dashboard/reports/month-end")
  revalidatePath("/dashboard/tax")
  revalidatePath("/dashboard/reports/accounting-exports")
}

export async function updateTaxYearSettings(formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const { data: membership } = await supabase
    .from("memberships")
    .select("org_id")
    .eq("user_id", user.id)
    .single()

  if (!membership) redirect("/login")

  const businessType = formData.get("business_type")
  if (!isBusinessType(businessType)) {
    throw new Error("Choose a valid business type")
  }

  const rawType = formData.get("tax_year_type")
  const taxYearType = isTaxYearType(rawType)
    ? rawType
    : defaultTaxYearTypeFor(businessType)

  const startDay = sanitizeStartDay(formData.get("financial_year_start_day"))
  const startMonth = sanitizeStartMonth(formData.get("financial_year_start_month"))

  const { error } = await supabase
    .from("organizations")
    .update({
      business_type: businessType,
      tax_year_type: taxYearType,
      financial_year_start_day: startDay,
      financial_year_start_month: startMonth,
    })
    .eq("id", membership.org_id)

  if (error) throw error

  revalidatePath("/dashboard/settings")
  revalidatePath("/dashboard/tax")
  revalidatePath("/dashboard/reports/accounting-exports")
}