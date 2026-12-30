import type { BusinessType } from "@/types/database"

export interface TaxBand {
  label: string
  from: number
  to: number | null
  rate: number
}

export type TaxYearType = "apr_mar" | "jan_dec" | "financial"
export type TaxKind = "income_tax" | "corporation_tax"

export interface TaxYearConfig {
  /** Day of month a custom financial year starts on (1–31). */
  startDay: number
  /** Month a custom financial year starts on (1–12). */
  startMonth: number
  businessType: BusinessType
}

export interface TaxYearInfo {
  key: string
  label: string
  /** Human-readable day/month boundaries, e.g. "6 April – 5 April". */
  basisLabel: string
  type: TaxYearType
  kind: TaxKind
  start: Date
  end: Date
  bands: TaxBand[]
  isCurrent: boolean
}

export interface TaxYearOption {
  key: string
  label: string
  basisLabel: string
  start: string
  end: string
  isCurrent: boolean
}

export interface TaxBandRow {
  band: TaxBand
  taxable: number
  tax: number
}

export interface IncomeTaxResult {
  gross: number
  totalTax: number
  effectiveRate: number
  rows: TaxBandRow[]
}

export interface QuarterlyPeriod {
  index: number
  label: string
  /** Inclusive ISO date (YYYY-MM-DD) */
  start: string
  /** Inclusive ISO date (YYYY-MM-DD) */
  end: string
  cumulative: boolean
}

export interface MtdStage {
  assessmentYear: string
  threshold: number
  mtdStart: string
  description: string
}

export interface MtdAssessment {
  liable: boolean
  stage: MtdStage | null
  nextStage: MtdStage | null
}

export const TAX_YEAR_TYPE_LABELS: Record<TaxYearType, string> = {
  apr_mar: "6 April – 5 April (Self Assessment / MTD)",
  jan_dec: "1 January – 31 December (calendar year)",
  financial: "Custom financial year (choose your start date)",
}

export const DEFAULT_TAX_YEAR_CONFIG: TaxYearConfig = {
  startDay: 1,
  startMonth: 4,
  businessType: "sole_trader",
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

export function monthName(month: number): string {
  return MONTH_NAMES[Math.min(12, Math.max(1, Math.round(month))) - 1]
}

export function isTaxYearType(value: unknown): value is TaxYearType {
  return value === "apr_mar" || value === "jan_dec" || value === "financial"
}

export function isCompanyBusinessType(businessType: BusinessType): boolean {
  return businessType !== "sole_trader"
}

export function defaultTaxYearTypeFor(businessType: BusinessType): TaxYearType {
  return isCompanyBusinessType(businessType) ? "financial" : "apr_mar"
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function dateFrom(year: number, month: number, day: number): Date {
  return new Date(
    Date.UTC(year, month - 1, Math.min(day, daysInMonth(year, month)))
  )
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000)
}

function addMonthsClamped(date: Date, months: number): Date {
  const monthIndex = date.getUTCMonth() + months
  const year = date.getUTCFullYear() + Math.floor(monthIndex / 12)
  const month = (monthIndex % 12) + 1
  return dateFrom(year, month, date.getUTCDate())
}

/** The last day of the 12-month period beginning on `start`. */
export function financialYearEnd(start: Date): Date {
  return addDays(addMonthsClamped(start, 12), -1)
}

export function formatDayMonth(date: Date): string {
  return `${date.getUTCDate()} ${monthName(date.getUTCMonth() + 1)}`
}

export function formatDisplayDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime())) return iso
  return `${formatDayMonth(date)} ${date.getUTCFullYear()}`
}

export function describePeriod(start: Date, end: Date): string {
  return `${formatDayMonth(start)} – ${formatDayMonth(end)}`
}

function dateInPeriod(date: Date, start: Date, end: Date): boolean {
  return date.getTime() >= start.getTime() && date.getTime() < end.getTime()
}

interface HistoricalBands {
  personalAllowance: number
  basicLimit: number
  higherLimit: number
}

/** England, Wales and Northern Ireland income tax thresholds for each UK tax year (starting 6 April). */
const UK_BANDS_BY_START_YEAR: Record<number, HistoricalBands> = {
  2016: { personalAllowance: 11000, basicLimit: 43000, higherLimit: 150000 },
  2017: { personalAllowance: 11500, basicLimit: 45000, higherLimit: 150000 },
  2018: { personalAllowance: 11850, basicLimit: 46350, higherLimit: 150000 },
  2019: { personalAllowance: 12500, basicLimit: 50000, higherLimit: 150000 },
  2020: { personalAllowance: 12500, basicLimit: 50000, higherLimit: 150000 },
  2021: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 150000 },
  2022: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 150000 },
  2023: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 125140 },
  2024: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 125140 },
  2025: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 125140 },
  2026: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 125140 },
  2027: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 125140 },
  2028: { personalAllowance: 12570, basicLimit: 50270, higherLimit: 125140 },
}

