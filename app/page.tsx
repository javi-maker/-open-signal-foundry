const linesOfEffort = [
  {
    index: "01",
    title: "Research",
    description:
      "Source-backed investigations, technical notes, and working models built to remain inspectable.",
    label: "Evidence",
  },
  {
    index: "02",
    title: "Systems",
    description:
      "Decision infrastructure, agentic workflows, and interfaces that turn analysis into repeatable action.",
    label: "Structure",
  },
  {
    index: "03",
    title: "Field Notes",
    description:
      "Lessons from implementation: what held, what broke, and what changed after contact with reality.",
    label: "Learning",
  },
];

const readiness = [
  ["Clean baseline", "Established"],
  ["Deterministic install", "Verified"],
  ["Production build gate", "Included"],
  ["Secret-safe defaults", "Included"],
  ["Large-file preflight", "Included"],
  ["Public documentation", "Established"],
];

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Open Signal Foundry home">
          <span className="brand-mark" aria-hidden="true">
            OSF
          </span>
          <span>Open Signal Foundry</span>
        </a>
        <nav className="site-nav" aria-label="Primary navigation">
          <a href="#intent">Intent</a>
          <a href="#architecture">Architecture</a>
          <a href="#readiness">Readiness</a>
        </nav>
        <a
          className="header-link"
          href="https://github.com/javi-maker/-open-signal-foundry"
          target="_blank"
          rel="noreferrer"
        >
          GitHub <span aria-hidden="true">↗</span>
        </a>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="pulse" aria-hidden="true" /> Public systems lab ·
            Baseline active
          </p>
          <h1>
            Build the signal.
            <br />
            Preserve the evidence.
            <br />
            <span>Ship what survives contact.</span>
          </h1>
          <p className="hero-deck">
            A public working surface for research systems, applied AI, and
            decision infrastructure. This first release establishes the clean
            baseline for the larger body of work moving in behind it.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#intent">
              Enter the foundry <span aria-hidden="true">↓</span>
            </a>
            <a
              className="button button-secondary"
              href="https://github.com/javi-maker/-open-signal-foundry"
              target="_blank"
              rel="noreferrer"
            >
              View public work <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>

        <aside className="hero-panel" aria-label="Launch status">
          <div className="panel-topline">
            <span>Foundry status</span>
            <span className="status-live">Active</span>
          </div>
          <div className="signal-plot" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <dl className="panel-metrics">
            <div>
              <dt>Repository baseline</dt>
              <dd>Ready</dd>
            </div>
            <div>
              <dt>Public source handoff</dt>
              <dd>Live</dd>
            </div>
            <div>
              <dt>Mass import posture</dt>
              <dd>Ready</dd>
            </div>
          </dl>
          <p className="panel-note">
            Establish identity first. Move the larger system only after the
            receiving surface is observable, reversible, and clean.
          </p>
        </aside>
      </section>

      <section className="section intent" id="intent">
        <div className="section-heading">
          <p className="section-number">01 / Intent</p>
          <h2>One surface. Three lines of effort.</h2>
          <p>
            The foundry keeps original evidence, system design, and field
            learning close enough to challenge one another.
          </p>
        </div>
        <div className="effort-grid">
          {linesOfEffort.map((effort) => (
            <article className="effort-card" key={effort.index}>
              <div className="effort-meta">
                <span>{effort.index}</span>
                <span>{effort.label}</span>
              </div>
              <h3>{effort.title}</h3>
              <p>{effort.description}</p>
              <span className="card-arrow" aria-hidden="true">
                ↗
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="section architecture" id="architecture">
        <div className="architecture-copy">
          <p className="section-number">02 / Architecture</p>
          <h2>A chain of custody for ideas.</h2>
          <p>
            Every useful output should retain a path back to the source, the
            reasoning that shaped it, and the decision it was built to support.
          </p>
        </div>
        <ol className="architecture-flow">
          <li>
            <span className="flow-index">A</span>
            <div>
              <p className="flow-label">Observe</p>
              <h3>Evidence</h3>
              <p>Capture the source and its limits.</p>
            </div>
          </li>
          <li>
            <span className="flow-index">B</span>
            <div>
              <p className="flow-label">Orient</p>
              <h3>Structure</h3>
              <p>Expose assumptions and relationships.</p>
            </div>
          </li>
          <li>
            <span className="flow-index">C</span>
            <div>
              <p className="flow-label">Act</p>
              <h3>Decision</h3>
              <p>Ship an artifact that can be tested.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="section readiness" id="readiness">
        <div className="section-heading compact">
          <p className="section-number">03 / Readiness</p>
          <h2>Built to receive the larger push.</h2>
          <p>
            The baseline favors explicit boundaries, deterministic checks, and
            a reversible import sequence over a single opaque upload.
          </p>
        </div>
        <div className="readiness-table" role="list" aria-label="Repository readiness">
          {readiness.map(([label, status], index) => (
            <div className="readiness-row" role="listitem" key={label}>
              <span className="row-index">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="row-label">{label}</span>
              <span className="row-status">{status}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="closing">
        <p className="section-number">Next release</p>
        <h2>The baseline is the beginning, not the product.</h2>
        <p>
          Research, systems, and implementation notes will enter the public
          repository in controlled, reviewable waves.
        </p>
        <a
          className="button button-light"
          href="https://github.com/javi-maker/-open-signal-foundry"
          target="_blank"
          rel="noreferrer"
        >
          Follow the work on GitHub <span aria-hidden="true">↗</span>
        </a>
      </section>

      <footer>
        <a className="brand footer-brand" href="#top">
          <span className="brand-mark" aria-hidden="true">
            OSF
          </span>
          <span>Open Signal Foundry</span>
        </a>
        <p>Research systems · Applied AI · Decision infrastructure</p>
        <p>Established 2026</p>
      </footer>
    </main>
  );
}
