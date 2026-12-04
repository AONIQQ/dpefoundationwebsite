import { cookies } from 'next/headers'
import { issueToken as issue, verifyToken as verify } from '@/lib/signed-token'
import { ADMIN_COOKIE, verifyAdminToken } from '@/lib/admin-auth'
import { getSetting, setSetting } from '@/lib/trustee-store'

// Access control for the Trustees' private area (/trustees, /api/trustees/*).
//
// Trustees share one password. Unlike the committee password it is not an
// environment variable: the site administrator sets or changes it from the
// Trustees page while signed in to /admin, and only a PBKDF2 hash is stored
// (trustee_settings.password_hash). The hash is mixed into the session signing
// key, so changing the password signs every trustee out at once. A signed-in
// administrator can always use the Trustees area too.

export const TRUSTEE_COOKIE = 'trustee_session'
export const TRUSTEE_COOKIE_PATH = '/api/trustees'
export const TRUSTEE_SESSION_SECONDS = 4 * 60 * 60
export const MIN_PASSWORD = 10

const PURPOSE = 'trustees-v1'
const SETTING = 'password_hash'
const ITERATIONS = 210_000
const encoder = new TextEncoder()

const toHex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)))

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return toHex(bits)
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2-sha256$${ITERATIONS}$${toHex(salt)}$${await derive(password, salt, ITERATIONS)}`
}

async function passwordMatches(password: string, stored: string): Promise<boolean> {
  const [scheme, iter, saltHex, hashHex] = stored.split('$')
  if (scheme !== 'pbkdf2-sha256' || !/^\d+$/.test(iter) || !saltHex || !hashHex) return false
  const candidate = await derive(password, fromHex(saltHex), Number(iter))
  // Constant-time compare of equal-length hex strings.
  if (candidate.length !== hashHex.length) return false
  let diff = 0
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ hashHex.charCodeAt(i)
  return diff === 0
}

async function secrets(): Promise<string[] | null> {
  const signingSecret = process.env.SESSION_SIGNING_SECRET
  if (!signingSecret) return null
  const stored = await getSetting(SETTING)
  return stored ? [signingSecret, stored] : null
}

export async function trusteePasswordSet(): Promise<boolean> {
  return (await getSetting(SETTING)) !== null
}

export async function setTrusteePassword(password: string): Promise<void> {
  await setSetting(SETTING, await hashPassword(password))
}

export async function checkTrusteePassword(supplied: unknown): Promise<boolean> {
  if (typeof supplied !== 'string' || supplied.length === 0 || supplied.length > 500) return false
  const stored = await getSetting(SETTING)
  return stored ? passwordMatches(supplied, stored) : false
}

export async function issueTrusteeToken(): Promise<string> {
  const s = await secrets()
  if (!s) throw new Error('Trustee access is not configured')
  return issue(PURPOSE, s, TRUSTEE_SESSION_SECONDS)
}

export async function isAdmin(): Promise<boolean> {
  return verifyAdminToken(cookies().get(ADMIN_COOKIE)?.value)
}

export async function isTrusteeSession(): Promise<boolean> {
  const s = await secrets()
  return s ? verify(cookies().get(TRUSTEE_COOKIE)?.value, PURPOSE, s) : false
}

/** Route guard: a signed-in trustee, or the signed-in site administrator. */
export async function canViewTrusteeArea(): Promise<boolean> {
  return (await isAdmin()) || (await isTrusteeSession())
}
