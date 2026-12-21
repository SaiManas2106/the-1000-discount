import { useEffect, useState } from 'react'

// Some screen readers announce the last updated node or an intermediate keystroke.
// Wait only for speech. The visible receipt, validation and downloads stay immediate.
export function ReadingStatus({ summary }: { summary: string }) {
  const [announcement, setAnnouncement] = useState(summary)
  useEffect(() => {
    if (summary === announcement) return
    const timer = window.setTimeout(() => setAnnouncement(summary), 250)
    return () => window.clearTimeout(timer)
  }, [summary, announcement])

  return <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">{announcement}</p>
}
