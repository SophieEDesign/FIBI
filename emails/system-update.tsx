import * as React from 'react'
import { Section, Heading, Text, Button, Link } from '@react-email/components'
import {
  EmailLayout,
  EMAIL_CTA_STYLE,
  EMAIL_BODY_TEXT,
  EMAIL_HEADING,
} from 'emails/layout'

const APP_URL = 'https://fibi.world/app'
const GUIDES_URL = 'https://fibi.world/travel-guides'
const NORTH_WALES_URL = 'https://fibi.world/travel-guides/north-wales-hidden-gems'

const sectionTitle = {
  margin: '24px 0 8px',
  fontSize: 17,
  fontWeight: 600,
  color: '#171717',
} as const

export function SystemUpdateEmail() {
  return (
    <EmailLayout>
      <Heading style={EMAIL_HEADING}>FIBI&apos;s had an upgrade</Heading>
      <Text style={EMAIL_BODY_TEXT}>
        A few quiet improvements to help you save places, find them again, and
        share a trip when you&apos;re ready.
      </Text>

      <Text style={sectionTitle}>Places, clearer</Text>
      <Text style={EMAIL_BODY_TEXT}>
        Save from the toolbar or the map. Filter what you&apos;ve kept. See
        everything in one calm place.
      </Text>

      <Text style={sectionTitle}>Share a Travel Board</Text>
      <Text style={EMAIL_BODY_TEXT}>
        Open a trip and tap Share board. Anyone can open the link — no account
        needed to look.
      </Text>

      <Text style={sectionTitle}>Travel Guides</Text>
      <Text style={EMAIL_BODY_TEXT}>
        Curated lists you can save straight into your own board. Start with{' '}
        <Link href={NORTH_WALES_URL} style={{ color: '#1B80C7' }}>
          8 hidden gems in North Wales
        </Link>
        , or browse more on{' '}
        <Link href={GUIDES_URL} style={{ color: '#1B80C7' }}>
          Travel Guides
        </Link>
        .
      </Text>

      <Section style={{ marginTop: 16 }}>
        <Button href={APP_URL} style={EMAIL_CTA_STYLE}>
          Open FIBI
        </Button>
      </Section>
      <Text
        style={{
          ...EMAIL_BODY_TEXT,
          margin: '24px 0 0',
          fontSize: 14,
          color: '#737373',
        }}
      >
        As always, reply if something feels off — we read every message.
      </Text>
    </EmailLayout>
  )
}
