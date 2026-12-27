import Calendar from '../components/calendar';

const legacyUrl = "https://daddybearrok.github.io/houstonkinkcal/";

export default function Home() {
  return (
    <main className="shell">
      <header className="site-header">
        <a href="/" className="wordmark" aria-label="HKC home">HKC<span>.</span></a>
        <div className="header-actions"><span className="environment">Development preview</span><a className="directory-link" href="#organizations">Organizations</a><a className="legacy-link" href={legacyUrl}>Subscribe Now ↗</a></div>
      </header>
      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">Houston · Central time</p>
        <h1 id="hero-title">Houston Kink Calendar<span>.</span></h1>
        <p>Discover community events across Houston.</p>
      </section>
      <aside className="demo-banner"><strong>Development preview</strong> — Imported legacy calendar and organization data. Use the date selector to browse historical events. The existing live calendar and subscriptions remain on the original site.</aside>
      <Calendar/>
      <footer>Houston Kink Calendar <span>·</span> <a href={legacyUrl+"online_view.html"}>Original live calendar</a></footer>
    </main>
  );
}
