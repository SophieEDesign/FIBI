import * as React from 'react'
import { Heading, Text } from '@react-email/components'
import { EmailLayout, EMAIL_BODY_TEXT, EMAIL_HEADING } from 'emails/layout'

export function FoundingFollowupEmail() {
  return (
    <EmailLayout>
      <Heading style={EMAIL_HEADING}>Quick question</Heading>
      <Text style={EMAIL_BODY_TEXT}>
        I noticed you joined FIBI recently — thank you.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        I&apos;m still shaping the product and would genuinely love to know:{' '}
        <strong style={{ color: '#171717' }}>What made you sign up?</strong>
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        Was there something specific that frustrates you about planning trips?
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        You can just reply to this email — I read every response.
      </Text>
      <Text
        style={{
          margin: '16px 0 0',
          fontSize: 16,
          color: '#171717',
        }}
      >
        – Sophie
      </Text>
    </EmailLayout>
  )
}
