'use client'

import AdminSidebar from '@/components/admin/AdminSidebar'
import { useRequireAdmin } from '@/lib/useRequireAdmin'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading } = useRequireAdmin('/app/admin')

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[color:var(--text-tertiary)]">
        Loading…
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[color:var(--text-tertiary)]">
        Taking you to sign in…
      </div>
    )
  }

  if (!isAdmin) {
    return null
  }

  return (
    <div className="flex min-h-screen flex-col bg-[color:var(--bg-page)] md:flex-row">
      <AdminSidebar adminEmail={user?.email ?? null} />
      <main className="min-w-0 flex-1 overflow-x-auto">{children}</main>
    </div>
  )
}
