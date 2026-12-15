import { NextRequest, NextResponse } from 'next/server'
import { allowEnrichAccess } from '@/lib/auth'
import { buildEnrichPrompt, sanitizeEnrichmentPayload } from '@/lib/ai-enrich/parse'
import {
  allowEnrichRequest,
  cacheKeyForEnrich,
  getCachedEnrich,
  setCachedEnrich,
} from '@/lib/ai-enrich/rate-limit'
import { emptyEnrichment, type AIEnrichmentRequest } from '@/lib/ai-enrich/types'

export const dynamic = 'force-dynamic'

function clientKey(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'anonymous'
  )
}

export async function POST(request: NextRequest) {
  try {
    const access = await allowEnrichAccess(request)
    if (access instanceof NextResponse) return access

    if (!allowEnrichRequest(clientKey(request))) {
      return NextResponse.json(emptyEnrichment('Too many enrichment requests. Try again shortly.'), {
        status: 429,
      })
    }

    const body = (await request.json()) as AIEnrichmentRequest
    const { url, title, description, domain, platform, scrapedContent, multiPlace } = body

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 })
    }

    const cacheKey = cacheKeyForEnrich({
      url,
      title: title ?? null,
      description: description ?? null,
      multiPlace,
    })
    const cached = getCachedEnrich(cacheKey)
    if (cached) {
      return NextResponse.json(cached)
    }

    const openaiKey = process.env.OPENAI_API_KEY
    const anthropicKey = process.env.ANTHROPIC_API_KEY
    const aiApiKey = openaiKey || anthropicKey
    const hasOpenAI = Boolean(openaiKey)

    if (!aiApiKey) {
      return NextResponse.json(emptyEnrichment('AI not configured'))
    }

    const context = {
      url,
      title: title || '',
      description: description || '',
      domain: domain || '',
      platform: platform || '',
      scrapedContent: scrapedContent || '',
      multiPlace: Boolean(multiPlace),
    }

    const prompt = buildEnrichPrompt(context)
    const useOpenAI = hasOpenAI
    let aiResponse: unknown

    if (useOpenAI) {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content:
                'You extract structured experience metadata for travel planning. Return valid JSON only. Never invent prices, dates or places.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.2,
          max_tokens: 1200,
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        console.error('[ai-enrich] OpenAI error', response.status)
        if (response.status === 429) {
          return NextResponse.json(emptyEnrichment('AI service temporarily unavailable'))
        }
        throw new Error(`OpenAI API error: ${response.status} ${errorText.slice(0, 200)}`)
      }

      const data = await response.json()
      const content = data.choices?.[0]?.message?.content
      if (!content) throw new Error('No content in OpenAI response')
      const jsonMatch = content.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error('No JSON found in OpenAI response')
      aiResponse = JSON.parse(jsonMatch[0])
    } else {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey!,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          max_tokens: 1200,
          messages: [{ role: 'user', content: prompt }],
        }),
      })

      if (!response.ok) {
        console.error('[ai-enrich] Anthropic error', response.status)
        if (response.status === 429) {
          return NextResponse.json(emptyEnrichment('AI service temporarily unavailable'))
        }
        throw new Error(`Anthropic API error: ${response.status}`)
      }

      const data = await response.json()
      const content = data.content?.[0]?.text
      if (!content) throw new Error('No content in Anthropic response')
      const jsonMatch = content.match(/\{[\s\S]*\}/)
      if (!jsonMatch) throw new Error('No JSON found in Anthropic response')
      aiResponse = JSON.parse(jsonMatch[0])
    }

    const result = sanitizeEnrichmentPayload(aiResponse)
    setCachedEnrich(cacheKey, result)
    return NextResponse.json(result)
  } catch (error) {
    console.error('[ai-enrich] failed', error instanceof Error ? error.message : 'unknown')
    return NextResponse.json(emptyEnrichment())
  }
}
