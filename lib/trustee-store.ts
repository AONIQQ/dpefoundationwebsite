import { sql, writesPaused } from '@/lib/data-store'

// Private storage for the Trustees' birthday list.
//
// Two tables, created on first use (see db/trustee_birthdays.sql for the same
// statements). Nothing here is reachable from the public site except
// addBirthday() with source 'brother', which the open submission form uses to
// add an entry tagged as sent in by the brother. Reading is only done by routes that check a
// trustee or admin session first.

export interface Birthday {
  id: number
  created_at: string
  updated_at: string
  full_name: string
  line_info: string | null
  birth_month: number
  birth_day: number
  birth_year: number | null
  email: string | null
  notes: string | null
  source: 'trustee' | 'brother'
}

export type BirthdayInput = Pick<Birthday, 'full_name' | 'line_info' | 'birth_month' | 'birth_day' | 'birth_year' | 'email' | 'notes'>

let schemaReady: Promise<void> | undefined

export function ensureSchema(): Promise<void> {
  schemaReady ??= (async () => {
    const db = sql()
    await db`
      create table if not exists trustee_birthdays (
        id          bigint generated always as identity primary key,
        created_at  timestamptz not null default now(),
        updated_at  timestamptz not null default now(),
        full_name   text not null check (char_length(full_name) between 2 and 200),
        line_info   text check (line_info is null or char_length(line_info) <= 100),
        birth_month smallint not null check (birth_month between 1 and 12),
        birth_day   smallint not null check (birth_day between 1 and 31),
        birth_year  smallint check (birth_year is null or birth_year between 1900 and 2100),
        email       text check (email is null or char_length(email) <= 320),
        notes       text check (notes is null or char_length(notes) <= 2000),
        source      text not null default 'trustee' check (source in ('trustee', 'brother')),
        reviewed    boolean not null default true
      )`
    await db`
      create table if not exists trustee_settings (
        key        text primary key,
        value      text not null,
        updated_at timestamptz not null default now()
      )`
  })().catch((error) => {
    schemaReady = undefined // try again on the next request
    throw error
  })
  return schemaReady
}

function writable() {
  if (writesPaused()) throw new Error('Writes are temporarily paused for maintenance.')
}

function normalize(row: Record<string, unknown>): Birthday {
  const id = Number(row.id)
  if (!Number.isSafeInteger(id)) throw new Error('Record ID exceeds supported range')
  return {
    ...(row as unknown as Birthday),
    id,
    birth_month: Number(row.birth_month),
    birth_day: Number(row.birth_day),
    birth_year: row.birth_year === null ? null : Number(row.birth_year),
  }
}

export async function listBirthdays(): Promise<Birthday[]> {
  await ensureSchema()
  const db = sql()
  const rows = await db`select * from trustee_birthdays order by birth_month, birth_day, full_name, id limit 5000`
  return Array.from(rows, normalize)
}

export async function addBirthday(values: BirthdayInput, source: 'trustee' | 'brother'): Promise<void> {
  writable()
  await ensureSchema()
  const db = sql()
  await db`insert into trustee_birthdays ${db({ ...values, source, reviewed: true })}`
}

/** Bulk add from a CSV upload. Skips anyone already listed with the same name and birthday. */
export async function addBirthdays(entries: BirthdayInput[]): Promise<{ added: number; skipped: number }> {
  writable()
  await ensureSchema()
  const db = sql()
  return db.begin(async (tx) => {
    const existing = await tx`select lower(full_name) as n, birth_month as m, birth_day as d from trustee_birthdays`
    const seen = new Set(Array.from(existing, (r) => `${r.n}|${r.m}|${r.d}`))
    let added = 0
    let skipped = 0
    for (const e of entries) {
      const key = `${e.full_name.toLowerCase()}|${e.birth_month}|${e.birth_day}`
      if (seen.has(key)) { skipped++; continue }
      seen.add(key)
      await tx`insert into trustee_birthdays ${tx({ ...e, source: 'trustee', reviewed: true })}`
      added++
    }
    return { added, skipped }
  })
}

export async function updateBirthday(id: number, values: Partial<BirthdayInput>): Promise<number> {
  writable()
  await ensureSchema()
  const db = sql()
  const rows = await db`update trustee_birthdays set ${db(values as Record<string, string | number | boolean | null>)}, updated_at = now() where id = ${id} returning id`
  return rows.length
}

export async function deleteBirthday(id: number): Promise<number> {
  writable()
  await ensureSchema()
  const db = sql()
  const rows = await db`delete from trustee_birthdays where id = ${id} returning id`
  return rows.length
}

export async function getSetting(key: string): Promise<string | null> {
  await ensureSchema()
  const db = sql()
  const rows = await db`select value from trustee_settings where key = ${key}`
  return rows.length ? String(rows[0].value) : null
}

export async function setSetting(key: string, value: string): Promise<void> {
  writable()
  await ensureSchema()
  const db = sql()
  await db`insert into trustee_settings (key, value) values (${key}, ${value})
           on conflict (key) do update set value = excluded.value, updated_at = now()`
}

// ---- Validation shared by the trustee and public routes -------------------

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g
export const clean = (v: unknown) => (typeof v === 'string' ? v : '').replace(/\u0000/g, '').replace(LONE_SURROGATE, '�').trim()
const chars = (v: string) => Array.from(v).length
const EMAIL_PATTERN = /^[^\s@<>"',;?]+@[^\s@<>"',;?]+\.[^\s@<>"',;?]+$/
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function toInt(v: unknown): number | null {
  if (typeof v === 'number' && Number.isInteger(v)) return v
  if (typeof v === 'string' && /^\d{1,4}$/.test(v.trim())) return Number(v.trim())
  return null
}

/** Returns the cleaned values, or an error message a person can act on. */
export function validateBirthday(body: Record<string, unknown>): BirthdayInput | string {
  const full_name = clean(body.full_name)
  const line_info = clean(body.line_info)
  const email = clean(body.email)
  const notes = clean(body.notes)
  const month = toInt(body.birth_month)
  const day = toInt(body.birth_day)
  const yearRaw = clean(typeof body.birth_year === 'number' ? String(body.birth_year) : body.birth_year)
  const year = yearRaw ? toInt(yearRaw) : null

  if (chars(full_name) < 2) return 'Please enter a full name.'
  if (chars(full_name) > 200) return 'That name is too long.'
  if (chars(line_info) > 100) return 'The chapter / line entry is too long.'
  if (month === null || month < 1 || month > 12) return 'Please choose a birth month.'
  if (day === null || day < 1 || day > DAYS_IN_MONTH[month - 1]) return 'Please choose a valid day for that month.'
  if (yearRaw && (year === null || year < 1900 || year > new Date().getFullYear())) return 'Please enter a four-digit birth year, or leave it blank.'
  if (year !== null && month === 2 && day === 29 && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) {
    return `${year} was not a leap year.`
  }
  if (email && (chars(email) > 320 || !EMAIL_PATTERN.test(email))) return 'That email address does not look right.'
  if (chars(notes) > 2000) return 'Notes are too long (2,000 characters at most).'

  return {
    full_name,
    line_info: line_info || null,
    birth_month: month,
    birth_day: day,
    birth_year: year,
    email: email || null,
    notes: notes || null,
  }
}
