import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect, useEffectEvent } from 'react'
import { Link, NavLink, Route, Routes, useLocation, useNavigate, type Location } from 'react-router-dom'
import { KanaChart, KanaReference } from './KanaChart'
import type { Script } from './data/kana'
import { GamesPage } from './GamesPage'
import { CustomCardsPage } from './CustomCardsPage'
import { useHistory } from './history'
import { MemorizePage } from './MemorizePage'
import { ParticleGuide, ParticleReference } from './ParticleGuide'
import { DailyGoal, ReviewPage, SettingsPage, StatsPage } from './ProgressPages'
import { StudyResult, StudySession, StudySetup } from './StudyPages'
import { WordsPage, WritingPage } from './WritingPage'
import { VerbPracticePage } from './VerbPracticePage'

const navigation = [
  { path: '/', label: '홈', icon: 'M3 10 12 3l9 7v10H3z M9 20v-6h6v6' },
  { path: '/memorize', label: '암기', icon: 'M6 3h13v16H6z M3 6v16h13 M9 8h7 M9 12h5' },
  { path: '/games', label: '게임', icon: 'M7 7h10a4 4 0 0 1 4 4l1 5a2 2 0 0 1-3 2l-4-3H9l-4 3a2 2 0 0 1-3-2l1-5a4 4 0 0 1 4-4z M6 11h4 M8 9v4 M16 10h.01 M18 12h.01' },
  { path: '/stats', label: '통계', icon: 'M4 4v16h16 M8 16v-4 M13 16V7 M18 16V9' },
  { path: '/settings', label: '설정', icon: 'M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4' },
]

function Home() {
  const history = useHistory()
  return (
    <section aria-labelledby="home-title">
      <header className="home-intro">
        <h1 id="home-title">일본어 암기 카드</h1>
        <p>히라가나·가타카나부터 기초 단어와 문장까지.</p>
        <div className="home-card-actions">
          <Link className="action primary" to="/memorize">암기 카드 시작 <span aria-hidden="true">→</span></Link>
          <Link className="action" to="/memorize?view=vocabulary">기초 단어장 목록</Link>
        </div>
      </header>
      <section className="home-options stack" aria-labelledby="kana-practice">
      <h2 id="kana-practice">학습과 연습</h2>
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
        <Link className="script-card" to="/particles">
          <span className="script-glyph" lang="ja" aria-hidden="true">は</span>
          <span><strong>회화 조사</strong><small>문장에 자주 붙는 조사와 예문</small></span>
          <span className="card-arrow" aria-hidden="true">→</span>
        </Link>
        <Link className="script-card" to="/memorize?view=counting">
          <span className="script-glyph" lang="ja" aria-hidden="true">数</span>
          <span><strong>조수사·숫자 세기</strong><small>사람·물건을 세는 법과 날짜·시간 읽기</small></span>
          <span className="card-arrow" aria-hidden="true">→</span>
        </Link>
        <Link className="script-card" to="/verbs">
          <span className="script-glyph" lang="ja" aria-hidden="true">動</span>
          <span><strong>동사 연습</strong><small>1·2·3그룹 활용과 있다·없다</small></span>
          <span className="card-arrow" aria-hidden="true">→</span>
        </Link>
        <div className="game-menu form-grid" aria-label="연습 메뉴">
          <Link className="action" to="/study">가나 퀴즈</Link>
          <Link className="action" to="/review">가나 복습</Link>
          <Link className="action" to="/writing">쓰기 연습</Link>
          <Link className="action" to="/words">단어 읽기</Link>
        </div>
      </section>
      {history.error ? <p role="alert">{history.error}</p>
        : history.loading ? <p role="status" className="muted home-options">학습 기록을 읽는 중…</p>
          : <div className="home-options"><DailyGoal attempts={[...history.attempts, ...history.vocabularyAttempts]} /></div>}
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
  const overlay = location.state as { kanaReference?: Script; particleReference?: boolean; background?: Location } | null
  const kanaReference = location.pathname === '/kana' && overlay?.background ? overlay.kanaReference : undefined
  const particleReference = location.pathname === '/particles' && !!overlay?.background && overlay.particleReference === true
  const referenceOpen = !!kanaReference || particleReference
  const page = referenceOpen && overlay?.background ? overlay.background : location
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
        <nav className="brand-shortcuts" aria-label="학습 참고 바로가기">
          <Link to="/kana" state={{ kanaReference: 'hiragana', background: page }} aria-haspopup="dialog"
            aria-label="히라가나 문자표" aria-current={chartScript === 'hiragana' ? 'page' : undefined}>
            <span lang="ja" aria-hidden="true">あ</span>
          </Link>
          <Link to="/kana?script=katakana" state={{ kanaReference: 'katakana', background: page }} aria-haspopup="dialog"
            aria-label="가타카나 문자표"
            aria-current={chartScript === 'katakana' ? 'page' : undefined}>
            <span lang="ja" aria-hidden="true">ア</span>
          </Link>
          <Link className="particle-shortcut" to="/particles" aria-label="회화 조사" aria-haspopup="dialog"
            aria-current={pathname === '/particles' ? 'page' : undefined} replace={pathname === '/particles'}
            state={pathname === '/particles' ? undefined : { particleReference: true, background: page }}><span lang="ja">助詞</span></Link>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="app-main flex-1">
        <Routes location={page}>
          <Route path="/" element={<Home />} />
          <Route path="/kana" element={<KanaChart />} />
          <Route path="/particles" element={<ParticleGuide />} />
          <Route path="/verbs" element={<VerbPracticePage />} />
          <Route path="/memorize" element={<MemorizePage referenceOpen={referenceOpen} />} />
          <Route path="/study" element={<StudySetup />} />
          <Route path="/study/flashcard" element={<StudySession />} />
          <Route path="/study/quiz" element={<StudySession />} />
          <Route path="/study/result" element={<StudyResult />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/settings/cards/words" element={<CustomCardsPage key="words" kind="words" />} />
          <Route path="/settings/cards/sentences" element={<CustomCardsPage key="sentences" kind="sentences" />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/writing" element={<WritingPage />} />
          <Route path="/words" element={<WordsPage />} />
          <Route path="*" element={<PageNotice title="페이지를 찾을 수 없어요" message="주소를 확인해 주세요." />} />
        </Routes>
      </main>
      <nav className="bottom-nav grid grid-cols-5" aria-label="주요 메뉴">
        {navigation.map(({ path, label, icon }) => (
          <NavLink end={path !== '/settings'} to={path} key={path}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={icon} />
            </svg>
            {label}
          </NavLink>
        ))}
      </nav>
      {kanaReference && <KanaReference key={location.key} initialScript={kanaReference} close={() => void navigate(-1)} />}
      {particleReference && <ParticleReference key={location.key} close={() => void navigate(-1)} />}
    </div>
  )
}
