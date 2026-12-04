import { NextResponse } from 'next/server'
import { canViewTrusteeArea } from '@/lib/trustee-auth'
import { writesPaused } from '@/lib/data-store'
import { addBirthday, deleteBirthday, listBirthdays, updateBirthday, validateBirthday } from '@/lib/trustee-store'

export const dynamic = 'force-dynamic'

// The Trustees' birthday list: read, add, edit, mark reviewed, delete. Every
// handler checks for a trustee or admin session first. (Middleware lets /api/
// through, so this check is the guard.)

const NO_STORE = { 'Cache-Control': 'no-store' }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
const isId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const raw = await request.text()
    if (raw.length > 20_000) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export async function GET() {
  if (!(await canViewTrusteeArea())) return json({ error: 'Unauthorized' }, 401)
  try {
    return json({ birthdays: await listBirthdays() })
  } catch (error) {
    console.error('List trustee birthdays:', error)
    return json({ error: 'Failed to load the list' }, 500)
  }
}

export async function POST(request: Request) {
  if (!(await canViewTrusteeArea())) return json({ error: 'Unauthorized' }, 401)
  if (writesPaused()) return json({ error: 'Maintenance in progress' }, 503)
  const body = await readBody(request)
  if (!body) return json({ error: 'Invalid request.' }, 400)
  const values = validateBirthday(body)
  if (typeof values === 'string') return json({ error: values }, 400)
  try {
    await addBirthday(values, 'trustee')
    return json({ success: true })
  } catch (error) {
    console.error('Add trustee birthday:', error)
    return json({ error: 'Could not save. Please try again.' }, 500)
  }
}

// { id, ...fields } to edit an entry (which also marks it reviewed), or
// { id, reviewed: true } to approve a brother's submission as is.
export async function PATCH(request: Request) {
  if (!(await canViewTrusteeArea())) return json({ error: 'Unauthorized' }, 401)
  if (writesPaused()) return json({ error: 'Maintenance in progress' }, 503)
  const body = await readBody(request)
  if (!body || !isId(body.id)) return json({ error: 'id is required' }, 400)

  try {
    let changed: number
    if (Object.keys(body).every((k) => k === 'id' || k === 'reviewed')) {
      if (typeof body.reviewed !== 'boolean') return json({ error: 'reviewed must be true or false' }, 400)
      changed = await updateBirthday(body.id, { reviewed: body.reviewed })
    } else {
      const values = validateBirthday(body)
      if (typeof values === 'string') return json({ error: values }, 400)
      changed = await updateBirthday(body.id, { ...values, reviewed: true })
    }
    return changed ? json({ success: true }) : json({ error: 'That entry no longer exists.' }, 404)
  } catch (error) {
    console.error('Update trustee birthday:', error)
    return json({ error: 'Could not save. Please try again.' }, 500)
  }
}

export async function DELETE(request: Request) {
  if (!(await canViewTrusteeArea())) return json({ error: 'Unauthorized' }, 401)
  if (writesPaused()) return json({ error: 'Maintenance in progress' }, 503)
  const body = await readBody(request)
  if (!body || !isId(body.id)) return json({ error: 'id is required' }, 400)
  try {
    const deleted = await deleteBirthday(body.id)
    return json({ success: true, deleted })
  } catch (error) {
    console.error('Delete trustee birthday:', error)
    return json({ error: 'Could not delete. Please try again.' }, 500)
  }
}
