import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { academy, address, affiliation, area, defaultDraft, email, emailHref, eventDate, eventPath, events as initialEvents, eventStatus, feeAmount, levels, maps, privatePreview, reportingTime, routes, schedule, tournamentDraft, training, visitDraft, whatsapp } from './academy'
import type { Level, Tournament } from './academy'
import Organiser from './Organiser'
import { RegistrationStatus, TournamentIndex, TournamentRoute } from './TournamentPages'
import { coachProfiles } from './coach-data'
import { CoachOverview, CoachProfile } from './CoachPages'
import { CopyControl } from './CopyControl'

const wrap = 'mx-auto box-border w-[calc(100%-2.5rem)] max-w-[calc(1280px+11vw)] md:w-full md:px-[5.5vw]'
const title = 'font-display text-page font-bold tracking-[-.046em] text-balance'
const subhead = 'font-display text-subhead font-bold tracking-[-.025em] text-balance'
const button = 'inline-flex min-h-[50px] items-center justify-between gap-3 rounded-md px-5 py-2.5 text-left text-ui font-bold transition-colors'
const primary = `${button} bg-gold text-night hover:bg-gold/85`
const gold = primary
const outlineButton = `${button} min-h-12 border border-evergreen/40 hover:bg-surface`
const link = 'inline-flex min-h-11 items-center gap-2 text-ui font-semibold underline-offset-4 hover:underline'
const quiet = 'text-muted leading-relaxed'
const sectionTitle = 'font-display text-section font-bold tracking-[-.045em] text-balance'
const sectionLabel = 'text-note font-semibold'
const itemTitle = 'font-display text-[25px] leading-[1.1] font-medium tracking-[-.015em]'
const feeType = 'font-display text-[clamp(2.875rem,5vw,4rem)] leading-none font-medium tracking-[-.04em] tabular-nums'
const lightOutline = `${button} border border-paper/45 text-paper hover:bg-white/10`
const boardBefore = '04-Lesson-before.svg'
const boardAfter = '05-Lesson-after.svg'
const arjun = coachProfiles.find(coach => coach.slug === 'arjun-arora')!
const optimizedPhotos: Record<string, string> = {
  'academy-mark.png': '/academy/optimized/academy-mark.webp',
  '01-Shiva-at-the-board.jpg': '/academy/optimized/01-Shiva-at-the-board.webp',
}
const boardAlt = 'White to move, with White at the bottom. White king e1, white rooks a1 and b7, black king g8.'
const answerAlt = 'After Ra8#, with White at the bottom. White king e1, white rooks a8 and b7, black king g8. Checkmate.'

const icons = {
  arrow: 'M4 12h15m-6-6 6 6-6 6', external: 'M5 19 19 5M6 5h13v13',
  menu: 'M4 7h16M4 12h16M4 17h16', close: 'm6 6 12 12M18 6 6 18',
  plus: 'M5 12h14M12 5v14', minus: 'M5 12h14',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  trophy: 'M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4',
}
function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d={icons[name]} /></svg>
}

function Wordmark({ footer = false }: { footer?: boolean }) {
  return <a href="/" aria-label={`${academy} home`} className={`inline-flex min-h-11 w-fit shrink-0 items-center gap-2 leading-none sm:gap-2.5 ${footer ? 'mr-auto' : ''}`}>
    <img src="/academy/optimized/academy-mark.webp" alt="" width={256} height={256} decoding="async" className={`shrink-0 rounded-full object-contain ${footer ? 'size-10' : 'size-8 min-[375px]:size-[38px] md:size-[52px]'}`} onError={e => { e.currentTarget.hidden = true }} />
    <span className="flex flex-col gap-0.5">
      <strong className="font-display text-base font-bold tracking-[-.035em] min-[375px]:text-lg min-[1200px]:text-[24px]">Mathura</strong>
      <span className="whitespace-nowrap text-[12px] font-semibold tracking-[-.04em] min-[375px]:text-sm">Chess Academy</span>
    </span>
  </a>
}

function Photo({ file, alt, width, height, className, eager = false }: { file: string; alt: string; width: number; height: number; className: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false)
  return failed
    ? <div className={`${className} grid place-items-center overflow-hidden bg-mist text-center text-evergreen`} role={alt ? 'img' : undefined} aria-label={alt || undefined}>{alt}</div>
    : <img src={optimizedPhotos[file] ?? `/academy/${file}`} alt={alt} width={width} height={height} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" onError={() => setFailed(true)} className={className} />
}

type Context = { intent?: 'visit'; level?: Level }
type Entry = Context & { key: string; path: string; hash: string }
const legacy: Record<string, string> = { '#classes': '/classes', '#coaches': '/coaches', '#visit': '/visit' }
const pageTitle: Record<string, string> = { '/': 'Chess classes in Mathura', '/about': 'About the academy', '/classes': 'Classes & fees', '/coaches': 'Your coaches', '/practice': 'Two rooks. One move.', '/tournaments': 'Tournaments', '/visit': 'Visit us in Mathura', '/admissions': 'Admissions', '/faq': 'Parent FAQs', '/organiser': 'Organiser sign-in' }
let entryCounter = 0
const entryKey = () => `${Date.now()}-${entryCounter++}`
function readEntry(): Entry {
  const path = location.pathname.replace(/\/+$/, '') || '/'
  const saved = history.state?.mathura as Entry | undefined
  // Transient enquiry context survives in-app Back/Forward, but is not restored on a reload.
  return { path, hash: location.hash, key: saved?.key ?? entryKey() }
}

function Affiliation({ className = '' }: { className?: string }) {
  const approved: typeof affiliation = affiliation
  if (!approved) return null
  return <div className={`flex items-center gap-3 text-sm font-semibold ${className}`}>
    {approved.emblem?.permissionConfirmed && <img src={approved.emblem.src} alt={approved.emblem.alt} width={40} height={40} className="size-10 shrink-0 object-contain" onError={e => { e.currentTarget.hidden = true }} />}
    <p>{approved.wording}</p>
  </div>
}

function Footer() {
  return <footer className="bg-night text-paper">
    <div className={wrap}>
      <div className="grid gap-4 border-t border-paper/25 py-7 md:grid-cols-[auto_1fr_auto] md:items-center md:gap-x-8 lg:gap-x-12">
        <Wordmark footer />
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 md:justify-center lg:gap-x-7">
          <a href="/about" className={link}>About the academy</a>
          <a href="/faq" className={link}>Parent FAQs</a>
          <a href="/visit" className={link}>Visit us</a>
        </nav>
        <a href={emailHref} className={`${link} min-w-0 break-all font-semibold`}>{email}</a>
      </div>
      <Affiliation className="border-t border-current/20 pt-4 pb-6" />
    </div>
  </footer>
}

