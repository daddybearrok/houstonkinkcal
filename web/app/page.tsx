const legacyUrl = "https://daddybearrok.github.io/houstonkinkcal/";
const featureUrl = "https://github.com/daddybearrok/houstonkinkcal/tree/development/project-docs";

export default function Home() {
  return (
    <main className="shell">
      <header className="site-header">
        <span className="wordmark">HKC<span>.</span></span>
        <span className="environment">Development preview</span>
      </header>
      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">Houston Kink Calendar · 2.0</p>
        <h1 id="hero-title">Your community.<br/>Your calendar.</h1>
        <p>We’re preparing the next generation of Houston’s community calendar. The existing calendar and subscription links remain active.</p>
        <div className="actions">
          <a className="primary" href={legacyUrl}>Open the live calendar</a>
          <a className="secondary" href={featureUrl}>Project documentation</a>
        </div>
      </section>
      <section className="status" aria-labelledby="status-title">
        <h2 id="status-title">Development foundation</h2>
        <dl>
          <div><dt>Public calendar</dt><dd>Existing site remains live</dd></div>
          <div><dt>Data connection</dt><dd>Not connected to production</dd></div>
          <div><dt>New features</dt><dd>Under development</dd></div>
        </dl>
      </section>
      <footer>Houston Kink Calendar <span>·</span> Community event discovery and subscriptions</footer>
    </main>
  );
}
