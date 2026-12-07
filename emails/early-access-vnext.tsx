import * as React from 'react'
import { Heading, Text } from '@react-email/components'
import { EmailLayout } from 'emails/layout'

export function EarlyAccessVnextEmail() {
  return (
    <EmailLayout>
      <Heading
        style={{
          margin: '0 0 16px',
          fontSize: 24,
          fontWeight: 600,
          color: '#171717',
        }}
      >
        Help me test the next FIBI?
      </Heading>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        Hi {'{first_name}'},
      </Text>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        Thanks for being one of the first people to save places with FIBI.
      </Text>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        I&apos;ve been working on the next version, and I&apos;d love your help
        testing it before it goes live.
      </Text>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        Here&apos;s the idea. Most of us save hundreds of places and rarely go
        to any of them. So FIBI is changing — from somewhere to keep your
        saves, into somewhere that helps you actually go.
      </Text>

      <Text
        style={{
          margin: '24px 0 8px',
          fontSize: 16,
          fontWeight: 600,
          color: '#171717',
        }}
      >
        What&apos;s new
      </Text>
      <Text
        style={{
          margin: '0 0 8px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        <strong>Find something to do.</strong> Browse days out, weekends away
        and events — no sign-in needed.
      </Text>
      <Text
        style={{
          margin: '0 0 8px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        <strong>See what it would really cost.</strong> Add your postcode and
        who&apos;s coming. FIBI works out fuel, parking, tickets and food from
        your front door.
      </Text>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        <strong>Find my next adventure.</strong> Set a budget and see which of your
        saves fit.
      </Text>

      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        Every price is an estimate. Anything we don&apos;t know is marked
        &quot;not priced yet&quot;. It&apos;s never counted as free.
      </Text>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        Everything you&apos;ve already saved stays exactly where it is.
      </Text>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        Want early access? Just reply <strong>yes</strong> and I&apos;ll send
        you the link. I&apos;m especially keen to hear from families in
        Hampshire and Dorset — that&apos;s where we&apos;re starting.
      </Text>
      <Text
        style={{
          margin: '0 0 16px',
          fontSize: 16,
          lineHeight: 1.6,
          color: '#374151',
        }}
      >
        Less scrolling. More living.
      </Text>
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
