'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/app/components/ui/button'
import { Input } from '@/app/components/ui/input'
import { toast } from 'react-toastify'
import { BirthdayFields, BirthdayForm, CARD_CLASS, EMPTY_FORM, FIELD_CLASS, GOLD_BUTTON, MONTHS } from '@/app/components/BirthdayFields'

// The Trustees' birthday list. Used on /trustees (trustee password) and on
// /admin/trustees (site administrator). The API checks either session.

interface Birthday {
  id: number
  full_name: string
  line_info: string | null
  birth_month: number
  birth_day: number
  birth_year: number | null
  email: string | null
  notes: string | null
  source: 'trustee' | 'brother'
}

type Filter = 'all' | 'upcoming'
const API = '/api/trustees/birthdays'

function daysUntil(b: Birthday, today: Date): number {
  const y = today.getFullYear()
  const start = new Date(y, today.getMonth(), today.getDate())
  // Feb 29 birthdays fall on Feb 28 in non-leap years.
  const dayFor = (year: number) => (b.birth_month === 2 && b.birth_day === 29 && new Date(year, 1, 29).getMonth() !== 1 ? 28 : b.birth_day)
  let next = new Date(y, b.birth_month - 1, dayFor(y))
  if (next < start) next = new Date(y + 1, b.birth_month - 1, dayFor(y + 1))
  return Math.round((next.getTime() - start.getTime()) / 86_400_000)
}

function ageTurning(b: Birthday, today: Date): number | null {
  if (!b.birth_year) return null
  const stillAhead = b.birth_month - 1 > today.getMonth() || (b.birth_month - 1 === today.getMonth() && b.birth_day >= today.getDate())
  return (stillAhead ? today.getFullYear() : today.getFullYear() + 1) - b.birth_year
}

const toForm = (b: Birthday): BirthdayForm => ({
  full_name: b.full_name,
  line_info: b.line_info ?? '',
  birth_month: String(b.birth_month),
  birth_day: String(b.birth_day),
  birth_year: b.birth_year ? String(b.birth_year) : '',
  email: b.email ?? '',
  notes: b.notes ?? '',
})

// ---- CSV (same columns for download and upload, so a file round-trips) ----

const CSV_HEADER = ['Name', 'Chapter / line', 'Month', 'Day', 'Year', 'Email', 'Notes']

function csvCell(v: string | number | null): string {
  let s = v === null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // keep spreadsheets from treating text as a formula
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const t = text.replace(/^﻿/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((x) => x.trim()))
}

function monthNumber(v: string): string {
  const s = v.trim()
  if (/^\d{1,2}$/.test(s)) return s
  const i = MONTHS.findIndex((m) => m.toLowerCase().startsWith(s.toLowerCase().slice(0, 3)) && s.length >= 3)
  return i >= 0 ? String(i + 1) : ''
}

