import * as React from 'react'
import { Section, Heading, Text, Button } from '@react-email/components'
import {
  EmailLayout,
  EMAIL_CTA_STYLE,
  EMAIL_BODY_TEXT,
  EMAIL_HEADING,
} from 'emails/layout'

const LOGIN_URL = 'https://fibi.world/login'

export function WelcomeEmail() {
  return (
    <EmailLayout>
      <Heading style={EMAIL_HEADING}>Welcome to FIBI</Heading>
      <Text style={EMAIL_BODY_TEXT}>
        FIBI helps you discover, save and plan experiences you don&apos;t want to
        forget.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        Here&apos;s how to start: add a place you&apos;ve saved recently, create a
        trip, and keep building from there.
      </Text>
      <Section style={{ marginTop: 8 }}>
        <Button href={LOGIN_URL} style={EMAIL_CTA_STYLE}>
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
        If anything feels confusing, just reply to this email.
      </Text>
    </EmailLayout>
  )
}
