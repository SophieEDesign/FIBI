import { redirect } from 'next/navigation'

export default function AdminEmailsAudiencesRedirect() {
  redirect('/app/admin/emails/contacts')
}
