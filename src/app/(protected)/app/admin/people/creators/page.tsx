'use client'

import dynamic from 'next/dynamic'

const AdminCreatorsClient = dynamic(() => import('@/components/admin/AdminCreatorsClient'), {
  ssr: false,
})

export default function AdminCreatorsPage() {
  return <AdminCreatorsClient />
}