function Header({ path }: { path: string }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const active = (href: string) => path === href || (href === '/tournaments' && path.startsWith('/tournaments/')) || (href === '/coaches' && path.startsWith('/coaches/'))
  useEffect(() => { drawer.current?.close() }, [path])
  useEffect(() => {
    const media = matchMedia('(min-width: 1200px)')
    const close = () => { if (media.matches) drawer.current?.close() }
    media.addEventListener('change', close)
    return () => media.removeEventListener('change', close)
  }, [])
  const menuControlClass = `menu-control inline-flex min-h-11 min-w-[96px] shrink-0 items-center justify-center gap-[10px] rounded-[10px] border px-[14px] text-[15px] font-semibold leading-none transition-[background-color,border-color,color,transform] duration-150 active:scale-[.97] ${menuOpen ? 'border-gold bg-gold text-night' : 'border-[#AF805D] bg-[#211C2A] text-paper hover:border-[#D4A17A]'}`
  return <header className="border-b border-paper/20 bg-night text-paper">
    <div className={`${wrap} flex min-h-[68px] items-center justify-between gap-1 sm:gap-3 min-[1200px]:min-h-[84px] min-[1200px]:gap-5`}>
      <Wordmark />
      <nav aria-label="Main navigation" className="hidden items-center gap-[clamp(13px,1.8vw,26px)] min-[1200px]:flex">
        {routes.map(([label, href]) => <a key={href} href={href} aria-current={active(href) ? 'page' : undefined} className={`relative inline-flex min-h-11 items-center text-ui font-semibold whitespace-nowrap no-underline transition-colors hover:text-gold ${active(href) ? 'text-gold after:absolute after:inset-x-0 after:bottom-1 after:h-0.5 after:rounded-full after:bg-gold' : 'text-paper'}`}>{label}</a>)}
      </nav>
      <div className="flex shrink-0 items-center gap-1 max-[374px]:gap-0 sm:gap-3">
        <a href="/admissions" aria-current={path === '/admissions' ? 'page' : undefined} className={`hidden min-h-11 shrink-0 items-center rounded-md border border-paper/35 px-2 text-xs font-bold no-underline transition-colors hover:border-gold hover:text-gold min-[1200px]:inline-flex min-[1200px]:min-h-12 min-[1200px]:gap-3 min-[1200px]:px-5 min-[1200px]:text-ui ${path === '/admissions' ? 'text-gold' : ''}`}>Admissions <Icon name="external" size={17} /></a>
        <button ref={trigger} type="button" aria-label={menuOpen ? 'Close' : 'Menu'} aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => { drawer.current?.showModal(); setMenuOpen(true); closeButton.current?.focus({ preventScroll: true }) }} className={`${menuControlClass} min-[1200px]:hidden`}><MenuGlyph open={menuOpen} /><span className="min-w-[2.67em] text-center">{menuOpen ? 'Close' : 'Menu'}</span></button>
      </div>
    </div>
    <dialog ref={drawer} id="mobile-menu" aria-labelledby="menu-title" onClose={() => { setMenuOpen(false); trigger.current?.focus({ preventScroll: true }) }} className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(100%,380px)] max-w-none overflow-y-auto bg-night p-5 text-paper backdrop:bg-ink/65" onClick={e => { if (e.currentTarget === e.target) drawer.current?.close() }}>
      <div className="sticky top-0 z-10 -mx-5 mb-3 flex items-center justify-between border-b border-paper/20 bg-night px-5 py-2"><h2 id="menu-title" className="font-display text-2xl font-bold">Menu</h2><button ref={closeButton} type="button" aria-label="Close" aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => drawer.current?.close()} className={menuControlClass}><MenuGlyph open /><span className="min-w-[2.67em] text-center">Close</span></button></div>
      <nav aria-label="Mobile navigation" onClick={e => { if ((e.target as HTMLElement).closest('a')) drawer.current?.close() }}>
        {([['Home', '/'], ...routes, ['Admissions', '/admissions'], ['Parent FAQs', '/faq']] as const).map(([label, href]) => <a href={href} key={href} aria-current={active(href) ? 'page' : undefined} className={`flex min-h-12 items-center justify-between border-b border-paper/25 px-3 py-2 font-bold no-underline transition-colors hover:text-gold ${active(href) ? 'bg-paper/10 text-gold' : ''}`}>{label}<Icon name="arrow" size={17} /></a>)}
      </nav>
    </dialog>
  </header>
}

function MenuGlyph({ open }: { open: boolean }) {
  return <span aria-hidden="true" className={`menu-glyph ${open ? 'text-night' : 'text-gold'}${open ? ' menu-glyph-open' : ''}`}><span className="menu-glyph-line menu-glyph-top" /><span className="menu-glyph-line menu-glyph-middle" /><span className="menu-glyph-line menu-glyph-bottom" /></span>
}

function SquareStop() {
  return <><span className="sr-only">.</span><span aria-hidden="true" className="ml-[.095em] inline-block size-[.118em] bg-gold align-baseline" /></>
}

function Board({ solved = false, eager = false }: { solved?: boolean; eager?: boolean }) {
  return <Photo key={String(solved)} file={solved ? boardAfter : boardBefore} alt={solved ? answerAlt : boardAlt} width={552} height={552} eager={eager} className="aspect-square w-full" />
}

function CoachesSummary({ headingId = 'home-coaches' }: { headingId?: string }) {
  return <section aria-labelledby={headingId} className={`${wrap} grid gap-7 py-12 md:grid-cols-[.68fr_1.32fr] md:gap-10 lg:gap-16 lg:py-20`}>
    <div>
      <p className={`${sectionLabel} mb-3 text-muted`}>The coaching team</p>
      <h2 id={headingId} className={sectionTitle}>Meet the coaches</h2>
      <a href="/coaches" className={`${link} mt-3`}>Visit the Coaches page <Icon name="arrow" size={17} /></a>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
      {coachProfiles.map(coach => <a key={coach.slug} href={`/coaches/${coach.slug}`} aria-label={`View ${coach.name}’s achievements`} className="group flex min-h-24 min-w-0 flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule py-3 no-underline transition-colors duration-200 hover:bg-surface/70 focus-visible:bg-surface/70 sm:px-2">
        <span className="coach-portrait-frame aspect-[.86] w-[68px] shrink-0 overflow-hidden sm:w-[76px]"><img src={coach.photo} alt="" width={coach.width} height={coach.height} loading="eager" decoding="async" className="h-full w-full object-cover object-top" /></span>
        <span className="min-w-0 flex-1"><span className="block font-display text-xl font-bold tracking-tight">{coach.name}</span><span className="mt-0.5 block text-note text-muted">{coach.role}</span><span className="mt-1 block text-sm leading-snug text-muted">{coach.shortBio}</span><span className="mt-1 block text-sm font-bold text-terracotta">View achievements →</span></span>
      </a>)}
    </div>
  </section>
}

function TrainingList() {
  return <ol className="border-t border-rule">
    {training.map(({ name, description }, i) => <li key={name} className="grid grid-cols-[34px_minmax(0,1fr)] gap-3 border-b border-rule py-5 md:grid-cols-[42px_minmax(0,1fr)]">
      <span aria-hidden="true" className="pt-0.5 text-note font-medium text-muted tabular-nums">{`0${i + 1}`}</span>
      <div><h3 className={itemTitle}>{name}</h3><p className={`${quiet} mt-1.5 max-w-xl`}>{description}</p></div>
    </li>)}
  </ol>
}

function TournamentBenefit({ dark = false, compact = false }: { dark?: boolean; compact?: boolean }) {
  return <aside className={`flex min-w-0 gap-3 rounded-md border p-3 ${dark ? 'border-gold/35 bg-white/5 text-paper' : 'border-gold/50 bg-gold/10 text-ink'} ${compact ? 'items-center' : 'items-start'}`}>
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gold text-night"><Icon name="trophy" size={18} /></span>
    <div className="min-w-0"><h3 className="font-bold">{schedule.tournamentBenefitTitle}</h3>{!compact && <p className={`mt-1 text-sm leading-relaxed ${dark ? 'text-mist' : 'text-muted'}`}>{schedule.enrolledTournamentBenefit}</p>}</div>
  </aside>
}

type Register = (event: Tournament, trigger: HTMLButtonElement) => void
type EventProps = { now: number; onRegister: Register }

