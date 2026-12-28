import Link from 'next/link'

export default function MadeWithFibi({
  source,
  variant = 'dark',
}: {
  source: 'shared_board' | 'shared_trip'
  variant?: 'dark' | 'light'
}) {
  const href = `/?utm_source=${source}&utm_medium=attribution`
  const className =
    variant === 'dark'
      ? 'pt-2 text-center text-xs text-mist-faint'
      : 'mt-8 text-center text-xs text-gray-400'

  return (
    <p className={className}>
      <Link
        href={href}
        className={
          variant === 'dark'
            ? 'hover:text-mist-muted'
            : 'hover:text-gray-600'
        }
      >
        Made with FIBI
      </Link>
    </p>
  )
}
