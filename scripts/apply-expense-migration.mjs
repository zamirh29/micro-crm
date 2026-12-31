// Applies supabase/migrations/016_expense_categories_and_recurrence.sql to the
// project configured in .env.local (never prints secrets).
//
// Usage:
//   node scripts/apply-expense-migration.mjs
//
// Credentials (first available wins):
//   SUPABASE_ACCESS_TOKEN  -> Supabase Management API /database/query
//   DATABASE_URL           -> direct Postgres connection (requires `pg`)
//   exec_sql RPC           -> PostgREST, if the project exposes public.exec_sql
//
// After applying, the script verifies the new table and columns using the
// service-role key from .env.local.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const ENV_PATH = path.join(ROOT, ".env.local")
const MIGRATION_PATH = path.join(
  ROOT,
  "supabase",
  "migrations",
  "016_expense_categories_and_recurrence.sql"
)

function readEnv() {
  const out = {}
  for (const raw of fs.readFileSync(ENV_PATH, "utf8").split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue
    const idx = line.indexOf("=")
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    out[key] = val
  }
  return out
}

async function applyViaManagementApi(url, accessToken, sql) {
  const ref = new URL(url).hostname.split(".")[0]
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${ref}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: sql }),
    }
  )
  if (!res.ok) throw new Error(`Management API ${res.status}: ${await res.text()}`)
  return "management-api"
}

async function applyViaDatabaseUrl(databaseUrl, sql) {
  let pg
  try {
    pg = (await import("pg")).default
  } catch {
    throw new Error("DATABASE_URL is set but the `pg` package is not installed")
  }
  const client = new pg.Client({ connectionString: databaseUrl })
  await client.connect()
  try {
    await client.query(sql)
  } finally {
    await client.end()
  }
  return "postgres"
}

async function applyViaExecSql(url, serviceKey, sql) {
  const res = await fetch(`${url}/rest/v1/rpc/exec_sql`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: sql }),
  })
  if (!res.ok) throw new Error(`exec_sql RPC ${res.status}: ${await res.text()}`)
  return "exec_sql"
}

async function verify(url, serviceKey) {
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
  }
  const checks = [
    "/rest/v1/expense_categories?select=category&limit=1",
    "/rest/v1/expenses?select=recurrence_cadence,recurrence_interval,recurrence_start_date,recurrence_end_date&limit=1",
  ]
  for (const check of checks) {
    const res = await fetch(`${url}${check}`, { headers })
    if (!res.ok) {
      throw new Error(`Verification failed for ${check}: ${res.status} ${await res.text()}`)
    }
  }
}

async function main() {
  const env = readEnv()
  const url = env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) throw new Error("Missing Supabase URL / service role key")

  const sql = fs.readFileSync(MIGRATION_PATH, "utf8")
  const accessToken = env.SUPABASE_ACCESS_TOKEN || process.env.SUPABASE_ACCESS_TOKEN
  const databaseUrl = env.DATABASE_URL || process.env.DATABASE_URL

  let method
  if (accessToken) {
    method = await applyViaManagementApi(url, accessToken, sql)
  } else if (databaseUrl) {
    method = await applyViaDatabaseUrl(databaseUrl, sql)
  } else {
    method = await applyViaExecSql(url, serviceKey, sql)
  }

  await verify(url, serviceKey)
  console.log(`Migration applied via ${method}; verified table and columns.`)
}

main().catch((err) => {
  console.error("apply-expense-migration error:", err?.message ?? err)
  process.exit(1)
})
