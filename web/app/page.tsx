import Calendar from '../components/calendar';

const legacyUrl = "https://daddybearrok.github.io/houstonkinkcal/";

export default function Home() {
  return (
    <main className="shell">
      <header className="site-header">
        <a href="/" className="wordmark" aria-label="HKC home">HKC<span>.</span></a>
        <div className="header-actions"><span className="environment">Development preview</span><a className="legacy-link" href={legacyUrl}>Live calendar ↗</a></div>
      </header>
      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">Houston · Central time</p>
        <h1 id="hero-title">Houston Kink Calendar<span>.</span></h1>
        <p>Discover community events across Houston.</p>
      </section>
      <aside className="demo-banner"><strong>Development preview</strong> — Sample events are fictional. The current public calendar and subscriptions remain on the original site.</aside>
      <Calendar/>
      <footer>Houston Kink Calendar <span>·</span> Community event discovery and subscriptions</footer>
    </main>
  );
}
