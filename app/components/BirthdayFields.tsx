'use client'

import { Input } from '@/app/components/ui/input'
import { Label } from '@/app/components/ui/label'
import { Textarea } from '@/app/components/ui/textarea'

// Form fields shared by the Trustees' list and the brothers' submission page.

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

export const FIELD_CLASS =
  'w-full p-2 border border-gray-300 rounded-md text-black bg-[#fdfcf9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af36] focus-visible:ring-offset-1'
export const CARD_CLASS =
  'bg-[#fdfcf9] rounded-lg shadow-[0_2px_15px_-3px_rgba(212,175,54,0.08),0_10px_20px_-2px_rgba(0,0,0,0.04)] border-t-2 border-[#d4af36]'
export const GOLD_BUTTON =
  'bg-gradient-to-r from-[#d4af36] to-[#c5a033] hover:from-[#b08d28] hover:to-[#9a7b22] text-white rounded-full px-6'

export interface BirthdayForm {
  full_name: string
  line_info: string
  birth_month: string
  birth_day: string
  birth_year: string
  email: string
  notes: string
}

export const EMPTY_FORM: BirthdayForm = { full_name: '', line_info: '', birth_month: '', birth_day: '', birth_year: '', email: '', notes: '' }

const LABEL = 'text-base font-semibold text-black mb-1 block'
const SELECT = `${FIELD_CLASS} h-10`

export function BirthdayFields({
  form,
  onChange,
  idPrefix,
  emailRequired = false,
  showNotes = true,
  labels = {},
}: {
  form: BirthdayForm
  onChange: (next: BirthdayForm) => void
  idPrefix: string
  emailRequired?: boolean
  showNotes?: boolean
  labels?: Partial<Record<keyof BirthdayForm, string>>
}) {
  const set = (key: keyof BirthdayForm) => (e: { target: { value: string } }) => onChange({ ...form, [key]: e.target.value })
  const maxDay = form.birth_month ? DAYS_IN_MONTH[Number(form.birth_month) - 1] : 31
  const id = (k: string) => `${idPrefix}-${k}`

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Label htmlFor={id('name')} className={LABEL}>{labels.full_name ?? 'Full name'}</Label>
        <Input id={id('name')} value={form.full_name} onChange={set('full_name')} className={FIELD_CLASS} autoComplete="name" required />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={id('line')} className={LABEL}>{labels.line_info ?? 'Chapter and line (optional)'}</Label>
        <Input id={id('line')} value={form.line_info} onChange={set('line_info')} className={FIELD_CLASS} placeholder="e.g. Alpha, 150th Line" />
      </div>
      <div>
        <Label htmlFor={id('month')} className={LABEL}>Birth month</Label>
        <select id={id('month')} value={form.birth_month} onChange={set('birth_month')} className={SELECT} required>
          <option value="">Month</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor={id('day')} className={LABEL}>Day</Label>
          <select id={id('day')} value={form.birth_day} onChange={set('birth_day')} className={SELECT} required>
            <option value="">Day</option>
            {Array.from({ length: maxDay }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor={id('year')} className={LABEL}>Year (optional)</Label>
          <Input id={id('year')} value={form.birth_year} onChange={set('birth_year')} className={FIELD_CLASS} inputMode="numeric" placeholder="YYYY" maxLength={4} />
        </div>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={id('email')} className={LABEL}>{labels.email ?? (emailRequired ? 'Email' : 'Email (optional)')}</Label>
        <Input id={id('email')} type="email" value={form.email} onChange={set('email')} className={FIELD_CLASS} autoComplete="email" required={emailRequired} />
      </div>
      {showNotes && (
        <div className="sm:col-span-2">
          <Label htmlFor={id('notes')} className={LABEL}>{labels.notes ?? 'Notes (optional)'}</Label>
          <Textarea id={id('notes')} value={form.notes} onChange={set('notes')} className={FIELD_CLASS} rows={3} />
        </div>
      )}
    </div>
  )
}
