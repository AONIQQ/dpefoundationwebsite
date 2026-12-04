import { NextResponse } from 'next/server'
import { canViewTrusteeArea } from '@/lib/trustee-auth'
import { writesPaused } from '@/lib/data-store'
import { addBirthday, addBirthdays, deleteBirthday, listBirthdays, updateBirthday, validateBirthday } from '@/lib/trustee-store'

export const dynamic = 'force-dynamic'

// The Trustees' birthday list: read, add (one or a CSV batch), edit, delete. Every
// handler checks for a trustee or admin session first. (Middleware lets /api/
// through, so this check is the guard.)

const NO_STORE = { 'Cache-Control': 'no-store' }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE })
const isId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const raw = await request.text()
    if (raw.length > 2_000_000) return null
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

  // { entries: [...] } is a CSV upload. Good rows are added; bad rows are
  // reported back by row number and nothing else about them is stored.
  if (Array.isArray(body.entries)) {
    if (body.entries.length === 0 || body.entries.length > 5000) return json({ error: 'Upload between 1 and 5,000 rows.' }, 400)
    const good: Exclude<ReturnType<typeof validateBirthday>, string>[] = []
    const problems: string[] = []
    ;(body.entries as unknown[]).forEach((row, i) => {
      const v = row && typeof row === 'object' && !Array.isArray(row) ? validateBirthday(row as Record<string, unknown>) : 'Not a row.'
      if (typeof v === 'string') problems.push(`Row ${i + 2}: ${v}`)
      else good.push(v)
    })
    try {
      const { added, skipped } = good.length ? await addBirthdays(good) : { added: 0, skipped: 0 }
      return json({ success: true, added, skipped, problems })
    } catch (error) {
      console.error('Import trustee birthdays:', error)
      return json({ error: 'Could not import. Nothing was added.' }, 500)
    }
  }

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

export async function PATCH(request: Request) {
  if (!(await canViewTrusteeArea())) return json({ error: 'Unauthorized' }, 401)
  if (writesPaused()) return json({ error: 'Maintenance in progress' }, 503)
  const body = await readBody(request)
  if (!body || !isId(body.id)) return json({ error: 'id is required' }, 400)
  const values = validateBirthday(body)
  if (typeof values === 'string') return json({ error: values }, 400)
  try {
    const changed = await updateBirthday(body.id, values)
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
