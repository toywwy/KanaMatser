import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect, useEffectEvent } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, type Location } from 'react-router-dom'
import { KanaChart, KanaReference } from './KanaChart'
import type { Script } from './data/kana'
import { GamesPage } from './GamesPage'
import { useHistory } from './history'
import { MemorizePage } from './MemorizePage'
import { DailyGoal, ReviewPage, SettingsPage, StatsPage } from './ProgressPages'
import { StudyResult, StudySession, StudySetup } from './StudyPages'
import { WordsPage, WritingPage } from './WritingPage'

const navigation = [
  { path: '/', label: '홈', icon: 'M3 10 12 3l9 7v10H3z M9 20v-6h6v6' },
  { path: '/kana', label: '문자표', icon: 'M4 4h16v16H4z M4 10h16 M4 15h16 M10 4v16' },
  { path: '/review', label: '복습', icon: 'M3 10a9 9 0 1 1 2 8 M3 4v6h6 M12 7v5l3 2' },
  { path: '/stats', label: '통계', icon: 'M4 4v16h16 M8 16v-4 M13 16V7 M18 16V9' },
  { path: '/settings', label: '설정', icon: 'M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4' },
]

function Home() {
  const history = useHistory()
  return (
    <section aria-labelledby="home-title">
      <header className="home-intro">
        <h1 id="home-title">가나 노트</h1>
        <p>일본어 기본 92자부터 읽기, 듣기, 쓰기까지.</p>
        <div className="action-row"><Link className="action primary" to="/memorize">암기 카드 <span aria-hidden="true">→</span></Link>
          <Link className="action" to="/study">학습 시작</Link>
          <Link className="action" to="/review">오늘의 복습</Link></div>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <Link className="script-card" to="/kana">
          <span className="script-glyph" lang="ja" aria-hidden="true">あ</span>
          <span><strong>히라가나</strong><small>기본 46자</small></span>
          <span className="card-arrow" aria-hidden="true">→</span>
        </Link>
        <Link className="script-card" to="/kana?script=katakana">
          <span className="script-glyph" lang="ja" aria-hidden="true">ア</span>
          <span><strong>가타카나</strong><small>기본 46자</small></span>
          <span className="card-arrow" aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="home-options stack">
        <div className="game-menu form-grid" aria-label="연습 메뉴">
          <Link className="action" to="/games">게임</Link>
          <Link className="action" to="/writing">쓰기 연습</Link>
          <Link className="action" to="/words">단어 읽기</Link>
        </div>
        {history.error ? <p role="alert">{history.error}</p>
          : history.loading ? <p role="status" className="muted">학습 기록을 읽는 중…</p> : <DailyGoal attempts={history.attempts} />}
      </div>
    </section>
  )
}

function PageNotice({ title, message }: { title: string; message: string }) {
  return (
    <section className="placeholder">
      <h1>{title}</h1>
      <p>{message}</p>
      <Link className="text-link" to="/kana">기본 문자표 보기 <span aria-hidden="true">→</span></Link>
    </section>
  )
}

export function App() {
  const location = useLocation()
  const overlay = location.state as { kanaReference?: Script; background?: Location } | null
  const referenceOpen = location.pathname === '/kana' && !!overlay?.kanaReference && !!overlay.background
  const page = referenceOpen ? overlay.background! : location
  const { pathname, search } = page
  const navigate = useNavigate()
  const chartScript = pathname === '/kana'
    ? new URLSearchParams(search).get('script') === 'katakana' ? 'katakana' : 'hiragana'
    : undefined
  const handleBack = useEffectEvent(() => {
    const dialog = Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1)
    if (dialog) {
      dialog.close()
    } else if (window.history.state?.idx > 0) {
      void navigate(-1)
    } else if (pathname !== '/') {
      void navigate('/', { replace: true })
    }
  })
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return
    let active = true
    const listener = CapacitorApp.addListener('backButton', () => {
      if (active) handleBack()
    })
    return () => {
      active = false
      void listener.then(subscription => subscription.remove())
    }
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return (
    <div className="app-shell mx-auto flex min-h-dvh w-full flex-col">
      <a className="skip-link" href="#main" onClick={event => {
        event.preventDefault()
        document.getElementById('main')?.focus()
      }}>본문으로 건너뛰기</a>
      <header className="brand-bar">
        <Link className="brand" to="/">
          <span lang="ja" aria-hidden="true">か</span>Kana Master
        </Link>
        <nav className="brand-shortcuts" aria-label="문자표 바로가기">
          <Link to="/kana" state={{ kanaReference: 'hiragana', background: page }} aria-haspopup="dialog"
            aria-label="히라가나 문자표" aria-current={chartScript === 'hiragana' ? 'page' : undefined}>
            <span lang="ja" aria-hidden="true">あ</span>
          </Link>
          <Link to="/kana?script=katakana" state={{ kanaReference: 'katakana', background: page }} aria-haspopup="dialog"
            aria-label="가타카나 문자표"
            aria-current={chartScript === 'katakana' ? 'page' : undefined}>
            <span lang="ja" aria-hidden="true">ア</span>
          </Link>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="app-main flex-1">
        <Routes location={page}>
          <Route path="/" element={<Home />} />
          <Route path="/kana" element={<KanaChart />} />
          <Route path="/memorize" element={<MemorizePage referenceOpen={referenceOpen} />} />
          <Route path="/study" element={<StudySetup />} />
          <Route path="/study/flashcard" element={<StudySession />} />
          <Route path="/study/quiz" element={<StudySession />} />
          <Route path="/study/result" element={<StudyResult />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/writing" element={<WritingPage />} />
          <Route path="/words" element={<WordsPage />} />
          <Route path="*" element={<PageNotice title="페이지를 찾을 수 없어요" message="주소를 확인해 주세요." />} />
        </Routes>
      </main>
      <nav className="bottom-nav grid grid-cols-5" aria-label="주요 메뉴">
        {navigation.map(({ path, label, icon }) => (
          <NavLink end to={path} key={path}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={icon} />
            </svg>
            {label}
          </NavLink>
        ))}
      </nav>
      {referenceOpen && <KanaReference key={location.key} initialScript={overlay.kanaReference!} close={() => void navigate(-1)} />}
    </div>
  )
}