function Home({ onNavigate, now, onRegister, events }: EventProps & { events: Tournament[]; onNavigate: (href: string, ctx: Context) => void }) {
  const featured = [...events].filter(event => event.phase === 'upcoming').sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts))[0] ?? events.find(event => event.registrationOpen)
  return <>
    <section aria-labelledby="home-hero" className="relative isolate flex flex-col overflow-hidden bg-night text-paper">
      <div aria-hidden="true" className="pointer-events-none relative order-last h-[min(78vw,475px)] lg:absolute lg:inset-0 lg:-z-10 lg:h-auto">
        <img src="/academy/optimized/Mathura-Sunset-Hero-1280.webp" srcSet="/academy/optimized/Mathura-Sunset-Hero-640.webp 640w, /academy/optimized/Mathura-Sunset-Hero-960.webp 960w, /academy/optimized/Mathura-Sunset-Hero-1280.webp 1280w, /academy/optimized/Mathura-Sunset-Hero-1923.webp 1923w" sizes="100vw" alt="" width={1923} height={818} fetchPriority="high" loading="eager" decoding="async" className="h-full w-full object-cover object-right" onError={e => { e.currentTarget.hidden = true }} />
        <div className="absolute inset-x-0 top-0 h-12 bg-linear-to-b from-night to-transparent lg:inset-y-0 lg:right-auto lg:h-auto lg:w-[64%] lg:bg-linear-to-r lg:from-night/75 lg:via-night/35" />
      </div>
      <div className={`${wrap} flex items-center pt-6 pb-2 lg:min-h-[clamp(540px,43.5vw,740px)] lg:pt-[clamp(48px,5.5vw,108px)] lg:pb-10`}>
        <div className="w-full min-w-0">
          <p className="flex items-center gap-2.5 text-ui font-bold text-mist"><span className="text-gold"><Icon name="pin" size={18} /></span>{area}, Mathura</p>
          <p className="mt-4 font-display text-xl font-bold tracking-tight text-gold sm:text-2xl">Mathura Chess Academy</p>
          <h1 id="home-hero" tabIndex={-1} className="mt-2 w-full max-w-[12ch] font-display text-[clamp(2.25rem,10.5vw,5.75rem)] md:max-w-[17ch] leading-[.98] font-bold tracking-[-.055em] text-balance">Train the Mind. Transform the Future.</h1>
          <p className="mt-4 max-w-[48ch] text-base leading-relaxed text-mist lg:mt-6 lg:text-lede">Chess is your child’s brain gym. Every move is an opportunity to sharpen focus, build patience and develop the habit of thinking ahead.</p>
          <div className="mt-5 flex flex-col gap-2 lg:mt-8 lg:flex-row lg:items-center lg:gap-8">
            <a href="/classes" className={`${gold} lg:min-h-14 lg:min-w-[232px]`}>View classes &amp; fees <Icon name="arrow" /></a>
            <a href="/admissions" className={`${link} self-start lg:self-center`}>Admissions <Icon name="arrow" /></a>
          </div>
          <dl aria-label="Class schedule and fees" className="mt-9 hidden w-fit items-center gap-4 border-t border-paper/35 pt-5 text-ui lg:flex">
            <div><dt className="sr-only">Class days</dt><dd className="font-bold">{schedule.daysShort}</dd></div>
            <div className="border-x border-paper/35 px-4 text-mist"><dt className="sr-only">Batch window</dt><dd>{schedule.window}</dd></div>
            <div><dt className="sr-only">Tuition</dt><dd className="font-bold">{schedule.fee} / month</dd></div>
          </dl>
          <div className="mt-4 hidden max-w-lg lg:block"><TournamentBenefit dark compact /></div>
        </div>
      </div>
    </section>
    <div className={`${wrap} lg:hidden`}>
      <dl aria-label="Class schedule and fees" className="grid grid-cols-2 gap-x-2 gap-y-1 border-b border-rule pt-3 pb-5 text-ui">
        <div><dt className="sr-only">Class days</dt><dd className="font-bold">{schedule.daysShort}</dd></div>
        <div className="text-right"><dt className="sr-only">Tuition</dt><dd className="font-bold">{schedule.fee} per month</dd></div>
        <div className="col-span-2 text-muted"><dt className="sr-only">Batch window</dt><dd>{schedule.window}</dd></div>
      </dl>
      <div className="pt-3"><TournamentBenefit compact /></div>
    </div>
    {featured && eventStatus(featured, now).action !== 'none' && <div className={`${wrap} pt-4`}><a className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-terracotta underline underline-offset-4" href={eventPath(featured)}>Tournament entries · {featured.name} · {feeAmount(featured)} per player <Icon name="arrow" size={16} /></a></div>}
    <section aria-labelledby="home-about" className={`${wrap} pt-5 pb-10 lg:py-14`}>
      <div className="grid gap-5 md:grid-cols-[.9fr_1.1fr] md:items-start md:gap-12 lg:gap-20">
        <div><p className={`${sectionLabel} mb-2 text-terracotta lg:mb-4`}>About the academy</p><h2 id="home-about" className={`${sectionTitle} max-w-[16ch] text-wrap`}>A place to learn chess together</h2></div>
        <div>
          <p className={`${quiet} max-w-xl text-lede`}>Beginners learn the rules at the board while more experienced players analyse positions and prepare for tournaments.</p>
          <p className={`${quiet} mt-3 max-w-xl`}>The aim is to help each player think through a move, explain their ideas, and learn from the games they play with others.</p>
          <Affiliation className="mt-5 border-t border-rule pt-4" />
          <a href="/about" className={`${link} mt-3`}>Get to know the academy <Icon name="arrow" size={17} /></a>
        </div>
      </div>
    </section>

    <section aria-labelledby="home-training" className="border-y border-rule bg-surface">
      <div className={`${wrap} grid gap-8 py-12 md:grid-cols-[.95fr_1.05fr] lg:gap-20 lg:py-16`}>
        <div>
          <h2 id="home-training" className={sectionTitle}>What players work on</h2>
          <p className={`${quiet} mt-3 max-w-[430px]`}>These are learning areas within the academy’s coaching, not separate paid programmes.</p>
          <div className="mt-6 flex items-start gap-3 border-t border-rule pt-5 sm:gap-5">
            <div className="w-[76px] shrink-0 max-[359px]:w-[62px] sm:w-[96px]"><Board /></div>
            <div><p className="text-note text-muted">White to move</p><h3 className="mt-1 font-semibold">Can you find checkmate in one?</h3><a href="/practice" className={link}>Try the puzzle <Icon name="arrow" size={17} /></a></div>
          </div>
        </div>
        <TrainingList />
      </div>
    </section>

    <CoachesSummary />

    <section aria-labelledby="home-classes" className="bg-evergreen text-paper">
      <div className={`${wrap} grid gap-6 py-10 md:grid-cols-[1fr_auto] md:items-center lg:py-14`}>
        <div>
          <h2 id="home-classes" className={sectionTitle}>Classes and fees</h2>
          <p className="mt-3 text-lg font-bold">{schedule.days} <span className="hidden text-mist sm:inline">·</span><br className="sm:hidden" /> {schedule.window}</p>
          <p className="mt-2 text-mist">{schedule.monthlyIncludes} {schedule.weekendDetails}</p>
          <div className="mt-3 max-w-xl"><TournamentBenefit dark /></div>
          <a href="/classes" className={`${link} mt-2 text-gold`}>See class details <Icon name="arrow" size={17} /></a>
        </div>
        <p className="border-t border-paper/30 pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-10 lg:pl-14"><strong className={`${feeType} text-gold`}>{schedule.fee}</strong><span className="ml-3 whitespace-nowrap text-mist">per month</span></p>
      </div>
    </section>

    <section aria-labelledby="home-events" className={`${wrap} py-8 lg:py-12`}>
      <h2 id="home-events" className={`${sectionLabel} mb-3 text-terracotta`}>Tournaments</h2>
      {featured ? <TournamentRow event={featured} now={now} onRegister={onRegister} /> : <p className={quiet}>The next tournament date hasn’t been confirmed.</p>}
      <a href="/tournaments" className={`${link} mt-2`}>All tournaments <Icon name="arrow" size={17} /></a>
    </section>

    <section aria-labelledby="home-visit" className="border-t border-rule bg-surface">
      <div className={`${wrap} grid items-start gap-7 py-12 md:grid-cols-[1fr_1fr] md:gap-10 lg:gap-16 lg:py-16`}>
        <div>
          <h2 id="home-visit" className={sectionTitle}>Visit the academy</h2>
          <address className="mt-4 leading-relaxed not-italic text-muted"><strong className="text-ink">{address[0]}</strong><br />{address[2]}</address>
          <div className="mt-3 flex flex-wrap gap-x-5"><a href={maps} target="_blank" rel="noreferrer" className={link}>Open in Google Maps <Icon name="external" size={17} /></a><a href="/visit" className={link}>Visit details <Icon name="arrow" size={17} /></a></div>
        </div>
        <div className="border-t border-rule pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-8 lg:pl-12">
          <h3 className={subhead}>Ask about admission or a visit</h3>
          <p className={`${quiet} mt-3 max-w-[430px]`}>The class schedule and academy address are listed here. Contact the academy if you need help arranging a visit.</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
            <a href="/admissions" className={primary} onClick={e => { if (plainClick(e)) { e.preventDefault(); onNavigate('/admissions', { intent: 'visit' }) } }}>Draft a WhatsApp enquiry <Icon name="arrow" size={17} /></a>
            <a href={emailHref} className={link}>Contact the academy by email <Icon name="arrow" size={17} /></a>
          </div>
        </div>
      </div>
    </section>
  </>
}

