export const academy = 'Mathura Chess Academy'
export const email = 'mathurachessassociation@gmail.com'
export const emailHref = `mailto:${email}`
export const maps = 'https://maps.app.goo.gl/m34EtWUkxH1mXCHe8?g_st=aw'
export const area = 'Mahavidhya Colony'
export const address = ['Radha Rani Guest House', `C-91, ${area}`, 'Mathura, Uttar Pradesh 281003'] as const
export const schedule = {
  days: 'Monday to Thursday',
  daysShort: 'Mon–Thu',
  window: 'Two batches between 4 and 6 pm',
  fee: '₹2,500',
  monthlyIncludes: 'Regular coaching and weekend practice sessions.',
  practiceDays: 'Friday to Sunday',
  weekendDetails: 'Friday to Sunday is for practice sessions and occasional academy tournaments. There are no regular coaching classes on weekends.',
  tournamentBenefitTitle: 'Free entry to weekend academy tournaments',
  enrolledTournamentBenefit: 'Enrolled students pay no entry fee for the academy’s internal weekend tournaments. Special events may have a separate fee.',
}
export const levels = [
  { name: 'New to chess', note: 'Can a rook turn a corner on one move? Try tracing all the squares it can reach in a straight line.', draft: 'Hello Mathura Chess Academy, I’d like to enquire about admission. My child is new to chess.' },
  { name: 'Plays at home', note: 'Try spotting a loose piece. If you move your knight, what will it stop protecting?', draft: 'Hello Mathura Chess Academy, I’d like to enquire about admission. My child plays chess at home.' },
  { name: 'Plays tournaments', note: 'Think of a game you lost. Which move first gave your opponent a chance, and what else could you have played?', draft: 'Hello Mathura Chess Academy, I’d like to enquire about admission. My child plays in tournaments.' },
  { name: 'Not sure', note: 'Tell the academy what your child already enjoys about chess. The coaching team can help you choose where to start.', draft: 'Hello Mathura Chess Academy, I’d like to enquire about admission. I’m not sure which level would suit my child.' },
] as const
export type Level = '' | (typeof levels)[number]['name']
export const routes = [
  ['About', '/about'], ['Classes & fees', '/classes'], ['Coaches', '/coaches'], ['Practice', '/practice'], ['Tournaments', '/tournaments'], ['Visit us', '/visit'],
] as const

type ApprovedAffiliation = { wording: string; emblem?: { src: string; alt: string; permissionConfirmed: boolean } }
// Store only the owner-approved public statement here. Unconfirmed affiliations are not rendered.
export const affiliation: ApprovedAffiliation | null = { wording: 'Affiliated with Mathura Chess Association' }

export const training = [
  { name: 'Beginner fundamentals', description: 'Learn how the pieces move, recognise check and checkmate, and finish your first games over the board.' },
  { name: 'Intermediate tactics & strategy', description: 'Spot tactical patterns, build a plan from the position, and use game review to see where your decisions made a difference.' },
  { name: 'Tournament preparation', description: 'Practise playing with a clock, making decisions under time pressure, and reviewing your games afterward.' },
] as const
export const defaultDraft = 'Hello Mathura Chess Academy, I’d like to enquire about admission.'
export const visitDraft = 'Hello Mathura Chess Academy, I’d like to arrange a visit and learn about admission.'
export const tournamentDraft = 'Hello Mathura Chess Academy, I’d like information about tournament registration.'
export const whatsapp = (draft: string) => `https://wa.me/919634191983?text=${encodeURIComponent(draft)}`

export type Tournament = {
  id?: number
  slug: string
  name: string
  occasion: string
  starts: string
  venue?: string
  directionsUrl?: string
  registrationDeadline?: string
  categories: { name: string; ages: string[]; minAge?: number | null; maxAge?: number | null; ageRules?: { label: string; minAge?: number | null; maxAge?: number | null }[] }[]
  fee: number
  status: 'draft' | 'published' | 'open' | 'closed' | 'cancelled' | 'archived'
  registrationUrl?: string
  contact?: string
  brochureUrl?: string
  bannerUrl?: string
  resultsAUrl?: string
  resultsBUrl?: string
  registrationMode?: 'native' | 'external' | 'enquiry' | 'closed'
  registrationOpen?: boolean
  confirmedCount?: number
  listedCount?: number
  spotsRemaining?: number | null
  phase?: 'upcoming' | 'ongoing' | 'past' | 'cancelled'
  eligibilityCutoff?: string
  capacity?: number | null
  details?: { city?: string; format?: string; rounds?: number | null; timeControl?: string; firstRoundAt?: string; ends?: string; eligibilityRules?: string; prizes?: string; rules?: string; organiserContact?: string }
  payment?: { payeeName: string; upiId: string; qrUrl: string } | null
  results?: { sources?: { groupName: string; url: string; provider?: string; last_success_at?: string }[]; lastUpdated?: string; standingsAvailable?: boolean }
}
// A local development build can show the preview form; public builds never ship its controls.
export const privatePreview = import.meta.env.DEV
export const seedEvents = eventRecords as Tournament[]
export const events = seedEvents
export const eventPath = (event: Tournament) => `/tournaments/${event.slug}`
export const eventDate = (date: string) => new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'Asia/Kolkata' }).format(new Date(date))
export const reportingTime = (date: string) => `${new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).format(new Date(date))} IST`
export const feeAmount = (event: Tournament) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(event.fee)
export const eventStatus = (event: Tournament, now = Date.now()) => sharedEventStatus(event, now)
import { eventStatus as sharedEventStatus } from './event-status.mjs'
import eventRecords from './events.json'

