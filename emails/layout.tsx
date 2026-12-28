import * as React from 'react'
import {
  Html,
  Head,
  Body,
  Container,
  Section,
  Img,
  Text,
  Hr,
} from '@react-email/components'

const LOGO_URL = 'https://www.fibi.world/fibi-mark.png'
const SITE_URL = 'https://fibi.world'
const FONT =
  "Geist, -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif"

export const EMAIL_CTA_STYLE = {
  backgroundColor: '#2E9EE8',
  color: '#ffffff',
  padding: '14px 26px',
  borderRadius: 12,
  fontWeight: 600,
  fontSize: 16,
} as const

export const EMAIL_BODY_TEXT = {
  margin: '0 0 16px',
  fontSize: 16,
  lineHeight: 1.6,
  color: '#525252',
  fontFamily: FONT,
} as const

export const EMAIL_HEADING = {
  margin: '0 0 16px',
  fontSize: 26,
  fontWeight: 600,
  color: '#171717',
  lineHeight: 1.25,
  fontFamily: FONT,
} as const

export interface EmailLayoutProps {
  children: React.ReactNode
  reason?: string
}

export function EmailLayout({
  children,
  reason = 'You’re receiving this because you have a FIBI account or asked to hear from us.',
}: EmailLayoutProps) {
  return (
    <Html>
      <Head />
      <Body
        style={{
          margin: 0,
          padding: 0,
          backgroundColor: '#FAFAFA',
          fontFamily: FONT,
        }}
      >
        <Container
          style={{
            maxWidth: 600,
            margin: '24px auto',
            backgroundColor: '#ffffff',
            border: '1px solid #E5E5E5',
            borderRadius: 4,
            padding: 0,
          }}
        >
          <Section
            style={{
              padding: '28px 32px 0',
              textAlign: 'center' as const,
            }}
          >
            <Img
              src={LOGO_URL}
              alt="FIBI"
              width={31}
              height={37}
              style={{ margin: '0 auto', height: 37, width: 'auto' }}
            />
            <Hr
              style={{
                border: 'none',
                borderTop: '3px solid #58B8F8',
                margin: '20px 0 0',
                background:
                  'linear-gradient(135deg, #58B8F8 0%, #C888D8 55%, #E8B808 100%)',
                height: 3,
              }}
            />
          </Section>
          <Section style={{ padding: '28px 32px 36px' }}>{children}</Section>
        </Container>
        <Container style={{ maxWidth: 600, margin: '0 auto' }}>
          <Section style={{ padding: '20px 24px' }}>
            <Text
              style={{
                margin: '0 0 10px',
                fontSize: 13,
                lineHeight: 1.5,
                color: '#737373',
                textAlign: 'center' as const,
              }}
            >
              {reason}
            </Text>
            <Text
              style={{
                margin: 0,
                fontSize: 13,
                color: '#737373',
                textAlign: 'center' as const,
              }}
            >
              <a href={SITE_URL} style={{ color: '#1B80C7', textDecoration: 'none' }}>
                fibi.world
              </a>
              {' · '}
              <a
                href={`${SITE_URL}/privacy`}
                style={{ color: '#737373', textDecoration: 'underline' }}
              >
                Privacy
              </a>
              {' · '}
              <a
                href={`${SITE_URL}/terms`}
                style={{ color: '#737373', textDecoration: 'underline' }}
              >
                Terms
              </a>
              {' · '}
              <a
                href={`${SITE_URL}/unsubscribe`}
                style={{ color: '#737373', textDecoration: 'underline' }}
              >
                Unsubscribe
              </a>
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
