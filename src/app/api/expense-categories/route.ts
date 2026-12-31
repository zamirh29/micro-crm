import { NextResponse } from "next/server"
import { z } from "zod"
import { requireApiUser } from "@/lib/api-auth"
import { readJson, errorFromThrown } from "@/lib/api-utils"
import { getExpenseCategories, registerExpenseCategory } from "@/lib/expenses"

export async function GET(request: Request) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  try {
    const categories = await getExpenseCategories(auth.supabase, auth.orgId)
    return NextResponse.json({ categories })
  } catch (err) {
    return errorFromThrown(err)
  }
}

const createSchema = z.object({
  category: z.string().trim().min(1, "Category is required").max(50),
})

export async function POST(request: Request) {
  const auth = await requireApiUser(request)
  if (!auth.ok) return auth.response

  const parsed = await readJson(request, createSchema)
  if (!parsed.ok) return parsed.response

  try {
    await registerExpenseCategory(auth.supabase, {
      orgId: auth.orgId,
      userId: auth.user.id,
      category: parsed.data.category,
    })
    const categories = await getExpenseCategories(auth.supabase, auth.orgId)
    return NextResponse.json({ categories }, { status: 201 })
  } catch (err) {
    return errorFromThrown(err)
  }
}
