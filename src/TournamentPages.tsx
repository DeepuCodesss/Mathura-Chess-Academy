import { useEffect, useMemo, useRef, useState } from 'react'
import { CopyControl } from './CopyControl'
import { TournamentPlayers } from './TournamentPlayers'
import type { Tournament } from './academy'

const wrap = 'mx-auto w-full max-w-[calc(1280px+11vw)] px-5 md:px-[5.5vw]'
const button = 'inline-flex min-h-11 items-center justify-center rounded bg-gold px-5 py-2 font-bold text-ink hover:bg-gold/80 disabled:opacity-50'
const input = 'mt-1 min-h-11 w-full rounded border border-rule bg-paper px-3 py-2 text-base'
const fileInput = 'mt-1 block min-h-12 w-full cursor-pointer rounded border border-rule bg-paper px-3 py-2 text-sm transition hover:border-evergreen focus:outline-none focus:ring-2 focus:ring-evergreen/30 file:mr-3 file:cursor-pointer file:rounded file:border-0 file:bg-evergreen file:px-4 file:py-2 file:font-bold file:text-white'
type Player = { name: string; fideId?: string; aicfId?: string; sex?: string; title?: string; rating?: number | null; ratingKind?: string; club?: string; category?: string; group?: string; ratings?: {standard?:number|null;rapid?:number|null;blitz?:number|null;source?:string;asOf?:string}|null; rank?: number | null; points?: number | null; tieBreaks?: {name:string;value:string}[]; public?: boolean }
type PublicEventBundle = { event: Tournament; players: Player[] }
const eventBundleCache = new Map<string, PublicEventBundle>()
const eventBundleRequests = new Map<string, Promise<PublicEventBundle>>()
async function api(path: string, options: RequestInit = {}) {
  const response = await fetch(path, { ...options, headers: { 'content-type': 'application/json', ...options.headers } })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || `Request failed (${response.status}).`)
  return body
}
function fetchEventBundle(slug: string) {
  const pending = eventBundleRequests.get(slug)
  if (pending) return pending
  const request = api(`/api/events/${encodeURIComponent(slug)}`).then(body => {
    const bundle = { event: body.event as Tournament, players: (body.players || []) as Player[] }
    eventBundleCache.set(slug, bundle)
    return bundle
  }).finally(() => eventBundleRequests.delete(slug))
  eventBundleRequests.set(slug, request)
  return request
}
function prefetchEventBundle(slug: string) {
  if (!eventBundleCache.has(slug)) void fetchEventBundle(slug).catch(() => {})
}
const money = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n)
const date = (value: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(new Date(value))
const dt = (value?: string) => value ? new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value)) + ' IST' : ''
function status(event: Tournament) { return event.registrationOpen ? 'Entries open' : event.phase === 'ongoing' ? 'In progress' : event.phase === 'past' ? 'Completed' : event.phase === 'cancelled' ? 'Cancelled' : event.registrationMode === 'closed' ? 'Entries closed' : 'Coming soon' }
function useRefresh(slug: string) {
  const [event, setEvent] = useState<Tournament | null>(() => eventBundleCache.get(slug)?.event ?? null)
  const [players, setPlayers] = useState<Player[]>(() => eventBundleCache.get(slug)?.players ?? [])
  const [playersReady, setPlayersReady] = useState(() => eventBundleCache.has(slug))
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    const cached = eventBundleCache.get(slug)
    setEvent(cached?.event ?? null)
    setPlayers(cached?.players ?? [])
    setPlayersReady(Boolean(cached))
    const loadEvent = async () => {
      try {
        const bundle = await fetchEventBundle(slug)
        if (alive) { setEvent(bundle.event); setPlayers(bundle.players); setPlayersReady(true); setError('') }
      } catch (e) { if (alive) { setError((e as Error).message); setPlayersReady(true) } }
    }
    const loadPlayers = async () => {
      try {
        const bundle = await fetchEventBundle(slug)
        if (alive) { setEvent(bundle.event); setPlayers(current => JSON.stringify(current) === JSON.stringify(bundle.players) ? current : bundle.players); setPlayersReady(true); setError('') }
      } catch { /* Keep the last published roster visible during a temporary network issue. */ }
    }
    void loadEvent()
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void loadPlayers() }, 45000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [slug])
  return { event, players, playersReady, error, refresh: () => { void fetchEventBundle(slug).then(bundle => { setEvent(bundle.event); setPlayers(bundle.players); setPlayersReady(true) }).catch(() => {}) } }
}
function Card({ event }: { event: Tournament }) {
  const href = `/tournaments/${event.slug}`
  const actionHref = event.registrationMode === 'native' && event.registrationOpen ? `${href}#registration` : event.registrationMode === 'external' && event.registrationOpen ? event.registrationUrl : href
  const actionLabel = event.registrationMode === 'native' && event.registrationOpen ? `Register for ${money(event.fee)}` : event.registrationMode === 'external' && event.registrationOpen ? 'Register on event site' : 'View tournament'
  return <article className="min-w-0 border-t border-rule py-6 md:grid md:grid-cols-[1fr_auto] md:items-center md:gap-6">
    {event.bannerUrl && <a href={href} aria-label={`Open ${event.name}`} onPointerDown={() => prefetchEventBundle(event.slug)} onPointerEnter={() => prefetchEventBundle(event.slug)} onFocus={() => prefetchEventBundle(event.slug)} className="mb-4 block min-w-0 overflow-hidden rounded md:col-span-2"><img src={event.bannerUrl} alt={`${event.name} tournament banner`} width="1200" height="525" loading="lazy" decoding="async" className="aspect-[16/7] w-full object-cover" /></a>}
    <div className="min-w-0"><p className="text-sm font-bold uppercase tracking-wide text-terracotta">{status(event)}{event.listedCount ? ` · ${event.listedCount} players listed` : ''}</p><h2 className="mt-1 font-display text-2xl font-bold"><a className="hover:underline" onPointerDown={() => prefetchEventBundle(event.slug)} onPointerEnter={() => prefetchEventBundle(event.slug)} onFocus={() => prefetchEventBundle(event.slug)} href={href}>{event.name}</a></h2><p className="mt-1 text-muted">{date(event.starts)}{[event.venue, event.details?.city].filter(Boolean).join(' · ') ? ` · ${[event.venue, event.details?.city].filter(Boolean).join(' · ')}` : ''}</p><p className="mt-2 max-w-3xl text-muted">{event.occasion}</p><div className="mt-3 flex flex-wrap gap-2">{event.categories.map(category => <span key={category.name} className="rounded-full border border-rule px-3 py-1 text-sm">{category.name}: {category.ages.join(', ')}</span>)}</div></div>
    <div className="mt-4 flex min-w-0 flex-wrap items-center gap-3 md:mt-0 md:justify-end"><p className="font-display text-xl font-bold">{money(event.fee)} <span className="text-sm font-normal text-muted">per player</span></p><a className={button} href={actionHref || href} target={event.registrationMode === 'external' && event.registrationOpen ? '_blank' : undefined} rel={event.registrationMode === 'external' && event.registrationOpen ? 'noreferrer' : undefined}>{actionLabel}</a></div>
  </article>
}
export function TournamentIndex({ events }: { events: Tournament[] }) {
  const [filter, setFilter] = useState('all')
  const ordered = useMemo(() => [...events].sort((a, b) => {
    const order = (value?: string) => value === 'upcoming' ? 0 : value === 'ongoing' ? 1 : value === 'past' ? 2 : value === 'cancelled' ? 3 : 4
    return order(a.phase) - order(b.phase) || Date.parse(a.starts) - Date.parse(b.starts)
  }), [events])
  const featured = ordered.find(event => event.phase === 'upcoming' && event.registrationMode !== 'closed')
  useEffect(() => { if (featured) prefetchEventBundle(featured.slug) }, [featured?.slug])
  const filtered = ordered.filter(event => filter === 'all' || event.phase === filter)
  const remaining = filtered.filter(event => event.slug !== featured?.slug)
  return <div className={`${wrap} py-10 md:py-16`}>
    <p className="text-sm font-bold uppercase tracking-wide text-terracotta">Over the board in Mathura</p>
    <h1 className="mt-2 font-display text-4xl font-bold tracking-tight md:text-6xl">Tournaments</h1>
    <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">Find the next event, review categories and entry details, and follow confirmed players and results.</p>
    <div className="mt-8 flex flex-wrap gap-2" aria-label="Tournament filter">{[['all', 'All tournaments'], ['upcoming', 'Upcoming'], ['ongoing', 'Ongoing'], ['past', 'Past']].map(([value, label]) => <button key={value} onClick={() => setFilter(value)} aria-pressed={filter === value} className={`min-h-11 rounded-full border px-4 font-semibold ${filter === value ? 'border-evergreen bg-evergreen text-white' : 'border-rule hover:bg-surface'}`}>{label}</button>)}</div>
    {featured && filter !== 'past' && filter !== 'ongoing' && <section className="mt-6 rounded bg-night p-5 text-paper md:p-8">
      {featured.bannerUrl && <img src={featured.bannerUrl} alt={`${featured.name} tournament banner`} loading="eager" fetchPriority="high" decoding="async" className="mb-5 aspect-[16/7] max-h-80 w-full rounded object-cover" />}
      <p className="text-sm font-bold uppercase tracking-wide text-gold">Next tournament</p>
      <h2 className="mt-2 font-display text-3xl font-bold md:text-4xl"><a className="hover:underline" onPointerDown={() => prefetchEventBundle(featured.slug)} onPointerEnter={() => prefetchEventBundle(featured.slug)} onFocus={() => prefetchEventBundle(featured.slug)} href={`/tournaments/${featured.slug}`}>{featured.name}</a></h2>
      <p className="mt-2 text-mist">{date(featured.starts)}{[featured.venue, featured.details?.city].filter(Boolean).length ? ` · ${[featured.venue, featured.details?.city].filter(Boolean).join(' · ')}` : ''}</p>
      <p className="mt-3 text-mist">{featured.categories.map(category => `${category.name}: ${category.ages.join(', ')}`).join(' · ')}{featured.details?.timeControl ? ` · ${featured.details.timeControl}` : ''}</p>
      <p className="mt-3 font-semibold">{money(featured.fee)} per player{featured.listedCount ? ` · ${featured.listedCount} players listed` : ''}</p>
      <a href={`/tournaments/${featured.slug}${featured.registrationMode === 'native' && featured.registrationOpen ? '#registration' : ''}`} className={`${button} mt-5`}>{featured.registrationOpen ? `Register for ${money(featured.fee)}` : 'View tournament details'}</a>
    </section>}
    <div className="mt-5">{remaining.length ? remaining.map(event => <Card key={event.slug} event={event} />) : !featured || filter === 'past' || filter === 'ongoing' ? <p className="border-t border-rule py-8 text-muted">No tournaments in this view yet. Please check back for the next Mathura event.</p> : null}</div>
    <div className="mt-10 rounded bg-night p-6 text-paper md:p-8"><h2 className="font-display text-2xl font-bold">New to tournament chess?</h2><p className="mt-2 max-w-2xl text-mist">Check the age categories and reporting time before entering. If you are unsure which section fits, contact the organiser listed on the event page.</p></div>
  </div>
}
function ageAtCutoff(dateOfBirth: string, cutoff: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth)
  if (!match) return ''
  const [, yearText, monthText, dayText] = match
  const year = Number(yearText), month = Number(monthText), day = Number(dayText)
  const dob = new Date(Date.UTC(year, month - 1, day))
  if (dob.getUTCFullYear() !== year || dob.getUTCMonth() !== month - 1 || dob.getUTCDate() !== day) return ''
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(cutoff)).map(part => [part.type, part.value]))
  const cutoffYear = Number(parts.year), cutoffMonth = Number(parts.month), cutoffDay = Number(parts.day)
  if (dob.getTime() > Date.UTC(cutoffYear, cutoffMonth - 1, cutoffDay)) return ''
  return cutoffYear - year - (cutoffMonth < month || (cutoffMonth === month && cutoffDay < day) ? 1 : 0)
}
function ageGroupFor(age: number, categories: Tournament['categories']) {
  for (const category of categories) {
    const rule = category.ageRules?.find(item => (item.minAge == null || age >= item.minAge) && (item.maxAge == null || age <= item.maxAge))
    if (rule) return { categoryName: category.name, ageGroup: rule.label }
    if (category.ages.includes('Open')) return { categoryName: category.name, ageGroup: 'Open' }
  }
  return null
}
function Registration({ event, refresh }: { event: Tournament; refresh: () => void }) {
  const [form, setForm] = useState({ playerName: '', dateOfBirth: '', age: '', categoryName: '', ageGroup: '', phone: '', fideId: '', aicfId: '', address: '', sex: '', club: '', guardianApproved: false, publicOptIn: false, publicName: '', publicShowFide: false, publicShowClub: false })
  const [entry, setEntry] = useState<any>(null)
  const [utr, setUtr] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<'details' | 'review'>('details')
  const [paymentSubmitted, setPaymentSubmitted] = useState(false)
  const [fieldError, setFieldError] = useState('')
  const minor = form.age !== '' && Number(form.age) < 18
  const cutoff = event.eligibilityCutoff || event.starts
  const cutoffDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(cutoff))

  async function createEntry() {
    setBusy(true)
    setMessage('')
    try {
      const key = crypto.randomUUID()
      const bytes = crypto.getRandomValues(new Uint8Array(32))
      const token = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      const result = await api(`/api/events/${event.slug}/registrations`, { method: 'POST', body: JSON.stringify({ ...form, ageAtCutoff: Number(form.age), submissionKey: key, statusToken: token }) })
      setEntry({ ...result, statusLabel: result.message })
      refresh()
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  }
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (step === 'details') {
      if (!form.dateOfBirth) { setFieldError('Enter a date of birth to calculate the age group.'); return }
      if (form.age === '') { setFieldError(`Enter a valid date of birth on or before ${date(cutoff)}.`); return }
      if (!/^\+?91[6-9]\d{9}$/.test(form.phone.replace(/[\s()-]/g, '')) && !/^(?:0)?[6-9]\d{9}$/.test(form.phone.replace(/\D/g, ''))) { setFieldError('Enter a 10-digit Indian mobile number, with or without +91.'); return }
      if (!form.ageGroup) { setFieldError('This age does not match a configured tournament age group. Please contact the organiser.'); return }
      setFieldError(''); setStep('review'); return
    }
    void createEntry()
  }
  async function payment(e: React.FormEvent) {
    e.preventDefault()
    if (!entry) return
    setBusy(true)
    try {
      if (utr) {
        const result = await api(`/api/registration-status/${entry.statusToken}/payment`, { method: 'POST', body: JSON.stringify({ utr }) })
        if (result.warning) setMessage(result.warning)
      }
      if (proof) {
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
          reader.onerror = () => reject(Error('Could not read screenshot'))
          reader.readAsDataURL(proof)
        })
        await api(`/api/registration-status/${entry.statusToken}/proof`, { method: 'POST', body: JSON.stringify({ dataBase64, mimeType: proof.type }) })
      }
      setPaymentSubmitted(true)
      setMessage(old => old || 'Payment details submitted for organiser review. Save your private status link.')
    } catch (error) {
      setMessage((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (entry) return <section className="rounded border border-rule bg-white p-5 md:p-7">
    <h2 className="font-display text-2xl font-bold">Entry received</h2>
    <p className="mt-2">Reference <strong>{entry.reference}</strong> · {entry.statusLabel}</p>
    <p className="mt-2 text-muted">Keep this private status link to check your entry or correct payment details.</p>
    <a className="mt-3 inline-block font-semibold underline" href={`/registration-status/${entry.statusToken}`}>Open private entry status</a>
    {entry.eligibilityReview && <p className="mt-4 rounded bg-surface p-3">The organiser will review the age group and date of birth with your entry. You can complete payment now; the entry is not confirmed until the organiser approves it.</p>}
    {paymentSubmitted && <p className="mt-4 rounded bg-surface p-3">Payment under review. Do not make a second payment.</p>}
    {entry.payment && !paymentSubmitted && <>
      <div className="mt-5 grid gap-5 border-t border-rule pt-5 sm:grid-cols-[180px_1fr]">
        <img src={entry.payment.qrUrl} alt="Tournament UPI payment QR" className="w-full max-w-[180px] rounded border border-rule" />
        <div><h3 className="font-bold">Pay {money(entry.payment.amount)} to {entry.payment.payeeName}</h3><p className="mt-1">UPI ID: <strong>{entry.payment.upiId}</strong></p><div className="mt-3 flex flex-wrap gap-3"><a className="font-semibold underline" href={`upi://pay?pa=${encodeURIComponent(entry.payment.upiId)}&pn=${encodeURIComponent(entry.payment.payeeName)}&am=${entry.payment.amount}&cu=INR&tn=${encodeURIComponent(entry.reference)}`}>Open UPI app</a><button type="button" className="font-semibold underline" onClick={() => navigator.clipboard?.writeText(entry.payment.upiId)}>Copy UPI ID</button></div><p className="mt-2 text-sm text-muted">Verify the payee and amount in your UPI app before paying.</p></div>
      </div>
      <form onSubmit={payment} className="mt-5 grid gap-4 border-t border-rule pt-5">
        <label className="text-sm font-bold">UPI transaction reference (UTR)<input className={input} value={utr} onChange={e => setUtr(e.target.value)} autoComplete="off" maxLength={50} required /></label>
        <label className="text-sm font-bold">Payment screenshot<input required className={fileInput} type="file" accept="image/png,image/jpeg" onChange={e => setProof(e.target.files?.[0] || null)} /><span className="mt-1 block text-xs font-normal text-muted">Upload the receipt after paying. Stored privately for the organiser.</span></label>
        <button className={`${button} w-fit`} disabled={busy || !utr || !proof}>Submit payment details</button>
      </form>
    </>}
    {message && <p role="status" className="mt-3 font-semibold">{message}</p>}
  </section>

  if (step === 'review') return <section className="rounded border border-rule bg-white p-5 md:p-7">
    <h2 className="font-display text-2xl font-bold">Review your entry</h2>
    <p className="mt-1 text-muted">Check the details and fee before submitting. Use Edit to return to the form.</p>
    <dl className="mt-4 divide-y divide-rule border-y border-rule">{[['Player', form.playerName], ['Date of birth', form.dateOfBirth], ['Category', `${form.categoryName} · ${form.ageGroup}`], ['Age at eligibility cutoff', form.age], ['Mobile', form.phone], ['FIDE ID', form.fideId || 'Not supplied'], ['AICF ID', form.aicfId || 'Not supplied'], ['Sex', form.sex || 'Not supplied'], ['School or Club', form.club || 'Not supplied'], ['Address', form.address || 'Not supplied'], ['Event', event.name], ['Date', date(event.starts)], ['Entry fee', money(event.fee)]].map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 py-3 text-sm"><dt className="text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>
    <div className="mt-5 flex flex-wrap gap-3"><button type="button" className={button} onClick={() => setStep('details')}>Edit details</button><button type="button" className="min-h-11 rounded border border-evergreen px-4 font-bold" disabled={busy} onClick={() => void createEntry()}>{busy ? 'Submitting…' : 'Confirm and submit entry'}</button></div>
    {message && <p role="alert" className="mt-3 font-semibold text-terracotta">{message}</p>}
  </section>

  return <form id="registration" onSubmit={submit} className="scroll-mt-24 rounded border border-rule bg-white p-5 md:p-7">
    <h2 id="registration-heading" tabIndex={-1} className="font-display text-2xl font-bold">Enter this tournament</h2>
    <p className="mt-1 text-muted">{money(event.fee)} entry fee{event.capacity != null ? ` · ${event.spotsRemaining} places remaining` : ''}. Date of birth, mobile, address and payment details stay private to the organiser.</p>
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-bold">Player name<input required minLength={2} className={input} value={form.playerName} onChange={e => setForm(current => ({ ...current, playerName: e.target.value }))} /></label>
      <label className="text-sm font-bold">Date of birth<input required aria-describedby="dob-help" type="date" min="1900-01-01" max={cutoffDate} className={input} value={form.dateOfBirth} onChange={e => { const dateOfBirth = e.target.value; const age = ageAtCutoff(dateOfBirth, cutoff); const match = age === '' ? null : ageGroupFor(age, event.categories); setFieldError(''); setForm(current => ({ ...current, dateOfBirth, age: age === '' ? '' : String(age), categoryName: match?.categoryName || '', ageGroup: match?.ageGroup || '', guardianApproved: age !== '' && age < 18 ? current.guardianApproved : false })) }} /><span id="dob-help" className="mt-1 block text-xs font-normal text-muted">Age is calculated on {date(cutoff)} (the event age cutoff).</span></label>
      <label className="text-sm font-bold">Age at eligibility cutoff<input readOnly className={`${input} read-only:bg-surface`} value={form.age || 'Enter date of birth'} /></label>
      <label className="text-sm font-bold">Automatically selected category and age group<input readOnly required className={`${input} read-only:bg-surface`} value={form.ageGroup ? `${form.categoryName} · ${form.ageGroup}` : form.dateOfBirth ? 'No configured age group matches this age' : 'Enter date of birth first'} /></label>
      <label className="text-sm font-bold">Parent or guardian mobile for a minor; player mobile for an adult<input required type="tel" autoComplete="tel" className={input} value={form.phone} onChange={e => setForm(current => ({ ...current, phone: e.target.value }))} /></label>
      <label className="text-sm font-bold">FIDE ID (optional)<input className={input} value={form.fideId} onChange={e => setForm(current => ({ ...current, fideId: e.target.value }))} /></label>
      <label className="text-sm font-bold">AICF ID (optional)<input className={input} value={form.aicfId} onChange={e => setForm(current => ({ ...current, aicfId: e.target.value }))} /></label>
      <label className="text-sm font-bold">School or Club (optional)<input maxLength={120} autoComplete="organization" className={input} value={form.club} onChange={e => setForm(current => ({ ...current, club: e.target.value }))} /><span className="mt-1 block text-xs font-normal text-muted">Only the organiser can see this field.</span></label>
      <label className="text-sm font-bold">Sex (optional)<select className={input} value={form.sex} onChange={e => setForm(current => ({ ...current, sex: e.target.value }))}><option value="">Choose if you want</option><option value="male">Male</option><option value="female">Female</option><option value="prefer not to say">Prefer not to say</option></select></label>
      <label className="text-sm font-bold sm:col-span-2">Address (private)<textarea className={input} rows={2} value={form.address} onChange={e => setForm(current => ({ ...current, address: e.target.value }))} /></label>
    </div>
    {fieldError && <p role="alert" className="mt-3 text-sm font-semibold text-terracotta">{fieldError}</p>}
    {minor && <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm"><input required type="checkbox" checked={form.guardianApproved} onChange={e => setForm(current => ({ ...current, guardianApproved: e.target.checked }))} />Parent or guardian approves this entry.</label>}
    <fieldset className="mt-5 border-t border-rule pt-4"><legend className="font-bold">Public player list (optional)</legend><p className="mt-2 text-sm text-muted">If you opt in, your chosen name, age group, and any FIDE ID, AICF ID or sex you provide will appear publicly after the organiser confirms your payment. Phone, date of birth, address and payment details remain private.</p><label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm"><input type="checkbox" checked={form.publicOptIn} onChange={e => setForm(current => ({ ...current, publicOptIn: e.target.checked, publicName: e.target.checked ? current.publicName : '' }))} />I agree to show the player details listed above.</label>{form.publicOptIn && <label className="mt-2 block text-sm font-bold">Public display name<input required minLength={2} className={input} value={form.publicName || form.playerName} onChange={e => setForm(current => ({ ...current, publicName: e.target.value }))} /></label>}</fieldset>
    <label className="mt-5 flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm"><input required type="checkbox" />I confirm these details are accurate and agree to the event rules.{event.brochureUrl && <a className="ml-1 font-semibold underline" href={event.brochureUrl} target="_blank" rel="noreferrer">Read the brochure</a>}</label>
    <button className={`${button} mt-5`} disabled={busy || !event.registrationOpen}>{busy ? 'Submitting…' : 'Review entry'}</button>
    {message && <p role="alert" className="mt-3 font-semibold text-terracotta">{message}</p>}
  </form>
}
function EventDetail({ event, players, playersReady, refresh, error, eventReady }: { event: Tournament; players: Player[]; playersReady: boolean; refresh: () => void; error: string; eventReady: boolean }) {
  const [tab, setTab] = useState<'players' | 'results'>('players')
  const full = event.capacity != null && event.spotsRemaining === 0
  const registerHref = event.registrationMode === 'native' && event.registrationOpen && !full
    ? '#registration'
    : event.registrationMode === 'external' && event.registrationOpen
      ? event.registrationUrl
      : event.registrationMode === 'enquiry' && event.contact
        ? '#organiser-contact'
        : ''
  const registerLabel = event.registrationMode === 'enquiry' ? 'Ask organiser' : event.registrationMode === 'external' ? 'Register on event site' : 'Register'
  const listedCount = Math.max(event.listedCount || 0, players.length)
  const locationParts = [event.venue, event.details?.city].filter(Boolean)
  const reporting = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date(event.starts))
  const primaryAction = !eventReady
    ? <span role={error ? 'alert' : 'status'} className="inline-flex min-h-11 items-center justify-center rounded bg-paper/10 px-4 text-sm font-semibold text-mist">{error ? 'Event status unavailable' : 'Checking registration status?'}</span>
    : registerHref
    ? <a href={registerHref} target={event.registrationMode === 'external' ? '_blank' : undefined} rel={event.registrationMode === 'external' ? 'noreferrer' : undefined} className={button}>{registerLabel}{event.registrationMode !== 'enquiry' ? ` for ${money(event.fee)}` : ''}</a>
    : <span aria-disabled="true" className="inline-flex min-h-11 items-center justify-center rounded bg-paper/10 px-4 text-sm font-semibold text-mist">{full ? 'Entries full' : event.phase === 'cancelled' ? 'Event cancelled' : event.phase === 'past' ? 'Event completed' : 'Registration closed'}</span>

  return <div className={`${wrap} py-8 md:py-12`}>
    <a href="/tournaments" className="inline-flex min-h-11 items-center rounded px-2 font-semibold underline underline-offset-4">Back to tournaments</a>
    <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <aside className="order-last h-fit rounded border border-rule bg-night p-5 text-paper lg:sticky lg:top-5" aria-label="Tournament options">
        <h2 className="font-display text-lg font-bold">Tournament options</h2>
        <div className="mt-4 grid gap-3">
          {event.brochureUrl
            ? <a href={event.brochureUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded border border-paper/40 px-4 font-semibold hover:bg-white/10">Brochure PDF</a>
            : <span aria-disabled="true" className="inline-flex min-h-11 items-center justify-center rounded border border-paper/20 px-4 text-sm text-mist">Brochure unavailable</span>}
          {primaryAction}
        </div>
        <p className="mt-5 font-display text-3xl font-bold text-gold">{money(event.fee)}</p>
        <p className="mt-1 text-sm text-mist">Entry fee per player</p>
        {event.registrationDeadline && <p className="mt-4 border-t border-white/20 pt-4 text-sm">Entries close {dt(event.registrationDeadline)}.</p>}
        {event.contact && <p className="mt-4 text-xs text-mist">Organiser contact: {event.contact}</p>}
      </aside>

      <section aria-labelledby="tournament-title" className="order-first min-w-0">
        <p className="text-sm font-bold uppercase tracking-wide text-terracotta">{full ? 'Entries full' : status(event)}{listedCount ? ` · ${listedCount} players listed` : ''}</p>
        <h1 id="tournament-title" className="mt-2 max-w-[20ch] font-display text-4xl font-bold tracking-tight md:text-6xl">{event.name}</h1>
        <p className="mt-3 text-xl">{date(event.starts)}</p>
        <div className="mt-4 rounded border border-rule bg-white p-4 lg:hidden">
          <dl className="grid grid-cols-2 gap-3 text-sm"><Info label="Reporting time">{reporting} IST</Info><Info label="Entry fee">{money(event.fee)} per player</Info>{locationParts.length > 0 && <Info label="Venue">{locationParts.join(', ')}</Info>}{event.registrationDeadline && <Info label="Entries close">{dt(event.registrationDeadline)}</Info>}</dl>
          <div className="mt-4 flex flex-wrap items-center gap-3">{primaryAction}{event.brochureUrl && <a className="inline-flex min-h-11 items-center px-2 font-semibold underline" href={event.brochureUrl} target="_blank" rel="noreferrer">Brochure</a>}{event.directionsUrl && <a className="inline-flex min-h-11 items-center px-2 font-semibold underline" href={event.directionsUrl} target="_blank" rel="noreferrer">Directions</a>}</div>
        </div>
        {event.bannerUrl && <img src={event.bannerUrl} alt={`${event.name} banner`} width="1200" height="525" loading="eager" fetchPriority="high" decoding="async" className="mt-4 aspect-[16/7] max-h-[15rem] w-full rounded border border-rule object-cover object-center sm:max-h-[22rem] lg:mt-5 lg:max-h-[26rem]" />}
        {locationParts.length > 0 && <p className="mt-4 text-muted">{locationParts.join(' · ')}{event.directionsUrl && <> · <a className="font-semibold underline underline-offset-4" href={event.directionsUrl} target="_blank" rel="noreferrer">Directions</a></>}</p>}
        {event.occasion && <p className="mt-5 max-w-3xl leading-relaxed text-muted">{event.occasion}</p>}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-rule py-5 sm:grid-cols-2">
          <Info label="Reporting time">{reporting} IST</Info>
          {event.details?.firstRoundAt && <Info label="First round">{dt(event.details.firstRoundAt)}</Info>}
          {event.registrationDeadline && <Info label="Registration deadline">{dt(event.registrationDeadline)}</Info>}
          {event.details?.format && <Info label="Format">{event.details.format}</Info>}
          {event.details?.rounds && <Info label="Rounds">{event.details.rounds}</Info>}
          {event.details?.timeControl && <Info label="Time control">{event.details.timeControl}</Info>}
          {event.eligibilityCutoff && <Info label="Age eligibility date">{date(event.eligibilityCutoff)}</Info>}
        </dl>
        <div className="mt-3"><CopyControl value={`${location.origin}/tournaments/${event.slug}`} label="Copy event link" kind="Event link" /></div>
        <section className="mt-7">
          <h2 className="font-display text-2xl font-bold">Categories</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {event.categories.map(category => <div key={category.name} className="rounded border border-rule p-4"><h3 className="font-bold">{category.name}</h3><p className="mt-1 text-muted">{category.ages.join(', ')}</p>{category.ageRules?.map(rule => <p key={rule.label} className="mt-2 text-sm">{rule.label}{rule.minAge != null && rule.maxAge != null ? ` · ages ${rule.minAge}–${rule.maxAge}` : rule.minAge != null ? ` · ages ${rule.minAge}+` : rule.maxAge != null ? ` · up to age ${rule.maxAge}` : ''}</p>)}</div>)}
          </div>
        </section>
        {event.details?.eligibilityRules && <TextSection title="Eligibility">{event.details.eligibilityRules}</TextSection>}
        {event.details?.prizes && <TextSection title="Prizes">{event.details.prizes}</TextSection>}
        {event.details?.rules && <TextSection id="tournament-rules" title="Rules and event information">{event.details.rules}</TextSection>}
        {event.registrationMode === 'enquiry' && event.contact && <section id="organiser-contact" className="mt-7 scroll-mt-6 rounded border border-rule bg-white p-5"><h2 className="font-display text-xl font-bold">Ask the organiser</h2><p className="mt-2 text-muted">Contact the organiser for information about this tournament.</p><p className="mt-3 font-semibold">{event.contact}</p></section>}
        {eventReady && event.registrationMode === 'native' && event.registrationOpen && !full && <div className="mt-8"><Registration event={event} refresh={refresh} /></div>}
        <div className="mt-10 border-t border-rule pt-5">
          <div className="flex gap-2">
            <button aria-pressed={tab === 'players'} className={`min-h-11 px-4 font-bold ${tab === 'players' ? 'border-b-2 border-evergreen' : ''}`} onClick={() => setTab('players')}>{eventReady ? `Players listed (${listedCount})` : 'Players'}</button>
            <button aria-pressed={tab === 'results'} className={`min-h-11 px-4 font-bold ${tab === 'results' ? 'border-b-2 border-evergreen' : ''}`} onClick={() => setTab('results')}>Results</button>
          </div>
          {tab === 'players' ? <TournamentPlayers players={players} loading={!playersReady} error={error} /> : <Results event={event} />}
        </div>
      </section>
    </div>
  </div>
}
function Info({label,children}:{label:string;children:React.ReactNode}){return <div className="min-w-0"><dt className="text-xs font-bold uppercase tracking-wide text-terracotta">{label}</dt><dd className="mt-1 break-words">{children}</dd></div>}
function TextSection({id,title,children}:{id?:string;title:string;children:string}){return <section id={id} className="mt-6 scroll-mt-24"><h2 className="font-display text-xl font-bold">{title}</h2><p className="mt-2 whitespace-pre-line leading-relaxed text-muted">{children}</p></section>}
function ratingText(player:Player){if(player.rating!=null){const kind=player.ratingKind==='standard'||player.ratingKind==='classical'?'Standard · source-reported':player.ratingKind==='rapid'?'Rapid · source-reported':player.ratingKind==='blitz'?'Blitz · source-reported':player.ratingKind==='online-unknown'?'Online · Chess.com':player.ratingKind||'Source-reported';return `${player.rating} · ${kind}`}const values=[['Standard',player.ratings?.standard],['Rapid',player.ratings?.rapid],['Blitz',player.ratings?.blitz]].filter(([,value])=>value!=null).map(([label,value])=>`${value} ${label}`);return values.length?`${values.join(' · ')}${player.ratings?.source?` · ${player.ratings.source}`:''}`:'Unrated / unknown'}
function Players({ players, loading }: { players: Player[]; loading: boolean }) {
  const [search, setSearch] = useState('')
  const filtered = players.filter(player => `${player.name} ${player.group || player.category || ''} ${player.club || ''}`.toLowerCase().includes(search.toLowerCase()))
  return <div className="mt-4">
    <label className="block max-w-sm text-sm font-bold">Find a player<input className={input} value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, category or club" /></label>
    <div className="mt-4 overflow-hidden rounded-lg border border-rule bg-white shadow-sm"><div className="overflow-x-auto"><table className="w-full min-w-[980px] border-collapse text-left text-sm">
      <thead className="bg-ink text-white"><tr><th className="px-4 py-3">Rank</th><th className="px-4 py-3">Player</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Sex</th><th className="px-4 py-3">FIDE ID</th><th className="px-4 py-3">AICF ID</th><th className="px-4 py-3">Rating</th><th className="px-4 py-3">Points / tie-breaks</th><th className="px-4 py-3">Club</th></tr></thead>
      <tbody>{filtered.map((player, index) => <tr key={`${player.name}-${index}`} className="border-b border-rule odd:bg-white even:bg-paper/70 hover:bg-gold/10"><td className="px-4 py-3 font-bold tabular-nums">{player.rank ?? '—'}</td><td className="px-4 py-3 font-semibold">{player.name}{player.title ? <span className="ml-1 text-xs font-bold text-terracotta">{player.title}</span> : null}</td><td className="px-4 py-3">{player.category || player.group || '—'}</td><td className="px-4 py-3 capitalize">{player.sex || '—'}</td><td className="px-4 py-3 tabular-nums">{player.fideId || '—'}</td><td className="px-4 py-3 tabular-nums">{player.aicfId || '—'}</td><td className="px-4 py-3">{ratingText(player)}</td><td className="px-4 py-3">{player.points ?? '—'}{player.tieBreaks?.length ? <span className="mt-1 block text-xs text-muted">{player.tieBreaks.map(item=>`${item.name}: ${item.value}`).join(' · ')}</span> : null}</td><td className="px-4 py-3">{player.club || '—'}</td></tr>)}</tbody>
    </table></div>{!filtered.length && <p role={loading ? 'status' : undefined} className="py-6 text-center text-muted">{search ? 'No matching player.' : loading ? 'Loading the player list…' : 'The organiser has not published a player list yet.'}</p>}</div>
  </div>
}
function Results({ event }: { event: Tournament }) {
  const [group, setGroup] = useState('')
  const [round, setRound] = useState(0)
  const [data, setData] = useState<any>(null)
  useEffect(() => {
    let active = true
    const query = new URLSearchParams()
    if (group) query.set('group', group)
    if (round) query.set('round', String(round))
    void api(`/api/events/${event.slug}/results?${query}`).then(value => {
      if (!active) return
      setData(value)
      if (!group && value.selectedGroup) setGroup(value.selectedGroup)
      if (!round && value.selectedRound) setRound(value.selectedRound)
    }).catch(() => { if (active) setData({ error: true }) })
    return () => { active = false }
  }, [event.slug, group, round])
  const sources = [...(event.results?.sources || []),
    ...(event.resultsAUrl ? [{ groupName: 'Category A', url: event.resultsAUrl, provider: 'chess-results' }] : []),
    ...(event.resultsBUrl ? [{ groupName: 'Category B', url: event.resultsBUrl, provider: 'chess-results' }] : []),
  ].filter((source, index, all) => all.findIndex(item => item.url === source.url) === index)
  const realStandings = (data?.standings || []).some((row: any) => row.points != null || row.tieBreaks?.length)
  return <div className="mt-4">
    {sources.length > 0 && <div className="grid gap-3 sm:grid-cols-2">{sources.map((source, index) => <a key={`${source.groupName}-${index}`} href={source.url} target="_blank" rel="noreferrer" className="block rounded border border-rule bg-white p-4 font-semibold hover:bg-surface">{source.groupName} official Chess-Results page<span className="mt-1 block text-sm font-normal text-muted">Starting list and official event page ?</span></a>)}</div>}
    {data?.groups?.length > 0 && <div className="mt-5">
      <div className="flex flex-wrap gap-3">{data.groups.length > 1 && <label className="text-sm font-bold">Section<select className={input} value={data.selectedGroup} onChange={e => { setGroup(e.target.value); setRound(0) }}>{data.groups.map((item: string) => <option key={item}>{item}</option>)}</select></label>}{data.rounds?.length > 0 && <label className="text-sm font-bold">Round<select className={input} value={data.selectedRound} onChange={e => setRound(Number(e.target.value))}>{data.rounds.map((item: number) => <option key={item} value={item}>{item}</option>)}</select></label>}</div>
      {realStandings && <><h3 className="mt-5 font-display text-xl font-bold">Standings</h3><TableResults rows={data.standings.filter((row: any) => row.points != null || row.tieBreaks?.length)} /></>}
      {data.pairings?.length > 0 && <><h3 className="mt-5 font-display text-xl font-bold">Pairings ? round {data.selectedRound}</h3><div className="mt-2 space-y-1">{data.pairings.map((pair: any, index: number) => <p key={index} className="border-b border-rule py-2 text-sm">Board {pair.board || index + 1} ? {pair.white} ? {pair.black} ? <strong>{pair.result || 'Pending'}</strong></p>)}</div></>}
    </div>}
    {!realStandings && !data?.pairings?.length && <p className="mt-4 rounded border border-rule bg-white p-4 text-muted">{data?.error ? 'Results could not be loaded right now. Please try again.' : 'Starting lists are not final results. Results will appear after play begins.'}</p>}
  </div>
}
function TableResults({rows}:{rows:any[]}){return <div className="mt-2 overflow-x-auto"><table className="w-full border-collapse text-left text-sm"><thead><tr className="border-b border-rule text-muted"><th className="py-2 pr-3">Rank</th><th className="py-2 pr-3">Player</th><th className="py-2">Points</th></tr></thead><tbody>{rows.map((row,i)=><tr key={`${row.name}-${i}`} className="border-b border-rule"><td className="py-2 pr-3">{row.rank||'—'}</td><td className="py-2 pr-3">{row.name}{row.fideId?` · FIDE ${row.fideId}`:''}</td><td>{row.points??'—'}</td></tr>)}</tbody></table></div>}
export function TournamentRoute({ slug, events }: { slug: string; events: Tournament[] }) {
  const {event: live,players,playersReady,error,refresh }=useRefresh(slug); const event=live||events.find(item=>item.slug===slug)
  const handledRegistrationJump = useRef('')
  useEffect(() => {
    const target = `${slug}#registration`
    if (location.hash !== '#registration' || !event?.registrationOpen || event.registrationMode !== 'native' || handledRegistrationJump.current === target) return
    handledRegistrationJump.current = target
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById('registration')
      if (!section) return
      section.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
      document.getElementById('registration-heading')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [slug, event?.registrationMode, event?.registrationOpen])
  return event?<EventDetail event={event} players={players} playersReady={playersReady} refresh={refresh} error={error} eventReady={Boolean(live)}/>:<div className={`${wrap} py-16`}><h1 className="font-display text-3xl font-bold">Tournament unavailable</h1><p className="mt-2 text-muted">{error||'This event is not published.'}</p><a className="mt-4 inline-block font-bold underline" href="/tournaments">See all tournaments</a></div>
}
export function RegistrationStatus({ token }: { token: string }) {
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState('')
  const [utr, setUtr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { void api(`/api/registration-status/${token}`).then(setData).catch(error => setError((error as Error).message)) }, [token])
  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try { setData(await api(`/api/registration-status/${token}/payment`, { method: 'POST', body: JSON.stringify({ utr }) })); setUtr('') }
    catch (error) { setError((error as Error).message) }
    finally { setBusy(false) }
  }
  return <div className={`${wrap} py-12`}><p className="text-sm font-bold uppercase text-terracotta">Private entry status</p><h1 className="mt-2 font-display text-4xl font-bold">Your tournament entry</h1>
    {data ? <div className="mt-6 max-w-xl rounded border border-rule p-5">
      <p>Reference <strong>{data.reference}</strong></p><p className="mt-2">Status: <strong>{data.statusLabel}</strong></p><p className="mt-2">{data.message || 'The organiser will update this private status after reviewing your entry.'}</p>{data.event && <p className="mt-3 text-muted">{data.event.name}</p>}
      {data.registration && <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-rule pt-4 text-sm"><dt>Player</dt><dd>{data.registration.playerName}</dd><dt>Date of birth</dt><dd>{data.registration.dateOfBirth || '—'}</dd><dt>Age group</dt><dd>{data.registration.ageGroup}</dd><dt>Mobile</dt><dd>{data.registration.phone}</dd><dt>FIDE ID</dt><dd>{data.registration.fideId || '—'}</dd><dt>AICF ID</dt><dd>{data.registration.aicfId || '—'}</dd><dt>Sex</dt><dd>{data.registration.sex || '—'}</dd><dt>Address</dt><dd>{data.registration.address || '—'}</dd></dl>}
      {data.status === 'correction-requested' && <form onSubmit={send} className="mt-5 border-t border-rule pt-4"><label className="text-sm font-bold">Corrected UPI transaction reference<input className={input} value={utr} onChange={e => setUtr(e.target.value)} required maxLength={50} /></label><button className={`${button} mt-3`} disabled={busy}>{busy ? 'Submitting…' : 'Send corrected reference'}</button></form>}
    </div> : <p role="status" className="mt-5 text-muted">{error || 'Loading private status…'}</p>}
    {error && data && <p role="alert" className="mt-3 font-semibold text-terracotta">{error}</p>}<p className="mt-5 text-xs text-muted">Anyone with this private link can view its entry status. Do not share it publicly.</p>
  </div>
}