export default function BirthdayManager({ onUnauthorized, onSignOut }: { onUnauthorized: () => void; onSignOut?: () => void }) {
  const [birthdays, setBirthdays] = useState<Birthday[]>([])
  const [loaded, setLoaded] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<BirthdayForm>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [isWorking, setIsWorking] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    try {
      const response = await fetch(API, { cache: 'no-store' })
      if (response.status === 401) return onUnauthorized()
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      setBirthdays((await response.json()).birthdays ?? [])
      setLoaded(true)
    } catch (error) {
      console.error('Load birthdays:', error)
      toast.error('Could not load the list. Please refresh the page.')
    }
  }, [onUnauthorized])

  useEffect(() => {
    load()
  }, [load])

  const call = async (method: string, body: unknown): Promise<Record<string, unknown> | null> => {
    setIsWorking(true)
    try {
      const response = await fetch(API, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const result = await response.json().catch(() => ({}))
      if (response.status === 401) {
        toast.error('Your session has expired. Please sign in again.')
        onUnauthorized()
        return null
      }
      if (!response.ok) {
        toast.error(result.error || 'Something went wrong. Nothing was changed.')
        return null
      }
      return result
    } catch {
      toast.error('Something went wrong. Please check your connection and try again.')
      return null
    } finally {
      setIsWorking(false)
    }
  }

  const openForm = (id: number | null, values: BirthdayForm) => {
    setEditingId(id)
    setForm(values)
    setShowForm(true)
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }

  const cancelForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  const saveEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    const ok = editingId === null ? await call('POST', form) : await call('PATCH', { id: editingId, ...form })
    if (ok) {
      toast.success(editingId === null ? 'Birthday added.' : 'Changes saved.')
      cancelForm()
      await load()
    }
  }

  const remove = async (b: Birthday) => {
    if (!window.confirm(`Permanently delete ${b.full_name}? This cannot be undone.`)) return
    if (await call('DELETE', { id: b.id })) {
      toast.success('Entry deleted.')
      if (editingId === b.id) cancelForm()
      await load()
    }
  }

  const exportCsv = () => {
    const rows = birthdays.map((b) => [b.full_name, b.line_info, MONTHS[b.birth_month - 1], b.birth_day, b.birth_year, b.email, b.notes])
    const csv = [CSV_HEADER, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `DPE brother birthdays ${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const importCsv = async (file: File) => {
    const rows = parseCsv(await file.text())
    const header = rows[0]?.map((h) => h.trim().toLowerCase()) ?? []
    const col = (name: string) => header.indexOf(name.toLowerCase())
    const idx = { name: col('Name'), line: col('Chapter / line'), month: col('Month'), day: col('Day'), year: col('Year'), email: col('Email'), notes: col('Notes') }
    if (idx.name < 0 || idx.month < 0 || idx.day < 0) {
      toast.error(`The file needs a header row with at least Name, Month and Day. Expected columns: ${CSV_HEADER.join(', ')}.`)
      return
    }
    const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? '').trim() : '')
    const entries = rows.slice(1).map((r) => ({
      full_name: get(r, idx.name),
      line_info: get(r, idx.line),
      birth_month: monthNumber(get(r, idx.month)),
      birth_day: get(r, idx.day),
      birth_year: get(r, idx.year),
      email: get(r, idx.email),
      notes: get(r, idx.notes),
    }))
    if (entries.length === 0) return toast.error('No rows found in that file.')
    if (!window.confirm(`Import ${entries.length} row${entries.length === 1 ? '' : 's'}? Anyone already on the list with the same name and birthday is skipped.`)) return
    const result = await call('POST', { entries })
    if (result) {
      const problems = (result.problems as string[] | undefined) ?? []
      toast.success(`Added ${result.added}. Skipped ${result.skipped} already on the list.${problems.length ? ` ${problems.length} row(s) had problems.` : ''}`)
      if (problems.length) window.alert(`These rows were not imported:\n\n${problems.slice(0, 40).join('\n')}${problems.length > 40 ? `\n...and ${problems.length - 40} more` : ''}`)
      await load()
    }
  }

  const today = useMemo(() => new Date(), [birthdays]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = birthdays.filter((b) => !q || `${b.full_name} ${b.line_info ?? ''} ${b.email ?? ''} ${b.notes ?? ''}`.toLowerCase().includes(q))
    if (filter === 'upcoming') list = list.filter((b) => daysUntil(b, today) <= 30).sort((a, b) => daysUntil(a, today) - daysUntil(b, today))
    return list
  }, [birthdays, filter, search, today])

  const tab = (value: Filter, label: string) => (
    <button
      type="button"
      onClick={() => setFilter(value)}
      className={`px-4 py-1.5 rounded-full text-sm border ${filter === value ? 'bg-[#d4af36] text-white border-[#d4af36]' : 'border-gray-300 text-gray-800 hover:bg-[#f5efe0]'}`}
    >
      {label}
    </button>
  )

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h2 className="text-2xl font-semibold text-black">Brother birthdays</h2>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => openForm(null, EMPTY_FORM)} className={GOLD_BUTTON}>Add a birthday</Button>
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={isWorking} className="rounded-full">Upload CSV</Button>
          {birthdays.length > 0 && <Button type="button" variant="outline" onClick={exportCsv} className="rounded-full">Download CSV</Button>}
          {onSignOut && <Button type="button" variant="outline" onClick={onSignOut} className="rounded-full">Sign out</Button>}
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) importCsv(f)
            }}
          />
        </div>
      </div>
      <p className="text-sm text-gray-700 mb-6">
        Private to the Trustees. Nothing here appears on the public site. Brothers can also send in their own birthday at{' '}
        <span className="font-semibold">dpefoundation.org/brothers/birthday</span>; those entries are tagged so you know where they came from.
      </p>

      {showForm && (
        <div ref={formRef} className={`p-6 mb-8 ${CARD_CLASS}`}>
          <h3 className="text-xl font-semibold text-[#b08d28] mb-4">{editingId === null ? 'Add a birthday' : 'Edit entry'}</h3>
          <form onSubmit={saveEntry} className="space-y-6">
            <BirthdayFields form={form} onChange={setForm} idPrefix="trustee" />
            <div className="flex gap-3 justify-end">
              <Button type="button" variant="outline" onClick={cancelForm} className="rounded-full">Cancel</Button>
              <Button type="submit" disabled={isWorking} className={GOLD_BUTTON}>{isWorking ? 'Saving...' : editingId === null ? 'Add' : 'Save changes'}</Button>
            </div>
          </form>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 mb-4">
        {tab('all', `All (${birthdays.length})`)}
        {tab('upcoming', 'Next 30 days')}
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, line, email, notes" className={`${FIELD_CLASS} ml-auto max-w-xs`} />
      </div>

      {!loaded ? (
        <p className="text-gray-700 py-8 text-center">Loading&hellip;</p>
      ) : shown.length === 0 ? (
        <p className="text-gray-700 py-8 text-center">{birthdays.length === 0 ? 'No birthdays recorded yet.' : 'Nothing matches.'}</p>
      ) : (
        <div className={`overflow-x-auto ${CARD_CLASS}`}>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#e8dcb5] text-gray-700">
              <tr>
                <th className="p-3 font-semibold">Birthday</th>
                <th className="p-3 font-semibold">Name</th>
                <th className="p-3 font-semibold">Chapter / line</th>
                <th className="p-3 font-semibold">Email</th>
                <th className="p-3 font-semibold">Notes</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {shown.map((b) => {
                const d = daysUntil(b, today)
                const age = ageTurning(b, today)
                return (
                  <tr key={b.id} className="border-b border-[#f0e8d0] align-top">
                    <td className="p-3 whitespace-nowrap text-gray-900">
                      {MONTHS[b.birth_month - 1]} {b.birth_day}{b.birth_year ? `, ${b.birth_year}` : ''}
                      <div className="text-xs text-gray-600">
                        {d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`}
                        {age !== null && d <= 30 ? ` (turning ${age})` : ''}
                      </div>
                    </td>
                    <td className="p-3 text-gray-900">
                      <span className="font-semibold">{b.full_name}</span>
                      {b.source === 'brother' && <div className="text-xs text-[#9a7b22]">Sent in by the brother</div>}
                    </td>
                    <td className="p-3 text-gray-800 whitespace-nowrap">{b.line_info}</td>
                    <td className="p-3 text-gray-800 break-all">{b.email && <a href={`mailto:${encodeURIComponent(b.email)}`} className="hover:underline">{b.email}</a>}</td>
                    <td className="p-3 text-gray-800 whitespace-pre-wrap break-words max-w-xs">{b.notes}</td>
                    <td className="p-3 whitespace-nowrap text-right">
                      <Button type="button" variant="ghost" onClick={() => openForm(b.id, toForm(b))} disabled={isWorking} className="hover:bg-[#f5efe0]">Edit</Button>
                      <Button type="button" variant="ghost" onClick={() => remove(b)} disabled={isWorking} className="text-red-700 hover:bg-red-50">Delete</Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
