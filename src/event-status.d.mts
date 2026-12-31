import type { Tournament } from './academy'

export function eventStatus(event: Tournament, now?: number):
  | { action: 'none'; status: string }
  | { action: 'enquiry'; status: string }
  | { action: 'form'; status: string; url: string }
