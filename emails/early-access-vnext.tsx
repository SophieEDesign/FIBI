import * as React from 'react'
import { Heading, Text } from '@react-email/components'
import { EmailLayout, EMAIL_BODY_TEXT, EMAIL_HEADING } from 'emails/layout'

const sectionTitle = {
  margin: '24px 0 8px',
  fontSize: 17,
  fontWeight: 600,
  color: '#171717',
} as const

export function EarlyAccessVnextEmail() {
  return (
    <EmailLayout>
      <Heading style={EMAIL_HEADING}>Help me test the next FIBI?</Heading>
      <Text style={EMAIL_BODY_TEXT}>Hi {'{first_name}'},</Text>
      <Text style={EMAIL_BODY_TEXT}>
        Thanks for being one of the first people to save places with FIBI.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        I&apos;ve been working on the next version, and I&apos;d love your help
        testing it before it goes live.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        Here&apos;s the idea. Most of us save hundreds of places and rarely go
        to any of them. So FIBI is changing — from somewhere to keep your
        saves, into somewhere that helps you actually go.
      </Text>

      <Text style={sectionTitle}>What&apos;s new</Text>
      <Text style={{ ...EMAIL_BODY_TEXT, marginBottom: 8 }}>
        <strong style={{ color: '#171717' }}>Find something to do.</strong>{' '}
        Browse days out, weekends away and events — no sign-in needed.
      </Text>
      <Text style={{ ...EMAIL_BODY_TEXT, marginBottom: 8 }}>
        <strong style={{ color: '#171717' }}>Turn inspiration into a plan.</strong>{' '}
        Add your postcode and who&apos;s coming. FIBI works out fuel, parking,
        tickets and food from your front door.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        <strong style={{ color: '#171717' }}>Find my next adventure.</strong>{' '}
        Set a budget and see which of your saves fit.
      </Text>

      <Text style={EMAIL_BODY_TEXT}>
        Every price is an estimate. Anything we don&apos;t know is marked
        &quot;not priced yet&quot;. It&apos;s never counted as free.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        Everything you&apos;ve already saved stays exactly where it is.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>
        Want early access? Just reply <strong style={{ color: '#171717' }}>yes</strong>{' '}
        and I&apos;ll send you the link. I&apos;m especially keen to hear from
        families in Hampshire and Dorset — that&apos;s where we&apos;re starting.
      </Text>
      <Text style={EMAIL_BODY_TEXT}>Less scrolling. More living.</Text>
      <Text
        style={{
          margin: '16px 0 0',
          fontSize: 16,
          color: '#171717',
        }}
      >
        Sophie
        <br />
        Founder, FIBI
      </Text>
    </EmailLayout>
  )
}
