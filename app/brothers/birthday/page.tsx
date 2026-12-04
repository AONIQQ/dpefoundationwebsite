'use client'

import { useState } from 'react'
import { Button } from '@/app/components/ui/button'
import { toast, ToastContainer } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import OrnamentalDivider from '@/app/components/OrnamentalDivider'
import SiteHeader from '@/app/components/SiteHeader'
import SiteFooter from '@/app/components/SiteFooter'
import { BirthdayFields, BirthdayForm, CARD_CLASS, EMPTY_FORM, GOLD_BUTTON } from '@/app/components/BirthdayFields'

export default function BrotherBirthday() {
  const [form, setForm] = useState<BirthdayForm>(EMPTY_FORM)
  const [website, setWebsite] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      const response = await fetch('/api/birthdays', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, website }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        toast.error(result.error || 'Something went wrong. Please try again.')
        return
      }
      setSent(true)
      setForm(EMPTY_FORM)
    } catch {
      toast.error('Something went wrong. Please check your connection and try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#faf8f5] font-serif">
      <ToastContainer position="top-right" autoClose={6000} theme="light" />
      <SiteHeader />

      <main className="container mx-auto px-4 py-12">
        <h1 className="text-4xl md:text-5xl font-bold mb-6 text-black text-center">Share Your Birthday</h1>
        <OrnamentalDivider className="mb-8" />

        <div className="max-w-2xl mx-auto">
          <p className="text-lg text-gray-800 leading-relaxed mb-6">
            The Foundation&rsquo;s Trustees would like to recognize brothers on their birthdays. What you enter here
            goes only to the Trustees. It is not shown on the website or shared with anyone else. The birth year is
            optional.
          </p>

          {sent ? (
            <div role="status" className={`p-8 text-center ${CARD_CLASS}`}>
              <h2 className="text-2xl font-semibold text-[#b08d28] mb-3">Thank you, brother.</h2>
              <p className="text-lg text-gray-800 mb-6">Your birthday has been sent to the Trustees.</p>
              <Button type="button" onClick={() => setSent(false)} className={GOLD_BUTTON}>Send another</Button>
            </div>
          ) : (
            <form onSubmit={submit} className={`space-y-8 p-8 ${CARD_CLASS}`}>
              <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' }}>
                <label htmlFor="website">Website (leave this field empty)</label>
                <input type="text" id="website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
              </div>
              <BirthdayFields
                form={form}
                onChange={setForm}
                idPrefix="brother"
                emailRequired
                labels={{ full_name: 'Your full name', email: 'Your email', notes: 'Anything else the Trustees should know (optional)' }}
              />
              <div className="text-center">
                <Button type="submit" disabled={isSubmitting} className={`${GOLD_BUTTON} text-lg py-3 px-8`}>
                  {isSubmitting ? 'Sending...' : 'Send to the Trustees'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  )
}