function About() {
  return <>
    <section aria-labelledby="about-title" className="bg-night text-paper">
      <div className={`${wrap} grid items-center gap-8 py-10 md:grid-cols-[1.15fr_.85fr] md:gap-12 md:py-14 lg:gap-20 lg:py-[72px]`}>
        <div className="min-w-0">
          <p className={`${sectionLabel} mb-4 flex items-center gap-3 text-gold`}><span aria-hidden="true" className="h-px w-7 bg-gold" />About the academy</p>
          <h1 id="about-title" tabIndex={-1} className={title}>{academy}</h1>
          <p className="mt-4 max-w-[42ch] text-lede text-mist">Chess classes at our academy in {area}, Mathura, for ages <span className="whitespace-nowrap">4–19</span>. Players learn at the board, play with others and build the habits that make for better decisions.</p>
          <a href="/admissions" className={`${gold} mt-6`}>Admissions <Icon name="arrow" size={18} /></a>
          <Affiliation className="mt-5 border-t border-paper/30 pt-4" />
        </div>
        <figure className="grid min-w-0 justify-items-center rounded-md border border-paper/25 bg-night px-4 pt-7 pb-6 md:pt-9 md:pb-8 lg:pt-12 lg:pb-9">
          <div className="grid place-items-center rounded-full border border-gold/35 p-2.5 md:p-3">
            <Photo file="academy-mark.png" alt="Mathura Chess Academy mark" width={256} height={256} eager className="size-[clamp(132px,39vw,185px)] rounded-full object-contain md:size-[clamp(166px,17.6vw,232px)]" />
          </div>
          <figcaption className="mt-5 text-center text-note font-semibold text-gold">{area}, Mathura</figcaption>
        </figure>
      </div>
    </section>
    <section aria-labelledby="about-approach" className={`${wrap} grid gap-7 py-12 md:grid-cols-[.8fr_1.2fr] md:gap-10 lg:gap-20 lg:py-20`}>
      <div>
        <p className={`${sectionLabel} mb-3 text-muted`}>How we teach</p>
        <h2 id="about-approach" className={sectionTitle}>From a first move to a game plan</h2>
        <p className={`${quiet} mt-4 max-w-md`}>Young players can start at their own level, whether they’re learning how a rook moves or reviewing a turning point in a tournament game.</p>
      </div>
      <ol className="divide-y divide-rule border-y border-rule">
        {[
          ['Learn at the board', 'Work through positions with a coach and practise in actual games. For beginners, that starts with the pieces, the rules and what it means to give check.'],
          ['Talk through a move', 'Compare possible moves and explain the idea behind each one. As players progress, this helps connect tactics with longer-term plans.'],
          ['Play, then review', 'Look back at key decisions in a game to see what worked and what to practise next. Players preparing for competition can also work on using the clock.'],
        ].map(([heading, text], i) => <li key={heading} className="grid grid-cols-[32px_minmax(0,1fr)] gap-3 py-4 md:grid-cols-[42px_minmax(0,1fr)] md:py-5"><span aria-hidden="true" className="pt-1 text-note font-medium text-muted tabular-nums">0{i + 1}</span><div><h3 className={itemTitle}>{heading}</h3><p className={`${quiet} mt-1.5 max-w-xl`}>{text}</p></div></li>)}
      </ol>
    </section>
    <div className="border-y border-rule bg-surface"><CoachesSummary headingId="about-coaches" /></div>
    <section aria-labelledby="about-visit" className={`${wrap} py-9 lg:py-14`}>
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-sm bg-evergreen px-5 py-6 text-paper md:px-8 md:py-8 lg:gap-8">
        <div><h2 id="about-visit" className={subhead}>Find us in {area}</h2><p className="mt-2 leading-relaxed text-mist">Chess classes are held at our academy in {area}, Mathura.</p></div>
        <div className="flex flex-wrap gap-2.5"><a href="/classes" className={gold}>See classes &amp; fees <Icon name="arrow" size={17} /></a><a href="/visit" className={lightOutline}>Plan a visit <Icon name="arrow" size={17} /></a></div>
      </div>
    </section>
  </>
}

function Classes({ level, onLevel, onNavigate }: { level: Level; onLevel: (level: Level) => void; onNavigate: (href: string, ctx: Context) => void }) {
  const choice = levels.find(item => item.name === level)
  return <div className={`${wrap} py-9 md:py-[62px]`}>
    <h1 tabIndex={-1} className={title}>Classes &amp; fees</h1>
    <p className="mt-4 text-lede text-muted">Chess classes at our academy in {area}, Mathura, for ages <span className="whitespace-nowrap">4–19</span>.</p>
    <div className="mt-7 grid border-t border-rule md:mt-12 md:grid-cols-[.91fr_1.09fr] md:pt-9">
      <section className="pt-4 md:pr-10 md:pt-0 lg:pr-16">
        <h2 className={`${subhead} hidden md:block`}>When we meet</h2>
        <h3 className={`${itemTitle} md:mt-7`}>{schedule.days}</h3>
        <p className={`${quiet} mt-2`}>{schedule.window}.</p>
        <div className="mt-5 flex flex-wrap items-baseline gap-3 border-t border-rule pt-4 md:mt-9 md:pt-6"><strong className={feeType}>{schedule.fee}</strong><span className="text-muted">per month</span></div>
        <div className="mt-4"><TournamentBenefit /></div>
        <p className={`${quiet} mt-3`}>{schedule.monthlyIncludes}</p>
        <div className="mt-5 border-t border-rule pt-4"><h3 className="font-bold">Weekend practice and tournaments</h3><p className={`${quiet} mt-2`}>{schedule.weekendDetails}</p><p className={`${quiet} mt-2 text-sm`}>Some listed tournaments have their own entry fee. Check the event details before registering.</p></div>
        <a href="/faq#fees" className={`${link} mt-2 md:mt-4`}>Questions about fees <Icon name="arrow" size={18} /></a>
      </section>
      <section className="mt-4 border-t border-rule pt-4 md:mt-0 md:border-t-0 md:border-l md:pt-0 md:pl-10 lg:pl-16">
        <fieldset className="min-w-0">
          <legend className={subhead}>How much chess has your child played?</legend>
          <div className="mt-4 grid grid-cols-2 gap-2 lg:flex lg:flex-wrap">
            {levels.map(item => <label key={item.name} className="min-w-0 cursor-pointer">
              <input type="radio" className="peer sr-only" name="chess-level" value={item.name} checked={level === item.name} onChange={() => onLevel(item.name)} />
              <span className={`flex min-h-12 items-center justify-center rounded-sm border px-2 py-2 text-center text-ui font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-evergreen xl:px-3 ${level === item.name ? 'border-evergreen bg-evergreen text-white' : 'border-evergreen/40 hover:bg-mist'}`}>{item.name}</span>
            </label>)}
          </div>
        </fieldset>
        <div aria-live="polite" className="mt-5 min-h-22 max-w-lg md:mt-8">
          <p className="font-bold">{choice ? 'A sample lesson prompt' : 'Choose a level (optional)'}</p>
          <p className={`${quiet} mt-2`}>{choice?.note ?? 'Choose a level to see a sample lesson. The weekly schedule and fee are listed beside these options.'}</p>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1">
          <a href="/admissions" className={`${primary} max-sm:w-full md:min-w-[204px]`} onClick={e => { if (plainClick(e)) { e.preventDefault(); onNavigate('/admissions', { level }) } }}>Contact the academy <Icon name="arrow" /></a>
          <a href="/practice" className={link}>Try a sample lesson <Icon name="arrow" size={17} /></a>
        </div>
      </section>
    </div>
  </div>
}

function Coaches() { return <CoachOverview /> }

function ContactProfile({ larger = false, inverse = false }: { larger?: boolean; inverse?: boolean }) {
  return <div className={`flex items-start gap-4 md:gap-6 ${larger ? 'md:items-center' : 'items-center'}`}>
    <a href="/coaches/arjun-arora" aria-label={`View ${arjun.name}?s achievements`} className="coach-portrait-frame block aspect-[.8] w-[97px] shrink-0 overflow-hidden rounded-sm transition-shadow duration-200 hover:shadow-md md:w-[110px]">
      <img src={arjun.photo} alt="" width={arjun.width} height={arjun.height} loading="eager" decoding="async" className="h-full w-full object-cover object-top" />
    </a>
    <div className="min-w-0"><a href="/coaches/arjun-arora" className={`block min-h-11 w-fit no-underline ${inverse ? 'hover:text-gold' : 'hover:text-terracotta'}`}><h2 className={subhead}>{arjun.name}</h2><p className={`mt-1 text-note ${inverse ? 'text-mist' : ''}`}>{arjun.role}</p><span className={`text-sm font-bold ${inverse ? 'text-gold' : 'text-terracotta'}`}>View achievements ?</span></a></div>
  </div>
}