const EARLIEST_TAX_YEAR = 2016
const LATEST_BANDS_YEAR = 2028

function clampYear(year: number): number {
  return Math.min(LATEST_BANDS_YEAR, Math.max(EARLIEST_TAX_YEAR, year))
}

function incomeTaxBandsFor(startYear: number): TaxBand[] {
  const b = UK_BANDS_BY_START_YEAR[clampYear(startYear)]
  return [
    {
      label: "Personal Allowance (0%)",
      from: 0,
      to: b.personalAllowance,
      rate: 0,
    },
    {
      label: "Basic rate (20%)",
      from: b.personalAllowance,
      to: b.basicLimit,
      rate: 0.2,
    },
    {
      label: "Higher rate (40%)",
      from: b.basicLimit,
      to: b.higherLimit,
      rate: 0.4,
    },
    {
      label: "Additional rate (45%)",
      from: b.higherLimit,
      to: null,
      rate: 0.45,
    },
  ]
}

/**
 * UK Corporation Tax rates. From 2024/25: 19% small profits up to £50,000,
 * 25% main rate above £250,000, with marginal relief between the two
 * (effective marginal rate 26.5% on profits between £50,000 and £250,000).
 */
function corporationTaxBandsFor(startYear: number): TaxBand[] {
  if (startYear >= 2024) {
    return [
      { label: "Small profits rate (19%)", from: 0, to: 50000, rate: 0.19 },
      {
        label: "Main rate with marginal relief (25%)",
        from: 50000,
        to: 250000,
        rate: 0.265,
      },
      { label: "Main rate (25%)", from: 250000, to: null, rate: 0.25 },
    ]
  }
  return [
    {
      label: `Corporation Tax main rate (${startYear >= 2017 ? 19 : 20}%)`,
      from: 0,
      to: null,
      rate: startYear >= 2017 ? 0.19 : 0.2,
    },
  ]
}

/** UK income tax rates change on 6 April, so pick the rate year in force during the period. */
function incomeTaxBandYear(start: Date, end: Date): number {
  let apr6 = dateFrom(start.getUTCFullYear(), 4, 6)
  if (!dateInPeriod(apr6, start, end)) {
    apr6 = dateFrom(start.getUTCFullYear() + 1, 4, 6)
  }
  return clampYear(apr6.getUTCFullYear())
}

function periodBounds(
  type: TaxYearType,
  startYear: number,
  config: TaxYearConfig
): { start: Date; end: Date; basisLabel: string } {
  if (type === "jan_dec") {
    return {
      start: dateFrom(startYear, 1, 1),
      end: dateFrom(startYear + 1, 1, 1),
      basisLabel: "1 January – 31 December",
    }
  }
  if (type === "apr_mar") {
    return {
      start: dateFrom(startYear, 4, 6),
      end: dateFrom(startYear + 1, 4, 6),
      basisLabel: "6 April – 5 April",
    }
  }
  const start = dateFrom(startYear, config.startMonth, config.startDay)
  const referenceStart = dateFrom(2001, config.startMonth, config.startDay)
  return {
    start,
    end: financialYearEnd(start),
    basisLabel: describePeriod(referenceStart, financialYearEnd(referenceStart)),
  }
}

function currentStartYear(
  type: TaxYearType,
  config: TaxYearConfig,
  date: Date
): number {
  const year = date.getUTCFullYear()
  if (type === "jan_dec") return year
  const { start } = periodBounds(type, year, config)
  return date.getTime() < start.getTime() ? year - 1 : year
}

export function buildTaxYear(
  type: TaxYearType,
  startYear: number,
  now: Date = new Date(),
  config: TaxYearConfig = DEFAULT_TAX_YEAR_CONFIG
): TaxYearInfo {
  const { start, end, basisLabel } = periodBounds(type, startYear, config)
  const kind: TaxKind = isCompanyBusinessType(config.businessType)
    ? "corporation_tax"
    : "income_tax"
  const bands =
    kind === "corporation_tax"
      ? corporationTaxBandsFor(startYear)
      : incomeTaxBandsFor(incomeTaxBandYear(start, end))

  let key: string
  let label: string
  if (type === "apr_mar") {
    key = `${startYear}-${String(startYear + 1).slice(2)}`
    label = `${startYear}/${String(startYear + 1).slice(2)}`
  } else if (type === "jan_dec") {
    key = String(startYear)
    label = String(startYear)
  } else {
    key = `fy-${startYear}`
    label = `${formatDayMonth(start)} ${start.getUTCFullYear()} – ${formatDayMonth(end)} ${end.getUTCFullYear()}`
  }

  return {
    key,
    label,
    basisLabel,
    type,
    kind,
    start,
    end,
    bands,
    isCurrent: startYear === currentStartYear(type, config, now),
  }
}

