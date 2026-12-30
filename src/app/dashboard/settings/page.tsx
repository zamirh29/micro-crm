import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getCompanyProfile } from "@/lib/company"
import { getTaxYearSettings } from "@/lib/tax-year-settings"
import CompanyProfileForm from "./company-profile-form"
import TaxYearForm from "./tax-year-form"

export const dynamic = "force-dynamic"

export default async function SettingsPage() {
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

  const company = await getCompanyProfile(supabase, membership.org_id)
  const settings = await getTaxYearSettings(supabase, membership.org_id)

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Your company branding — logo, address, contact details and currency —
          plus the tax year used for your reports.
        </p>
      </div>

      <TaxYearForm settings={settings} />
      <CompanyProfileForm company={company} />
    </div>
  )
}