function Enquiry({ value, update, label = 'Message to the academy', suggested, useSuggested }: { value: string; update: (value: string) => void; label?: string; suggested?: string; useSuggested?: () => void }) {
  const [blank, setBlank] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const textarea = field.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${textarea.scrollHeight}px`
  }, [value])
  return <div>
    <label htmlFor="enquiry-message" className={`${subhead} block`}>{label}</label>
    <p id="enquiry-help" className={`${quiet} mt-2 text-note`}>Edit the message below. Leave out personal details.</p>
    {suggested && <button type="button" className={`${link} mt-2 underline`} onClick={useSuggested}>Use updated draft <Icon name="arrow" size={15} /></button>}
    <textarea ref={field} id="enquiry-message" rows={3} aria-describedby={`enquiry-help${blank ? ' enquiry-error' : ''}`} aria-invalid={blank || undefined} value={value} onChange={e => { update(e.target.value); setBlank(false) }} className="mt-4 block w-full resize-none overflow-hidden rounded-md border border-evergreen/45 bg-paper p-4 text-base leading-relaxed md:mt-7 md:p-5" />
    {blank && <p id="enquiry-error" role="alert" className="mt-2 text-sm font-bold text-terracotta">Write a message before continuing to WhatsApp.</p>}
    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 md:mt-7">
      {value.trim() ? <a href={whatsapp(value)} target="_blank" rel="noopener noreferrer" className={`${primary} max-sm:w-full md:min-w-[252px]`}>Enquire on WhatsApp <Icon name="external" size={18} /></a> : <button type="button" className={`${primary} max-sm:w-full`} onClick={() => { setBlank(true); field.current?.focus() }}>Enquire on WhatsApp <Icon name="external" size={18} /></button>}
      <CopyControl key={value} value={value} label="Copy message" kind="Message" />
    </div>
    <p className={`${quiet} mt-3 text-note`}>You choose whether to send the message in WhatsApp.</p>
  </div>
}

function Admissions({ route, manual, setManual }: { route: Entry; manual: { text: string; source: string } | null; setManual: (draft: { text: string; source: string } | null) => void }) {
  const proposed = route.intent === 'visit' ? visitDraft : levels.find(item => item.name === route.level)?.draft ?? defaultDraft
  return <div className={`${wrap} py-9 md:py-[60px]`}>
    <h1 tabIndex={-1} className={title}>Admissions</h1>
    <div className="mt-6 md:mt-11 md:border-t md:border-rule md:pt-8">
      <section aria-label="Class and admission information" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-[1.1fr_.9fr]">
        <div className="rounded-md border border-rule bg-white p-4 sm:p-5"><p className="text-note font-bold uppercase tracking-wide text-terracotta">Classes &amp; fees</p><p className="mt-2 font-display text-3xl font-bold">{schedule.fee} <span className="text-base font-semibold text-muted">per month</span></p><p className="mt-2 font-semibold">Regular coaching {schedule.days}</p><p className="mt-1 text-sm text-muted">{schedule.window}</p><p className="mt-2 text-sm text-muted">Weekend practice sessions {schedule.practiceDays}.</p><a href="/classes" className={`${link} mt-2`}>Full class details <Icon name="arrow" size={17} /></a></div>
        <div className="rounded-md border border-rule bg-white p-4 sm:p-5"><p className="text-note font-bold uppercase tracking-wide text-terracotta">Admissions</p><p className="mt-2 font-semibold">For ages 4 to 19</p><address className="mt-2 text-sm not-italic text-muted">{address.join(', ')}</address><a href="/visit" className={`${link} mt-2`}>Location and visit details <Icon name="arrow" size={17} /></a></div>
        <div className="sm:col-span-2"><TournamentBenefit /></div>
      </section>
      <section className="mt-6 rounded-md border border-rule bg-white p-5 md:mt-8 md:p-7">
        <Enquiry value={manual?.text ?? proposed} update={text => setManual({ text, source: manual?.source ?? proposed })} suggested={manual && manual.source !== proposed ? proposed : undefined} useSuggested={() => setManual(null)} />
      </section>
      <section className="mt-6 border-t border-rule pt-5"><ContactProfile larger /><p className={`${quiet} mt-3 max-w-xl`}>Contact the academy about admissions or arranging a visit. You can edit the message before opening WhatsApp.</p></section>
    </div>
  </div>
}

function Practice() {
  const [hint, setHint] = useState(false)
  const [solved, setSolved] = useState(false)
  const action = useRef<HTMLButtonElement>(null)
  return <div className={`${wrap} grid gap-x-10 gap-y-5 bg-night pt-8 pb-10 text-paper md:grid-cols-[1.07fr_.93fr] md:grid-rows-[auto_1fr] md:items-center md:gap-y-0 md:py-[55px] lg:gap-x-[72px]`}>
    <div className="md:col-start-2 md:self-end">
      <p className={`${sectionLabel} mb-3 text-gold md:mb-5`}>{solved ? 'Solution' : 'White to move'} <span className="mx-2">·</span> Mate in one</p>
      <h1 tabIndex={-1} className={title}>Two rooks.<br className="hidden md:block" /> One move.</h1>
    </div>
    <figure id="practice-board" className="mx-auto w-full max-w-[610px] md:col-start-1 md:row-span-2 md:row-start-1"><Board solved={solved} eager /></figure>
    <div className="md:col-start-2 md:self-start">
      <p className="max-w-[42ch] text-lede text-mist md:mt-5 lg:mt-7">The black king is on g8. Can you put it in check and cover every escape square in a single move?</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 md:mt-8">
        <button type="button" ref={action} className={`${gold} min-w-[176px]`} aria-controls="practice-board" onClick={() => { setHint(false); setSolved(!solved) }}>{solved ? 'Try again' : 'Show the move'} <Icon name="arrow" /></button>
        {!solved ? <button type="button" className={`${link} underline`} aria-expanded={hint} aria-controls="practice-feedback" onClick={() => setHint(!hint)}>{hint ? 'Hide hint' : 'Give me a hint'}</button> : <a href="/classes" className={link}>Explore classes <Icon name="arrow" size={17} /></a>}
      </div>
      <div id="practice-feedback" role="status" className={`max-w-[480px] text-mist ${hint || solved ? 'mt-5 border-l border-gold pl-4' : ''}`}>
        {solved ? <><p className="font-semibold text-gold tabular-nums">Ra8#</p><p className="mt-1">Move the rook from a1 to a8. It checks the king along the top row. The rook on b7 keeps the king from escaping to the next row. Checkmate.</p></> : hint ? <p>The rook on b7 already covers the seventh rank. Which rook could give check along the eighth?</p> : null}
      </div>
    </div>
  </div>
}

function TournamentList({ now, onRegister, events }: EventProps & { events: Tournament[] }) {
  return <div className={`${wrap} py-9 md:py-[56px]`}>
    <h1 tabIndex={-1} className={title}>Tournaments</h1>
    {events.map(event => <EventOverview key={event.slug} event={event} now={now} onRegister={onRegister} />)}
    <div className={`grid items-start gap-8 ${events.length ? '' : 'md:grid-cols-[1.29fr_1fr] md:gap-[6.5%]'}`}>
    <div className="min-w-0">
      {!events.length && <>
        <p className="mt-4 max-w-[42ch] text-lede text-muted">We’ll post the next Mathura tournament date here once it’s confirmed.</p>
        <a href="/faq#tournament-fees" className={primary + " mt-5 md:mt-7"}>How tournament registration works <Icon name="arrow" size={19} /></a>
      </>}
      <section className="mt-9 border-t border-rule pt-7 md:mt-14 md:pt-9">
        <h2 className={subhead}>Playing your first tournament?</h2>
        <ul className={`${quiet} mt-4 space-y-3 md:mt-6 md:space-y-5`}>
          {['Check the age group and the last date to enter.', 'Find the reporting time. The first round may start later.', 'Check the event page for what to bring and its configured entry fee.'].map(text => <li key={text} className="flex gap-3 before:mt-[.6em] before:size-2 before:shrink-0 before:bg-evergreen">{text}</li>)}
        </ul>
      </section>
    </div>
    {!events.length && <figure className="w-full max-w-[440px] min-w-0 justify-self-center md:justify-self-end">
      <div className="overflow-hidden rounded-sm bg-surface">
        <Photo file="01-Shiva-at-the-board.jpg" alt="Shiva Gautam studying the position during a chess game" width={1080} height={1440} eager className="aspect-[.87] w-full object-cover object-[50%_27%]" />
      </div>
      <figcaption className="mt-3 flex items-center gap-3 text-note text-muted"><span aria-hidden="true" className="h-px w-6 shrink-0 bg-evergreen/50" />Shiva Gautam at the board</figcaption>
    </figure>}
    </div>
  </div>
}

function RegisterButton({ event, now, onRegister, panel = false }: EventProps & { event: Tournament; panel?: boolean }) {
  const info = eventStatus(event, now)
  if (info.action === 'none') return <p className="text-sm font-bold">{info.status}</p>
  if (info.action === 'form' && !privatePreview) return <a href={info.url} target="_blank" rel="noreferrer" className={`${primary} ${panel ? 'w-full' : ''}`}>Register now <Icon name="external" size={18} /></a>
  return <button type="button" aria-haspopup="dialog" className={`${primary} ${panel ? 'w-full' : ''}`} onClick={e => onRegister(event, e.currentTarget)}>
    {info.action === 'enquiry' && !privatePreview ? 'Contact the event organiser' : panel && info.action === 'form' ? 'Register now' : 'Register'} <Icon name="arrow" size={18} />
  </button>
}

function TournamentRow({ event, now, onRegister }: EventProps & { event: Tournament }) {
  const date = new Date(event.starts)
  const day = new Intl.DateTimeFormat('en-IN', { day: '2-digit', timeZone: 'Asia/Kolkata' }).format(date)
  const month = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' }).format(date)
  return <article className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-y border-rule py-4 lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-x-6">
    <time dateTime={event.starts} aria-label={eventDate(event.starts)} className="grid min-w-13 justify-items-center border-r border-rule pr-4 font-display font-bold text-terracotta lg:pr-6"><span className="text-2xl leading-none">{day}</span><span className="text-sm uppercase">{month}</span></time>
    <div><h3 className="font-display text-lg leading-tight font-bold lg:text-2xl"><a className="inline-flex min-h-11 items-center hover:underline" href={eventPath(event)}>{event.name}</a></h3><p className="text-sm text-muted">Entry fee <strong className="text-ink">{feeAmount(event)} per player</strong></p></div>
    <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-1 lg:col-span-1"><RegisterButton event={event} now={now} onRegister={onRegister} /><a className={`${link} text-muted`} href={eventPath(event)}>View details</a></div>
  </article>
}

function EventOverview({ event, now, onRegister, detail = false }: EventProps & { event: Tournament; detail?: boolean }) {
  const Heading = detail ? 'h1' : 'h2'
  return <article className="mt-6 grid items-start gap-y-5 border-t border-rule pt-6 md:grid-cols-[minmax(0,1fr)_minmax(320px,380px)] md:gap-x-8 lg:mt-9 lg:gap-x-16 lg:pt-8">
    <div className="min-w-0 md:col-start-1">
      {privatePreview && <p className="mb-2 text-note font-bold text-terracotta">Local preview</p>}
      <Heading tabIndex={detail ? -1 : undefined} className={detail ? 'font-display text-section font-bold tracking-tight' : sectionTitle}>{detail ? event.name : <a href={eventPath(event)} className="hover:underline">{event.name}</a>}</Heading>
      <p className="mt-2 text-lede"><time dateTime={event.starts}>{eventDate(event.starts)}</time></p>
    </div>
    <aside aria-label="Tournament registration" className="min-w-0 rounded-md bg-night p-7 text-paper md:col-start-2 md:row-span-2 md:row-start-1 lg:p-8">
      <h2 className="text-note font-bold text-mist">Tournament registration</h2>
      <p className="mt-2 font-display text-xl leading-tight font-bold">{event.name}</p>
      <p className="mt-5 border-t border-paper/25 pt-4 text-sm text-mist">Entry fee</p>
      <p className="mt-1 mb-5 flex flex-wrap items-baseline gap-x-2 text-mist"><strong className={`${feeType} text-gold`}>{feeAmount(event)}</strong> per player</p>
      <RegisterButton event={event} now={now} onRegister={onRegister} panel />
    </aside>
    <div className="min-w-0 md:col-start-1">
      <p className={quiet}>{event.occasion}</p>
      <dl className="mt-4 grid gap-x-4 gap-y-3 border-y border-rule py-4 sm:grid-cols-3">
        <div><dt className="text-sm font-bold text-terracotta">Reporting time</dt><dd className="mt-1">{reportingTime(event.starts)}</dd></div>
        {event.categories.map(group => <div key={group.name}><dt className="text-sm font-bold text-terracotta">{group.name}</dt><dd className="mt-1">{group.ages.join(', ')}</dd></div>)}
        {event.venue && <div className="sm:col-span-3"><dt className="text-sm font-bold text-terracotta">Venue</dt><dd className="mt-1">{event.venue}{event.directionsUrl && <> · <a className="underline" href={event.directionsUrl} target="_blank" rel="noreferrer">Directions</a></>}</dd></div>}
        {event.registrationDeadline && <div><dt className="text-sm font-bold text-terracotta">Registration deadline</dt><dd className="mt-1">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(event.registrationDeadline))} IST</dd></div>}
      </dl>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">{detail ? <CopyControl value={`${location.origin}${eventPath(event)}`} label="Copy event link" kind="Event link" /> : <a href={eventPath(event)} className={`${link} mt-1`}>View details <Icon name="arrow" size={17} /></a>}{event.brochureUrl && <a className={`${link} mt-1`} href={event.brochureUrl} target="_blank" rel="noreferrer">Brochure <Icon name="external" size={16} /></a>}</div>
      {(event.resultsAUrl || event.resultsBUrl) && <div className="mt-2 flex flex-wrap gap-x-5">{event.resultsAUrl && <a className={link} href={event.resultsAUrl} target="_blank" rel="noreferrer">Category A results <Icon name="external" size={16} /></a>}{event.resultsBUrl && <a className={link} href={event.resultsBUrl} target="_blank" rel="noreferrer">Category B results <Icon name="external" size={16} /></a>}</div>}
      {event.contact && <p className="mt-2 text-sm text-muted">Organiser contact: {event.contact}</p>}
    </div>
  </article>
}

function EventDetails({ event, now, onRegister }: EventProps & { event?: Tournament }) {
  return <div className={`${wrap} py-8 md:py-12`}><a href="/tournaments" className={link}><span className="rotate-180"><Icon name="arrow" size={17} /></span> All tournaments</a>
    {event ? <EventOverview event={event} now={now} onRegister={onRegister} detail /> : <>
      <h1 tabIndex={-1} className={`${title} mt-5`}>This event is unavailable</h1>
      <p className={`${quiet} mt-5 max-w-lg`}>This event isn’t available to view. Check the tournament page for public events and first-tournament guidance.</p>
    </>}
  </div>
}

function SampleRegistration({ event }: { event: Tournament }) {
  const [values, setValues] = useState({ player: '', age: '', mobile: '' })
  const [checked, setChecked] = useState(false)
  const [step, setStep] = useState<'details' | 'review' | 'done'>('details')
  const stage = useRef<HTMLElement>(null)
  const fields = useRef<HTMLFormElement>(null)
  const group = event.categories.find(category => category.ages.includes(values.age))
  const errors = {
    player: values.player.trim().length < 2 ? 'Enter a player name.' : '',
    age: !group ? 'Choose an age group.' : '',
    mobile: !/^(?:\+91)?[6-9]\d{9}$/.test(values.mobile.replace(/[\s()-]/g, '')) ? 'Enter a 10-digit Indian mobile number.' : '',
  }
  const input = 'mt-1 block min-h-12 w-full rounded-md border border-muted/65 bg-paper px-3 text-base aria-invalid:border-terracotta'
  useLayoutEffect(() => { stage.current?.focus() }, [step])
  function field(name: keyof typeof values) {
    const invalid = checked && Boolean(errors[name])
    return {
      id: `sample-${name}`, className: input, value: values[name],
      'aria-invalid': invalid || undefined, 'aria-describedby': invalid ? `sample-${name}-error` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues(old => ({ ...old, [name]: e.target.value })),
    }
  }
  const feedback = (name: keyof typeof values) => checked && errors[name] && <p id={`sample-${name}-error`} className="mt-1 text-sm font-bold text-terracotta">{errors[name]}</p>
  if (step === 'done') return <p ref={node => { stage.current = node }} tabIndex={-1} role="status" className="border-y border-rule py-5 font-bold">Preview complete. No entry was submitted and no payment was taken.</p>
  if (step === 'review') return <>
    <h3 ref={node => { stage.current = node }} tabIndex={-1} className={subhead}>Review entry</h3>
    <dl className="mt-4 divide-y divide-rule border-y border-rule">
      {[['Player', values.player.trim()], ['Age group', `${group?.name} · ${values.age}`], ['Parent or guardian mobile', values.mobile.trim()], ['Entry fee', `${feeAmount(event)} per player`]].map(([label, value]) => <div key={label} className="py-2"><dt className="text-sm font-bold text-muted">{label}</dt><dd className="wrap-anywhere">{value}</dd></div>)}
    </dl>
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={outlineButton} onClick={() => setStep('details')}>Edit details</button><button type="button" className={primary} onClick={() => setStep('done')}>Finish preview <Icon name="arrow" size={18} /></button></div>
  </>
  return <form ref={fields} noValidate onSubmit={e => {
    e.preventDefault()
    const first = (Object.keys(errors) as (keyof typeof errors)[]).find(key => errors[key])
    if (first) {
      setChecked(true)
      fields.current?.querySelector<HTMLElement>(`#sample-${first}`)?.focus()
    } else setStep('review')
  }}>
    <h3 ref={node => { stage.current = node }} tabIndex={-1} className={subhead}>Player details</h3>
    <p className={`${quiet} mt-1 text-sm`}>Use fictional details. Nothing is saved or sent.</p>
    <button type="button" className={`${link} underline`} onClick={() => { setValues({ player: 'Sample Player', age: event.categories[0]?.ages[0] ?? '', mobile: '9000000000' }); setChecked(false) }}>Use sample details</button>
    <div className="space-y-3">
      <div><label htmlFor="sample-player" className="text-sm font-bold">Player name</label><input {...field('player')} autoComplete="off" maxLength={80} required />{feedback('player')}</div>
      <div><label htmlFor="sample-age" className="text-sm font-bold">Age group</label><select {...field('age')} required><option value="">Select an age group</option>{event.categories.map(category => <optgroup key={category.name} label={category.name}>{category.ages.map(age => <option key={age}>{age}</option>)}</optgroup>)}</select>{feedback('age')}</div>
      <div><label htmlFor="sample-mobile" className="text-sm font-bold">Parent or guardian mobile number</label><input {...field('mobile')} type="tel" autoComplete="off" maxLength={20} required />{feedback('mobile')}</div>
    </div>
    <button type="submit" className={`${primary} mt-5 w-full`}>Review entry <Icon name="arrow" size={18} /></button>
  </form>
}

