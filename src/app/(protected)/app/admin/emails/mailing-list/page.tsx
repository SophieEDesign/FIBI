import { redirect } from 'next/navigation'

export default function AdminMailingListRedirect() {
  redirect('/app/admin/emails/audiences')
}