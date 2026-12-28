import type { AdminPersonRow } from '@/lib/admin-metrics'

export default function ConsentIndicator({
  person,
}: {
  person: Pick<AdminPersonRow, 'marketing_opt_in' | 'marketing_opt_in_at' | 'email_suppressed'>
}) {
  const [label, tone] = person.email_suppressed
    ? ['Suppressed', 'bg-[#FBE7E5] text-[#9C3226]']
    : !person.marketing_opt_in
      ? ['Not opted in', 'bg-[#F1EEE6] text-[#5C574C]']
      : person.marketing_opt_in_at
        ? ['Consent recorded', 'bg-[#DFF3E8] text-[#1E6B48]']
        : ['Opted in · not recorded', 'bg-[#FDF3D2] text-[#8C6500]']
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{label}</span>
}
