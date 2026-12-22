import './PauseScreen.css'

export default function PauseScreen() {
  return (
    <main className="pause-screen" lang="pt-BR" aria-labelledby="pause-title">
      <div className="pause-message">
        <svg className="pause-trophy" viewBox="0 0 120 100" fill="none" aria-hidden="true">
          <g stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
            <path d="M30 20H12Q12 48 40 50M90 20H108Q108 48 80 50"/>
            <path fill="#c89b3c17" d="M56 11H28Q29 54 54 63L60 45 48 39 61 25ZM68 11H92Q91 54 62 63L70 41 58 36 71 24Z"/>
            <path d="M55 68V74L44 84H76L65 74V68M39 90H81"/>
            <path d="M16 61L9 66M25 68L22 75M104 61L111 66M95 68L98 75" opacity=".6"/>
          </g>
        </svg>
        <div className="pause-brand">Ranking Baiuca</div>
        <h1 id="pause-title">O site foi desfeito.</h1>
        <p>Por culpa de todos aqueles que não conseguem decorar a sua senha, que é <strong>“BAIUCA”</strong>, e seu e-mail, que é literalmente seu <strong>nickname + @baiuca.com</strong>.</p>
        <p className="pause-signoff">Parabéns aos envolvidos, passar bem.</p>
      </div>
    </main>
  )
}
