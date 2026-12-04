import { NextResponse } from 'next/server'
import { writesPaused } from '@/lib/data-store'
import { clientIp, tooManyRequests } from '@/lib/rate-limit'
import { addBirthday, clean, validateBirthday } from '@/lib/trustee-store'

export const dynamic = 'force-dynamic'

// Brothers send in their own birthday. The entry lands in the Trustees' list
// tagged as sent in by the brother; nothing here can read the list back, and nothing is shown
// on the public site.

export async function POST(request: Request) {
  if (tooManyRequests(`birthday:${clientIp(request)}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many submissions. Please try again in a few minutes.' }, { status: 429 })
  }

  let body: Record<string, unknown>
  try {
    const raw = await request.text()
    if (raw.length > 20_000) throw new Error()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    body = parsed
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const values = validateBirthday(body)
  if (typeof values === 'string') return NextResponse.json({ error: values }, { status: 400 })
  if (!values.email) return NextResponse.json({ error: 'Please enter your email address so the Trustees can confirm.' }, { status: 400 })

  // Hidden field a person never fills in: answer as if it worked, store nothing.
  if (clean(body.website).length > 0) return NextResponse.json({ success: true })

  if (writesPaused()) return NextResponse.json({ error: 'Submissions are temporarily paused. Please try again shortly.' }, { status: 503 })
  try {
    await addBirthday(values, 'brother')
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Brother birthday submission:', error)
    return NextResponse.json({ error: 'We could not save that. Please try again.' }, { status: 500 })
  }
}
