import { redirect } from 'next/navigation'

export default function AdminEmailsLogRedirect() {
  redirect('/app/admin/emails/activity')
}