function RegistrationDialog({ event, now, onDismiss }: { event: Tournament; now: number; onDismiss: () => void }) {
  const modal = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const info = eventStatus(event, now)
  const preview = privatePreview && event.status !== 'draft' && event.status !== 'archived'
  const [draft, setDraft] = useState(() => `Hello Mathura Chess Academy, I?d like information about registration for ${event.name}.`)
  useLayoutEffect(() => {
    modal.current?.showModal()
    close.current?.focus()
  }, [])
  function dismiss() { modal.current?.close(); onDismiss() }
  return <dialog ref={modal} aria-labelledby="registration-title" onClose={onDismiss} onCancel={e => { e.preventDefault(); dismiss() }} className="fixed inset-x-0 top-auto bottom-0 m-0 max-h-[100dvh] w-full max-w-none overflow-y-auto overscroll-contain bg-paper text-ink backdrop:bg-night/65 md:inset-y-0 md:right-0 md:left-auto md:w-[465px]">
    <div className="p-5 pb-[max(20px,env(safe-area-inset-bottom))] md:p-8">
      <div className="flex items-center justify-between gap-2"><h2 id="registration-title" className={subhead}>Tournament registration</h2><button ref={close} type="button" aria-label="Close registration" className="grid size-11 shrink-0 place-items-center" onClick={dismiss}><Icon name="close" /></button></div>
      <div className="mt-2 mb-5 border-b border-rule pb-4">
        {preview && <p className="mb-2 text-sm font-bold text-terracotta">Preview only · Use sample details</p>}
        <p className="font-display text-lg leading-tight font-bold">{event.name}</p>
        <p className="mt-1 text-sm text-muted">{eventDate(event.starts)}</p>
        <p className="mt-1 text-sm font-bold">Entry fee {feeAmount(event)} per player</p>
      </div>
      {preview ? <SampleRegistration event={event} />
        : info.action === 'form' ? <><a href={info.url} target="_blank" rel="noreferrer" className={`${primary} w-full`}>Continue to registration form <Icon name="external" size={18} /></a><p className={`${quiet} mt-3`}>Opening the organiser’s form does not confirm an entry.</p></>
        : info.action === 'enquiry' ? <Enquiry value={draft} update={setDraft} label="Contact the event organiser" />
        : <p role="status">{info.status}</p>}
      <button type="button" className={`${link} mt-3 underline`} onClick={dismiss}>Close panel</button>
    </div>
  </dialog>
}

