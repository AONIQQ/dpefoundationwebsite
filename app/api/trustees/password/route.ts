import { NextResponse } from 'next/server'
import { MIN_PASSWORD, isAdmin, setTrusteePassword } from '@/lib/trustee-auth'
import { writesPaused } from '@/lib/data-store'

export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

// Only the signed-in site administrator can set or change the trustees'
// shared password. Changing it signs every trustee out.
export async function PUT(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })
  if (writesPaused()) return NextResponse.json({ error: 'Maintenance in progress' }, { status: 503, headers: NO_STORE })

  let password: unknown
  try {
    password = (await request.json())?.password
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400, headers: NO_STORE })
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) {
    return NextResponse.json({ error: `Use at least ${MIN_PASSWORD} characters.` }, { status: 400, headers: NO_STORE })
  }

  try {
    await setTrusteePassword(password)
    return NextResponse.json({ success: true }, { headers: NO_STORE })
  } catch (error) {
    console.error('Set trustee password:', error)
    return NextResponse.json({ error: 'Could not save the password.' }, { status: 500, headers: NO_STORE })
  }
}
