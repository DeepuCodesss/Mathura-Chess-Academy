export const academy = 'Mathura Chess Academy'
export const phone = '+91 96341 91983'
export const tel = 'tel:+919634191983'
export const maps = 'https://maps.app.goo.gl/m34EtWUkxH1mXCHe8?g_st=aw'
export const area = 'Mahavidhya Colony'
export const address = ['Radha Rani Guest House', `C-91, ${area}`, 'Mathura, Uttar Pradesh 281003'] as const
export const schedule = { days: 'Monday to Thursday', daysShort: 'Monâ€“Thu', window: 'Two batches between 4 and 6 pm', fee: 'â‚¹2,500' }
export const levels = [
  { name: 'New to chess', note: 'Can a rook turn a corner on one move? Try tracing all the squares it can reach in a straight line.', draft: 'Hi Arjun, my child is new to chess. Which batch would you suggest, and when could we visit?' },
  { name: 'Plays at home', note: 'Try spotting a loose piece. If you move your knight, what will it stop protecting?', draft: 'Hi Arjun, my child plays chess at home. Which batch would you suggest, and what time does it start? Could we visit the academy?' },
  { name: 'Plays tournaments', note: 'Think of a game you lost. Which move first gave your opponent a chance, and what else could you have played?', draft: 'Hi Arjun, my child plays in chess tournaments. Which batch would you suggest, and when could we visit?' },
  { name: 'Not sure', note: 'Tell Arjun what your child already enjoys about chess. He can help you decide where to start.', draft: 'Hi Arjun, Iâ€™m not sure which chess batch would suit my child. Could we arrange a visit and talk through the options?' },
] as const
export type Level = '' | (typeof levels)[number]['name']
export const coaches = [
  { name: 'Shiva Gautam', role: 'Chess coach', photo: '02-Shiva-portrait.jpg', width: 1102, height: 1427, fide: '25174304', link: 'FIDE Rapid 1798 Â· Dec 2026', bio: 'Shiva teaches in Hindi and English. He helps players spot tactics and review the moves they made in their own games.' },
  { name: 'Arjun Arora', role: 'Coach & admissions', photo: '03-Arjun-portrait.jpg', width: 1136, height: 1385, fide: '531092837', link: 'FIDE profile Â· 531092837', bio: 'Arjun helps families choose a batch and has helped organise local chess tournaments.' },
] as const
export const routes = [
  ['About', '/about'], ['Classes & fees', '/classes'], ['Coaches', '/coaches'], ['Practice', '/practice'], ['Tournaments', '/tournaments'], ['Visit us', '/visit'],
] as const

type ApprovedAffiliation = { wording: string; emblem?: { src: string; alt: string; permissionConfirmed: boolean } }
// Store only the owner-approved public statement here. Unconfirmed affiliations are not rendered.
export const affiliation: ApprovedAffiliation | null = null

export const training = [
  { name: 'Beginner fundamentals', description: 'Learn how the pieces move, recognise check and checkmate, and finish your first games over the board.' },
  { name: 'Intermediate tactics & strategy', description: 'Spot tactical patterns, build a plan from the position, and use game review to see where your decisions made a difference.' },
  { name: 'Tournament preparation', description: 'Practise playing with a clock, making decisions under time pressure, and reviewing your games afterward.' },
] as const
export const defaultDraft = 'Hi Arjun, Iâ€™m interested in chess classes in Mathura. Which batches are available, and when could we visit?'
export const visitDraft = 'Hi Arjun, could we arrange a visit to Mathura Chess Academy? Which batch could we visit, and where should we meet?'
export const tournamentDraft = 'Hi Arjun, when is the next practice tournament in Mathura? How can a first-time player enter?'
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