function Visit({ onNavigate }: { onNavigate: (href: string, ctx: Context) => void }) {
  return <div className={`${wrap} py-9 text-paper md:py-[62px]`}>
    <h1 tabIndex={-1} className={title}>Visit us in Mathura<SquareStop /></h1>
    <div className="mt-7 grid gap-7 border-t border-paper/20 pt-6 md:mt-12 md:grid-cols-[1.13fr_.87fr] md:gap-0 md:pt-12">
      <section className="min-w-0 md:pr-8">
        <address className="not-italic"><h2 className={subhead}>{address[0]}</h2><p className="mt-3 text-lede text-mist md:mt-4">{address[1]}<br />{address[2]}</p></address>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 md:mt-9"><a href={maps} target="_blank" rel="noreferrer" className={gold}>Open in Google Maps <Icon name="external" size={17} /></a><CopyControl value={address.join('\n')} label="Copy address" kind="Address" /></div>
      </section>
      <section className="min-w-0 border-t border-paper/20 pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-10 lg:pl-[70px]">
        <ContactProfile inverse />
        <p className="mt-5 max-w-[425px] leading-relaxed text-mist md:mt-8 md:text-lg">Regular coaching is Monday to Thursday, with two batches between 4 and 6 pm. Contact the academy to arrange a visit.</p>
        <a href={emailHref} className="mt-3 inline-flex min-h-11 items-center break-all font-semibold underline underline-offset-4 md:mt-6">{email}</a>
        <div><a href="/admissions" className={`${link} text-gold`} onClick={e => { if (plainClick(e)) { e.preventDefault(); onNavigate('/admissions', { intent: 'visit' }) } }}>Arrange a visit <Icon name="arrow" size={17} /></a></div>
      </section>
    </div>
  </div>
}

const faqs: { id: string; question: string; answer: ReactNode }[] = [
  { id: 'start', question: 'Can my child start from scratch?', answer: 'Yes. Beginners can start with how each piece moves, learn the rules at the board and build up from there.' },
  { id: 'batch', question: 'When are regular classes held?', answer: <>{schedule.days} are regular coaching days, with {schedule.window.toLowerCase()}. Exact individual batch slots are not published.</> },
  { id: 'fees', question: 'What does the monthly fee include?', answer: <>{schedule.fee} per month covers regular coaching and weekend practice sessions. {schedule.enrolledTournamentBenefit} Separately listed tournaments can have their own entry fee; check the event details.</> },
  { id: 'weekends', question: 'What happens on weekends?', answer: <>{schedule.weekendDetails} {schedule.enrolledTournamentBenefit}</> },
  { id: 'age', question: 'What ages can join?', answer: 'Classes are for ages 4–19.' },
  { id: 'location', question: 'Where are classes held?', answer: <>{address.join(', ')}. <a className={link} href="/visit">Directions and visit details <Icon name="arrow" size={17} /></a></> },
  { id: 'tournament-fees', question: 'How do I register for a tournament?', answer: <>Open the tournament page to see its categories, configured fee, deadline and registration method. Some events use the academy form; others link to an external event site. <a className={link} href="/tournaments">View tournaments <Icon name="arrow" size={17} /></a></> },
]

function FAQ({ fee }: { fee: boolean }) {
  return <div className={`${wrap} py-9 md:py-[60px]`}>
    <h1 tabIndex={-1} className={title}>Parent FAQs</h1>
    <div className="mt-6 grid gap-7 md:grid-cols-[.68fr_1.32fr] md:gap-12 lg:gap-20">
      <aside className="order-last pt-2 md:order-first md:pt-4"><h2 className={subhead}>More questions?</h2><p className={`${quiet} mt-3 max-w-[365px]`}>The academy schedule, fees, location and tournament information are on this site.</p><a href="/admissions" className={`${primary} mt-5 min-w-[145px] md:mt-8`}>Admissions <Icon name="arrow" size={18} /></a></aside>
      <section aria-label="Parent questions">
        <div className="border-t border-rule">{faqs.map(({ id, question, answer }) => <details id={id} key={id} name="parent-questions" open={id === (fee ? 'fees' : 'start')} className="group border-b border-rule">
          <summary className="flex min-h-[58px] list-none items-center justify-between gap-3 py-3 text-lg font-semibold md:min-h-[68px] md:text-xl [&::-webkit-details-marker]:hidden">{question}<span className="group-open:hidden"><Icon name="plus" /></span><span className="hidden group-open:block"><Icon name="minus" /></span></summary>
          <div className={`${quiet} max-w-[630px] pb-5 pr-7`}>{answer}</div>
        </details>)}</div>
        <a href="/classes" className={`${link} mt-3`}>See classes &amp; fees <Icon name="arrow" size={17} /></a>
      </section>
    </div>
  </div>
}

