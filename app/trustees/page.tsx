'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/app/components/ui/button'
import { Input } from '@/app/components/ui/input'
import { Label } from '@/app/components/ui/label'
import { toast, ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import OrnamentalDivider from '@/app/components/OrnamentalDivider'
import SiteHeader from '@/app/components/SiteHeader'
import SiteFooter from '@/app/components/SiteFooter'
import BirthdayManager from '@/app/components/BirthdayManager'
import { CARD_CLASS, FIELD_CLASS, GOLD_BUTTON } from '@/app/components/BirthdayFields'

type View = 'loading' | 'login' | 'list'

export default function TrusteesPage() {
  const [view, setView] = useState<View>('loading')
  const [passwordSet, setPasswordSet] = useState(true)
  const [password, setPassword] = useState('')
  const [isWorking, setIsWorking] = useState(false)

  const checkSession = useCallback(async () => {
    try {
      const status = await fetch('/api/trustees/session', { cache: 'no-store' }).then((r) => r.json())
      setPasswordSet(Boolean(status.passwordSet))
      setView(status.signedIn ? 'list' : 'login')
    } catch {
      toast.error('Could not reach the site. Please refresh the page.')
      setView('login')
    }
  }, [])

  useEffect(() => {
    checkSession()
  }, [checkSession])

  const onUnauthorized = useCallback(() => setView('login'), [])

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsWorking(true)
    try {
      const response = await fetch('/api/trustees/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        toast.error(result.error || 'Could not sign in.')
        return
      }
      setPassword('')
      setView('list')
    } catch {
      toast.error('Could not sign in. Please try again.')
    } finally {
      setIsWorking(false)
    }
  }

  const signOut = async () => {
    try {
      const response = await fetch('/api/trustees/session', { method: 'DELETE' })
      if (!response.ok) throw new Error()
    } catch {
      toast.error('Could not sign out. You are still signed in. Please try again.')
      return
    }
    await checkSession()
  }

  return (
    <div className="min-h-screen bg-[#faf8f5] font-serif">
      <ToastContainer position="top-right" autoClose={6000} theme="light" />
      <SiteHeader />

      <main className="container mx-auto px-4 py-12">
        <h1 className="text-4xl md:text-5xl font-bold mb-6 text-black text-center">Trustees</h1>
        <OrnamentalDivider className="mb-8" />

        {view === 'loading' && <p className="text-center text-gray-700">Loading&hellip;</p>}

        {view === 'login' && (
          <form onSubmit={signIn} className={`max-w-md mx-auto space-y-6 p-8 ${CARD_CLASS}`}>
            <p className="text-gray-800 text-center">For the Foundation&rsquo;s Trustees only.</p>
            {!passwordSet ? (
              <p className="text-gray-700 text-center text-sm">Trustee access has not been set up yet. Please contact the site administrator.</p>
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
          <div className="max-w-5xl mx-auto">
            <BirthdayManager onUnauthorized={onUnauthorized} onSignOut={signOut} />
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
