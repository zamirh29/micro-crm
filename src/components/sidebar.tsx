"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  Users,
  FileText,
  Receipt,
  Bell,
  Settings,
  BookOpen,
  BookOpenCheck,
  LogOut,
  Landmark,
  ShieldCheck,
  Cog,
  BarChart3,
  CalendarCheck,
  Mail,
  History,
  Coins,
  Upload,
  FileSpreadsheet,
  PlugZap,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { signOut } from "@/app/dashboard/actions"

interface SidebarProps {
  open?: boolean
  onClose?: () => void
  isSuperAdmin?: boolean
  companyName?: string
  companyLogo?: string | null
}

export default function Sidebar({
  open = false,
  onClose,
  isSuperAdmin = false,
  companyName = "MicroCRM",
  companyLogo,
}: SidebarProps) {
  const pathname = usePathname()

  const navItems = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Customers", href: "/dashboard/contacts", icon: Users },
    { label: "Quotes", href: "/dashboard/quotes", icon: FileText },
    { label: "Invoices", href: "/dashboard/invoices", icon: Receipt },
    { label: "Reminders", href: "/dashboard/reminders", icon: Bell },
    { label: "Expenses", href: "/dashboard/expenses", icon: Coins },
    { label: "Bank feed", href: "/dashboard/bank-feed", icon: Landmark },
    {
      label: "Import History",
      href: "/dashboard/import",
      icon: Upload,
    },
    { label: "Billing", href: "/dashboard/billing", icon: Settings },
    { label: "Tax Report", href: "/dashboard/tax", icon: Landmark },
    {
      label: "HMRC / MTD",
      href: "/dashboard/integrations/hmrc",
      icon: PlugZap,
    },
    { label: "Sales Report", href: "/dashboard/reports/customers", icon: BarChart3 },
    {
      label: "Accounting Exports",
      href: "/dashboard/reports/accounting-exports",
      icon: FileSpreadsheet,
    },
    {
      label: "Month-End Report",
      href: "/dashboard/reports/month-end",
      icon: CalendarCheck,
    },
    {
      label: "Report Emails",
      href: "/dashboard/reports/subscriptions",
      icon: Mail,
    },
    {
      label: "Activity",
      href: "/dashboard/activity",
      icon: History,
    },
    { label: "Settings", href: "/dashboard/settings", icon: Cog },
  { label: "Guide", href: "/guide", icon: BookOpen },
    { label: "Manual", href: "/guide/manual", icon: BookOpenCheck },
    ...(isSuperAdmin
      ? [
          {
            label: "Admin",
            href: "/dashboard/admin",
            icon: ShieldCheck,
          },
        ]
      : []),
  ]

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
        />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 ease-out lg:z-30 lg:translate-x-0",
          "pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
          open ? "translate-x-0" : "-translate-x-full"
        )}
      >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-border px-4">
        {companyLogo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={companyLogo}
            alt={companyName}
            className="h-8 w-8 rounded-md object-contain"
          />
        ) : null}
        <span className="truncate text-lg font-bold tracking-tight">
          {companyName}
        </span>
      </div>

      <nav
        aria-label="Main navigation"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4"
      >
        {navItems.map((item) => {
          const isActive =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname.startsWith(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-sidebar-border px-3 py-4">
        <form action={signOut}>
          <button
            type="submit"
            onClick={onClose}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </form>
      </div>
      </aside>
    </>
  )
}
