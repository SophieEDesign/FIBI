import * as React from 'react'
import { Section, Heading, Text, Button } from '@react-email/components'
import {
  EmailLayout,
  EMAIL_CTA_STYLE,
  EMAIL_BODY_TEXT,
  EMAIL_HEADING,
} from 'emails/layout'

const APP_URL = 'https://fibi.world/app'

export interface OnboardingNudgeEmailProps {
  hasPlaces: boolean
}

export function OnboardingNudgeEmail({ hasPlaces }: OnboardingNudgeEmailProps) {
  const heading = hasPlaces ? 'Nice start' : 'Have you added your first place yet?'
  const ctaText = hasPlaces ? 'Build your first trip' : 'Add your first place'
  const bodyCopy = hasPlaces
    ? "You've added places to FIBI. Create a trip to group them, or keep saving — your list, your way."
    : "FIBI is ready for you. Save an experience you've had on your list (from Instagram, TikTok, or anywhere) and see it in one calm place."

  return (
    <EmailLayout>
      <Heading style={EMAIL_HEADING}>{heading}</Heading>
      <Text style={{ ...EMAIL_BODY_TEXT, marginBottom: 24 }}>{bodyCopy}</Text>
      <Section>
        <Button href={APP_URL} style={EMAIL_CTA_STYLE}>
          {ctaText}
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
        Reply to this email if you need anything.
      </Text>
    </EmailLayout>
  )
}