/** Most recent first, from the earliest supported year up to the current tax year. */
export function getTaxYearOptions(
  type: TaxYearType,
  config: TaxYearConfig = DEFAULT_TAX_YEAR_CONFIG,
  now: Date = new Date()
): TaxYearInfo[] {
  const latest = currentStartYear(type, config, now)
  const years: TaxYearInfo[] = []
  for (let year = latest; year >= EARLIEST_TAX_YEAR; year--) {
    years.push(buildTaxYear(type, year, now, config))
  }
  return years
}

export function getTaxYearForDate(
  date: Date = new Date(),
  type: TaxYearType = "apr_mar",
  config: TaxYearConfig = DEFAULT_TAX_YEAR_CONFIG
): TaxYearInfo {
  return buildTaxYear(type, currentStartYear(type, config, date), date, config)
}

export function findTaxYear(
  type: TaxYearType,
  key: string | undefined | null,
  config: TaxYearConfig = DEFAULT_TAX_YEAR_CONFIG,
  now: Date = new Date()
): TaxYearInfo | null {
  if (!key) return null
  return (
    getTaxYearOptions(type, config, now).find((year) => year.key === key) ?? null
  )
}

/** Auto-derive the 12-month end date from a chosen financial year start day/month. */
export function financialYearEndDate(day: number, month: number, now: Date = new Date()): Date {
  const startYear = currentStartYear("financial", { ...DEFAULT_TAX_YEAR_CONFIG, startDay: day, startMonth: month }, now)
  return financialYearEnd(dateFrom(startYear, month, day))
}

export function taxYearOption(year: TaxYearInfo): TaxYearOption {
  return {
    key: year.key,
    label: year.label,
    basisLabel: year.basisLabel,
    start: isoDate(year.start),
    end: isoDate(year.end),
    isCurrent: year.isCurrent,
  }
}

export function computeIncomeTax(
  grossIncome: number,
  year: TaxYearInfo = getTaxYearForDate()
): IncomeTaxResult {
  let totalTax = 0
  const rows: TaxBandRow[] = year.bands.map((band) => {
    const upper = band.to ?? grossIncome
    const taxable = Math.max(0, Math.min(grossIncome, upper) - band.from)
    const tax = Math.round(taxable * band.rate)
    totalTax += tax
    return { band, taxable, tax }
  })

  return {
    gross: grossIncome,
    totalTax,
    effectiveRate: grossIncome > 0 ? totalTax / grossIncome : 0,
    rows,
  }
}

/**
 * Cumulative MTD for Income Tax quarterly update windows for the period.
 * A 6 April start gives 5 July / 5 October / 5 January / 5 April;
 * a 1 April start (31 March year end) gives calendar-aligned quarters ending
 * 30 June / 30 September / 31 December / 31 March.
 */
export function getMtdQuarterlyPeriods(year: TaxYearInfo): QuarterlyPeriod[] {
  if (year.kind !== "income_tax") return []
  const periods: QuarterlyPeriod[] = []
  for (let quarter = 1; quarter <= 4; quarter++) {
    const end = addDays(addMonthsClamped(year.start, quarter * 3), -1)
    periods.push({
      index: quarter,
      label: `Q${quarter}`,
      start: isoDate(year.start),
      end: isoDate(end),
      cumulative: true,
    })
  }
  return periods
}

export const MTD_INCOME_TAX_SCHEDULE: MtdStage[] = [
  {
    assessmentYear: "2024/25",
    threshold: 50000,
    mtdStart: "6 April 2026",
    description:
      "Self-employment and property income over £50,000 in 2024/25 means MTD for Income Tax applies from 6 April 2026.",
  },
  {
    assessmentYear: "2025/26",
    threshold: 30000,
    mtdStart: "6 April 2027",
    description:
      "Income over £30,000 in 2025/26 means MTD for Income Tax applies from 6 April 2027.",
  },
  {
    assessmentYear: "2026/27",
    threshold: 20000,
    mtdStart: "6 April 2028",
    description:
      "Income over £20,000 in 2026/27 means MTD for Income Tax applies from 6 April 2028.",
  },
]

export function assessMtdLiability(grossIncome: number): MtdAssessment {
  // Liability is assessed per tax year against the previous year's return,
  // so we evaluate against each stage threshold in order.
  for (const stage of MTD_INCOME_TAX_SCHEDULE) {
    if (grossIncome > stage.threshold) {
      return { liable: true, stage, nextStage: null }
    }
  }
  return {
    liable: false,
    stage: null,
    nextStage: MTD_INCOME_TAX_SCHEDULE[MTD_INCOME_TAX_SCHEDULE.length - 1],
  }
}

export function formatPounds(amount: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(amount)
}
