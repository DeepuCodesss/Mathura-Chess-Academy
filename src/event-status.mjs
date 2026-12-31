export function eventStatus(event, now = Date.now()) {
  if (event.status === 'draft') return { action: 'none', status: 'Not published' }
  if (event.status === 'cancelled') return { action: 'none', status: 'Event cancelled' }
  if (event.status === 'archived') return { action: 'none', status: 'Event archived' }
  if (event.status === 'closed') return { action: 'none', status: 'Registration closed' }
  if (now >= Date.parse(event.starts)) return { action: 'none', status: 'Event ended' }
  if (event.registrationDeadline && now >= Date.parse(event.registrationDeadline)) return { action: 'none', status: 'Registration closed' }
  if (event.status === 'open' && event.registrationUrl) {
    try {
      const form = new URL(event.registrationUrl)
      if (form.protocol === 'https:') return { action: 'form', status: 'Registration open', url: form.href }
    } catch { /* An invalid approval falls back to enquiry. */ }
  }
  return { action: 'enquiry', status: 'Registration not confirmed' }
}
