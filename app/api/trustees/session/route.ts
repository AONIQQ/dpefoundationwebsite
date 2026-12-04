import { NextResponse } from 'next/server'
import {
  TRUSTEE_COOKIE,
  TRUSTEE_COOKIE_PATH,
  TRUSTEE_SESSION_SECONDS,
  checkTrusteePassword,
  isAdmin,
  isTrusteeSession,
  issueTrusteeToken,
  trusteePasswordSet,
} from '@/lib/trustee-auth'
import { clientIp, tooManyRequests } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

// Who is looking at the Trustees page, and is trustee access set up yet?
export async function GET() {
  try {
    const [admin, trustee, passwordSet] = await Promise.all([isAdmin(), isTrusteeSession(), trusteePasswordSet()])
    return NextResponse.json({ signedIn: admin || trustee, isAdmin: admin, passwordSet }, { headers: NO_STORE })
  } catch (error) {
    console.error('Trustee session status:', error)
    return NextResponse.json({ error: 'Could not check your session.' }, { status: 500, headers: NO_STORE })
  }
}

export async function POST(request: Request) {
  if (!process.env.SESSION_SIGNING_SECRET) {
    return NextResponse.json({ error: 'Trustee access is not set up yet.' }, { status: 500, headers: NO_STORE })
  }
  if (tooManyRequests(`trustee-login:${clientIp(request)}`, 10, 15 * 60 * 1000)) {
    return NextResponse.json({ error: 'Too many attempts. Please wait a few minutes.' }, { status: 429, headers: NO_STORE })
  }

  let password: unknown
  try {
    password = (await request.json())?.password
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers: NO_STORE })
  }

  try {
    if (!(await trusteePasswordSet())) {
      return NextResponse.json({ error: 'Trustee access has not been set up yet. Please contact the site administrator.' }, { status: 403, headers: NO_STORE })
    }
    if (!(await checkTrusteePassword(password))) {
      return NextResponse.json({ error: 'That password is not correct.' }, { status: 401, headers: NO_STORE })
    }
    const response = NextResponse.json({ success: true }, { headers: NO_STORE })
    response.cookies.set(TRUSTEE_COOKIE, await issueTrusteeToken(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: TRUSTEE_SESSION_SECONDS,
      path: TRUSTEE_COOKIE_PATH,
    })
    return response
  } catch (error) {
    console.error('Trustee sign-in:', error)
    return NextResponse.json({ error: 'Could not sign in. Please try again.' }, { status: 500, headers: NO_STORE })
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true }, { headers: NO_STORE })
  response.cookies.set(TRUSTEE_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 0,
    path: TRUSTEE_COOKIE_PATH,
  })
  return response
}
