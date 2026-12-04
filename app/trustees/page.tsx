'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/app/components/ui/button'
import { Input } from '@/app/components/ui/input'
import { Label } from '@/app/components/ui/label'
import { toast, ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import OrnamentalDivider from '@/app/components/OrnamentalDivider'
import SiteHeader from '@/app/components/SiteHeader'
import SiteFooter from '@/app/components/SiteFooter'
import { BirthdayFields, BirthdayForm, CARD_CLASS, EMPTY_FORM, FIELD_CLASS, GOLD_BUTTON, MONTHS } from '@/app/components/BirthdayFields'

interface Birthday {
  id: number
  created_at: string
  full_name: string
  line_info: string | null
  birth_month: number
  birth_day: number
  birth_year: number | null
  email: string | null
  notes: string | null
  source: 'trustee' | 'brother'
  reviewed: boolean
}

type View = 'loading' | 'login' | 'list'
type Filter = 'all' | 'upcoming' | 'review'

const MIN_PASSWORD = 10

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

function csvCell(v: string | number | null): string {
  let s = v === null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}` // keep spreadsheets from treating text as a formula
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export default function TrusteesPage() {
  const [view, setView] = useState<View>('loading')
  const [isAdmin, setIsAdmin] = useState(false)
  const [passwordSet, setPasswordSet] = useState(true)
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [birthdays, setBirthdays] = useState<Birthday[]>([])
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [form, setForm] = useState<BirthdayForm>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [isWorking, setIsWorking] = useState(false)
  const loadSeq = useRef(0)
  const formRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    try {
      const status = await fetch('/api/trustees/session', { cache: 'no-store' }).then((r) => r.json())
      if (seq !== loadSeq.current) return
      setIsAdmin(Boolean(status.isAdmin))
      setPasswordSet(Boolean(status.passwordSet))
      if (!status.signedIn) {
        setView('login')
        return
      }
      const response = await fetch('/api/trustees/birthdays', { cache: 'no-store' })
      if (seq !== loadSeq.current) return
      if (response.status === 401) {
        setView('login')
        return
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = await response.json()
      if (seq !== loadSeq.current) return
      setBirthdays(data.birthdays ?? [])
      setView('list')
    } catch (error) {
      if (seq !== loadSeq.current) return
      console.error('Trustees load:', error)
      toast.error('Could not load the list. Please refresh the page.')
      setView('login')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const call = async (url: string, method: string, body?: unknown): Promise<boolean> => {
    setIsWorking(true)
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const result = await response.json().catch(() => ({}))
      if (response.status === 401) {
        toast.error('Your session has expired. Please sign in again.')
        setView('login')
        return false
      }
      if (!response.ok) {
        toast.error(result.error || 'Something went wrong. Nothing was changed.')
        return false
      }
      return true
    } catch {
      toast.error('Something went wrong. Please check your connection and try again.')
      return false
    } finally {
      setIsWorking(false)
    }
  }

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (await call('/api/trustees/session', 'POST', { password })) {
      setPassword('')
      await load()
    }
  }

  const signOut = async () => {
    if (!(await call('/api/trustees/session', 'DELETE'))) return
    loadSeq.current++
    setBirthdays([])
    if (isAdmin) toast.info('You are still signed in to the admin dashboard, which also opens this page.')
    await load()
  }

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < MIN_PASSWORD) {
      toast.error(`Use at least ${MIN_PASSWORD} characters.`)
      return
    }
    if (passwordSet && !window.confirm('Change the trustee password? Every trustee who is signed in will be signed out.')) return
    if (await call('/api/trustees/password', 'PUT', { password: newPassword })) {
      setNewPassword('')
      setPasswordSet(true)
      toast.success('Trustee password saved. Share it with the trustees directly, not by group email.')
    }
  }

  const startAdd = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setShowForm(true)
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0)
  }

  const startEdit = (b: Birthday) => {
    setEditingId(b.id)
    setForm(toForm(b))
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
    const ok = editingId === null
      ? await call('/api/trustees/birthdays', 'POST', form)
      : await call('/api/trustees/birthdays', 'PATCH', { id: editingId, ...form })
    if (ok) {
      toast.success(editingId === null ? 'Birthday added.' : 'Changes saved.')
      cancelForm()
      await load()
    }
  }

  const approve = async (b: Birthday) => {
    if (await call('/api/trustees/birthdays', 'PATCH', { id: b.id, reviewed: true })) {
      toast.success(`${b.full_name} approved.`)
      await load()
    }
  }

  const remove = async (b: Birthday) => {
    if (!window.confirm(`Permanently delete ${b.full_name}? This cannot be undone.`)) return
    if (await call('/api/trustees/birthdays', 'DELETE', { id: b.id })) {
      toast.success('Entry deleted.')
      if (editingId === b.id) cancelForm()
      await load()
    }
  }

  const today = useMemo(() => new Date(), [birthdays]) // eslint-disable-line react-hooks/exhaustive-deps
  const pending = birthdays.filter((b) => !b.reviewed).length

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = birthdays.filter((b) => !q || `${b.full_name} ${b.line_info ?? ''} ${b.email ?? ''}`.toLowerCase().includes(q))
    if (filter === 'review') list = list.filter((b) => !b.reviewed)
    if (filter === 'upcoming') list = list.filter((b) => daysUntil(b, today) <= 30).sort((a, b) => daysUntil(a, today) - daysUntil(b, today))
    return list
  }, [birthdays, filter, search, today])

  const exportCsv = () => {
    const header = ['Name', 'Chapter / line', 'Month', 'Day', 'Year', 'Email', 'Notes', 'Status']
    const rows = birthdays.map((b) => [b.full_name, b.line_info, MONTHS[b.birth_month - 1], b.birth_day, b.birth_year, b.email, b.notes, b.reviewed ? 'Reviewed' : 'Awaiting review'])
    const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `DPE brother birthdays ${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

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
    <div className="min-h-screen bg-[#faf8f5] font-serif">
      <ToastContainer position="top-right" autoClose={5000} theme="light" />
      <SiteHeader />

      <main className="container mx-auto px-4 py-12">
        <h1 className="text-4xl md:text-5xl font-bold mb-6 text-black text-center">Trustees</h1>
        <OrnamentalDivider className="mb-8" />

        {view === 'loading' && <p className="text-center text-gray-700">Loading&hellip;</p>}

        {view === 'login' && (
          <form onSubmit={signIn} className={`max-w-md mx-auto space-y-6 p-8 ${CARD_CLASS}`}>
            <p className="text-gray-800 text-center">For the Foundation&rsquo;s Trustees only.</p>
            {!passwordSet ? (
              <p className="text-gray-700 text-center text-sm">
                Trustee access has not been set up yet. The site administrator sets the trustee password from this
                page after signing in to the admin dashboard.
              </p>
            ) : (
              <>
                <div>
                  <Label htmlFor="password" className="text-lg font-semibold text-black mb-2 block">Trustee password</Label>
                  <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className={FIELD_CLASS} required />
                </div>
                <div className="text-center">
                  <Button type="submit" disabled={isWorking} className={GOLD_BUTTON}>{isWorking ? 'Signing in...' : 'Sign in'}</Button>
                </div>
              </>
            )}
          </form>
        )}

        {view === 'list' && (
          <div className="max-w-5xl mx-auto space-y-8">
            {isAdmin && (
              <form onSubmit={savePassword} className={`p-6 ${CARD_CLASS}`}>
                <h2 className="text-xl font-semibold text-[#b08d28] mb-1">Trustee password</h2>
                <p className="text-sm text-gray-700 mb-4">
                  {passwordSet
                    ? 'Trustees sign in here with one shared password. Changing it signs everyone out.'
                    : 'No trustee password yet. Set one so the trustees can sign in. You only see this because you are signed in as the site administrator.'}
                </p>
                <div className="flex flex-wrap gap-3 items-end">
                  <div className="flex-1 min-w-[16rem]">
                    <Label htmlFor="new-password" className="text-sm font-semibold text-black mb-1 block">
                      {passwordSet ? 'New password' : 'Password'} (at least {MIN_PASSWORD} characters)
                    </Label>
                    <Input id="new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" className={FIELD_CLASS} />
                  </div>
                  <Button type="submit" disabled={isWorking || !newPassword} className={GOLD_BUTTON}>
                    {passwordSet ? 'Change password' : 'Set password'}
                  </Button>
                </div>
              </form>
            )}

            <section>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                <h2 className="text-2xl font-semibold text-black">Brother birthdays</h2>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" onClick={startAdd} className={GOLD_BUTTON}>Add a birthday</Button>
                  {birthdays.length > 0 && <Button type="button" variant="outline" onClick={exportCsv} className="rounded-full">Download CSV</Button>}
                  <Button type="button" variant="outline" onClick={signOut} className="rounded-full">Sign out</Button>
                </div>
              </div>
              <p className="text-sm text-gray-700 mb-6">
                Private to the Trustees. Nothing here appears on the public site. Brothers can send in their own
                birthday at <span className="font-semibold">dpefoundation.org/brothers/birthday</span>; those entries
                arrive marked &ldquo;awaiting review&rdquo; until a trustee approves or edits them.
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
                {tab('review', `Awaiting review (${pending})`)}
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, line, email" className={`${FIELD_CLASS} ml-auto max-w-xs`} />
              </div>

              {shown.length === 0 ? (
                <p className="text-gray-700 py-8 text-center">
                  {birthdays.length === 0 ? 'No birthdays recorded yet.' : 'Nothing matches.'}
                </p>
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
                          <tr key={b.id} className={`border-b border-[#f0e8d0] align-top ${b.reviewed ? '' : 'bg-[#fff8e1]'}`}>
                            <td className="p-3 whitespace-nowrap text-gray-900">
                              {MONTHS[b.birth_month - 1]} {b.birth_day}{b.birth_year ? `, ${b.birth_year}` : ''}
                              <div className="text-xs text-gray-600">
                                {d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`}
                                {age !== null && d <= 30 ? ` (turning ${age})` : ''}
                              </div>
                            </td>
                            <td className="p-3 text-gray-900">
                              <span className="font-semibold">{b.full_name}</span>
                              {!b.reviewed && <div className="text-xs text-[#9a7b22] font-semibold">Sent in by the brother, awaiting review</div>}
                            </td>
                            <td className="p-3 text-gray-800">{b.line_info}</td>
                            <td className="p-3 text-gray-800 break-all">{b.email && <a href={`mailto:${encodeURIComponent(b.email)}`} className="hover:underline">{b.email}</a>}</td>
                            <td className="p-3 text-gray-800 whitespace-pre-wrap break-words max-w-xs">{b.notes}</td>
                            <td className="p-3 whitespace-nowrap text-right">
                              {!b.reviewed && <Button type="button" variant="ghost" onClick={() => approve(b)} disabled={isWorking} className="text-[#7a6118] hover:bg-[#f5efe0]">Approve</Button>}
                              <Button type="button" variant="ghost" onClick={() => startEdit(b)} disabled={isWorking} className="hover:bg-[#f5efe0]">Edit</Button>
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
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
