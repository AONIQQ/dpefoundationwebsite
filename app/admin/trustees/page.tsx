'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/app/components/ui/button'
import { Input } from '@/app/components/ui/input'
import { Label } from '@/app/components/ui/label'
import { toast, ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import BirthdayManager from '@/app/components/BirthdayManager'
import { CARD_CLASS, FIELD_CLASS, GOLD_BUTTON } from '@/app/components/BirthdayFields'

// Admin view of the Trustees area: the shared trustee password and the
// birthday list. Middleware already requires the admin session for /admin/*.

const MIN_PASSWORD = 10

export default function AdminTrustees() {
  const router = useRouter()
  const [passwordSet, setPasswordSet] = useState<boolean | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [isWorking, setIsWorking] = useState(false)

  const onUnauthorized = useCallback(() => router.push('/admin/login'), [router])

  useEffect(() => {
    fetch('/api/trustees/session', { cache: 'no-store' })
      .then((r) => r.json())
      .then((s) => {
        if (!s.isAdmin) return onUnauthorized()
        setPasswordSet(Boolean(s.passwordSet))
      })
      .catch(() => toast.error('Could not reach the site. Please refresh the page.'))
  }, [onUnauthorized])

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < MIN_PASSWORD) return toast.error(`Use at least ${MIN_PASSWORD} characters.`)
    if (passwordSet && !window.confirm('Change the trustee password? Every trustee who is signed in will be signed out.')) return
    setIsWorking(true)
    try {
      const response = await fetch('/api/trustees/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
      })
      const result = await response.json().catch(() => ({}))
      if (response.status === 401) return onUnauthorized()
      if (!response.ok) return toast.error(result.error || 'Could not save the password.')
      setNewPassword('')
      setPasswordSet(true)
      toast.success('Trustee password saved.')
    } catch {
      toast.error('Could not save the password. Please try again.')
    } finally {
      setIsWorking(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#faf8f5] font-serif">
      <ToastContainer position="top-right" autoClose={6000} theme="light" />
      <header className="bg-white/95 py-4 sticky top-0 z-10 shadow-sm border-b border-[#d4af36]/20">
        <div className="container mx-auto px-4 flex justify-between items-center">
          <Link href="/">
            <Image src="/DPE.png" alt="Delta Phi Epsilon logo" width={240} height={60} className="h-14 w-auto" />
          </Link>
          <Link href="/admin">
            <Button variant="outline" className="border-[#d4af36] text-[#b08d28]">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to dashboard
            </Button>
          </Link>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-5xl space-y-8">
        <h1 className="text-3xl font-bold text-black">Trustees</h1>

        <form onSubmit={savePassword} className={`p-6 ${CARD_CLASS}`}>
          <h2 className="text-xl font-semibold text-[#b08d28] mb-1">Trustee password</h2>
          <p className="text-sm text-gray-700 mb-4">
            {passwordSet === false
              ? 'No trustee password yet. Set one so the trustees can sign in at dpefoundation.org/trustees.'
              : 'Trustees sign in at dpefoundation.org/trustees with this shared password. Changing it signs everyone out.'}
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

        <BirthdayManager onUnauthorized={onUnauthorized} />
      </main>
    </div>
  )
}
