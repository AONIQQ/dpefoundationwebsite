import type { Metadata } from 'next'

// Reached from a link the Trustees send to the brotherhood, not from site
// navigation or search.
export const metadata: Metadata = {
  title: 'Share Your Birthday | Delta Phi Epsilon Foundation',
  robots: { index: false, follow: false },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