function plainClick(e: MouseEvent) { return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey }

export default function App() {
  const [eventList, setEventList] = useState<Tournament[]>(initialEvents)
  const [route, setRoute] = useState(readEntry)
  const [now, setNow] = useState(Date.now)
  const [registering, setRegistering] = useState<Tournament | null>(null)
  const registerTrigger = useRef<HTMLButtonElement>(null)
  const [level, setLevel] = useState<Level>('')
  const [manualDraft, setManualDraft] = useState<{ text: string; source: string } | null>(null)
  const [eventMessage, setEventMessage] = useState(tournamentDraft)
  const main = useRef<HTMLElement>(null)
  const current = useRef(route)
  const entries = useRef(new Map<string, Entry>())
  const positions = useRef(new Map<string, number>())
  const restoring = useRef(false)
  const focusedRouteKey = useRef(route.key)
  const event = eventList.find(item => route.path === eventPath(item))
  const coach = route.path.startsWith('/coaches/') ? coachProfiles.find(item => route.path === `/coaches/${item.slug}`) : undefined
  const detail = route.path.startsWith('/tournaments/')
  const dark = route.path === '/practice' || route.path === '/visit'

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    let active = true
    const refreshEvents = () => fetch('/api/events').then(response => response.ok ? response.json() : null).then(result => {
      if (active && Array.isArray(result?.events)) setEventList(result.events)
    }).catch(() => {})
    void refreshEvents()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshEvents()
    }, 60000)
    return () => { active = false; clearInterval(timer) }
  }, [])
  const onRegister: Register = (selected, trigger) => {
    const currentTime = Date.now()
    setNow(currentTime)
    if (eventStatus(selected, currentTime).action === 'none') return
    registerTrigger.current = trigger
    setRegistering(selected)
  }
  function dismissRegistration() {
    const trigger = registerTrigger.current
    if (!trigger) return
    registerTrigger.current = null
    setRegistering(null)
    if (trigger.isConnected) trigger.focus({ preventScroll: true })
    else main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }
  function setEntry(next: Entry) { current.current = next; entries.current.set(next.key, next); setRegistering(null); setRoute(next) }
  function navigate(href: string, context: Context = {}) {
    const url = new URL(href, location.href)
    positions.current.set(current.current.key, window.scrollY)
    const next: Entry = { key: entryKey(), path: url.pathname, hash: url.hash, ...context }
    history.pushState({ mathura: { key: next.key } }, '', url.pathname + url.hash)
    restoring.current = false
    setEntry(next)
  }
  useLayoutEffect(() => {
    const originalRestoration = history.scrollRestoration
    history.scrollRestoration = 'manual'
    const old = current.current
    if (old.path === '/' && legacy[old.hash]) {
      const next = { ...old, path: legacy[old.hash], hash: '' }
      history.replaceState({ mathura: { key: next.key } }, '', next.path)
      setEntry(next)
    } else {
      history.replaceState({ mathura: { key: old.key } }, '')
      entries.current.set(old.key, old)
    }
    function onPop() {
      positions.current.set(current.current.key, window.scrollY)
      let next = readEntry()
      if (next.path === '/' && legacy[next.hash]) {
        next = { ...next, path: legacy[next.hash], hash: '' }
        history.replaceState({ mathura: { key: next.key } }, '', next.path)
      }
      restoring.current = true
      setEntry(entries.current.get(next.key) ?? next)
    }
    window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('popstate', onPop); history.scrollRestoration = originalRestoration }
  }, [])

  useEffect(() => {
    const title = `${event?.name ?? (coach ? `${coach.name} · Achievements` : undefined) ?? pageTitle[route.path] ?? (detail ? 'Event unavailable' : route.path.startsWith('/registration-status/') ? 'Private entry status' : 'Page not found')} | ${academy}`
    document.title = title
    const privateRoute = route.path === '/organiser' || route.path.startsWith('/registration-status/') || (detail && !event)
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]')
    const publicOrigin = import.meta.env.VITE_PUBLIC_SITE_URL?.replace(/\/$/, '')
    const isPublicOrigin = Boolean(publicOrigin && location.origin === publicOrigin)
    if (robots) robots.content = privateRoute || !isPublicOrigin ? 'noindex, nofollow' : 'index, follow'
    const description = route.path === '/' ? 'Chess classes at our academy in Mahavidhya Colony, Mathura, for ages 4–19. Regular coaching is Monday to Thursday, with weekend practice sessions.'
      : route.path === '/tournaments' ? 'See upcoming chess tournaments in Mathura, event details, player lists and registration information.'
      : detail && event ? `${event.name} in Mathura. Check the schedule, categories, player list and registration details.`
      : route.path === '/classes' ? 'Chess classes at our academy in Mahavidhya Colony, Mathura, for ages 4–19. See monthly coaching, weekend practice and tournament information.'
      : route.path === '/coaches' || coach ? 'Meet Mathura Chess Academy coaches and explore their chess credentials and tournament results.'
      : pageTitle[route.path] ? `${pageTitle[route.path]} at Mathura Chess Academy.` : ''
    const descriptionTag = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    if (descriptionTag && description) descriptionTag.content = description
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (canonical && isPublicOrigin && !privateRoute) canonical.href = `${publicOrigin}${route.path}`
    else if (canonical) canonical.removeAttribute('href')
  }, [event?.name, coach?.name, route.path, detail])

  useLayoutEffect(() => {
    if (focusedRouteKey.current === route.key) return
    focusedRouteKey.current = route.key
    main.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
    window.scrollTo(0, restoring.current ? positions.current.get(route.key) ?? 0 : 0)
  }, [route])

  function follow(e: MouseEvent<HTMLDivElement>) {
    if (e.defaultPrevented || !plainClick(e)) return
    const anchor = (e.target as Element).closest('a[href]')
    const href = anchor?.getAttribute('href')
    if (!href?.startsWith('/') || href.startsWith('//') || anchor?.getAttribute('target')) return
    e.preventDefault()
    navigate(href)
  }
  const page = route.path === '/' ? <Home events={eventList} onNavigate={navigate} now={now} onRegister={onRegister} /> : route.path === '/classes' ? <Classes level={level} onLevel={setLevel} onNavigate={navigate} />
    : route.path === '/about' ? <About /> : route.path === '/coaches' ? <Coaches /> : coach ? <CoachProfile key={coach.slug} coach={coach} /> : route.path === '/practice' ? <Practice />
    : route.path === '/admissions' ? <Admissions route={route} manual={manualDraft} setManual={setManualDraft} />
    : route.path === '/tournaments' ? <TournamentIndex events={eventList} />
    : route.path === '/visit' ? <Visit onNavigate={navigate} /> : route.path === '/faq' ? <FAQ fee={route.hash === '#fees'} />
    : route.path === '/organiser' ? <Organiser />
    : route.path.startsWith('/registration-status/') ? <RegistrationStatus token={route.path.split('/').at(-1) || ''} />
    : detail ? <TournamentRoute slug={route.path.slice('/tournaments/'.length)} events={eventList} /> : <div className={`${wrap} py-14`}><h1 tabIndex={-1} className={title}>Page not found</h1><a href="/" className={`${link} mt-5`}>Return home <Icon name="arrow" /></a></div>
  return <div onClick={follow} className="flex min-h-dvh min-w-0 flex-col">
    <a href="#main" className="sr-only z-50 rounded bg-gold px-4 py-3 text-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
    <Header path={route.path} />
    <main key={route.key} ref={main} id="main" tabIndex={-1} className={`min-w-0 flex-1 ${dark ? 'bg-night' : 'bg-paper'}`}>{page}</main>
    <Footer />
    {registering && <RegistrationDialog event={registering} now={now} onDismiss={dismissRegistration} />}
  </div>
}
