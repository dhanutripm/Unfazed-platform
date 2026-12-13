
import { Link } from 'react-router-dom';
import { Navbar, Footer, SectionTitle } from '../components/common';

const concerns = [
  ['01', 'Anxiety & stress', 'When your thoughts feel difficult to quiet.'],
  ['02', 'Low mood', 'Find a way forward when life feels overwhelming.'],
  ['03', 'Personal relationships', 'Create stronger connections and understand your patterns.'],
  ['04', 'Past experiences', 'Explore difficult memories at a pace that feels right.'],
  ['05', 'Loss & transitions', 'Find support while navigating life changes.'],
  ['06', 'Emotional exhaustion', 'Make room for rest, balance and self-understanding.']
];

const services = [
  ['One-to-one therapy', 'Personalised conversations centred around your experiences.', '01'],
  ['Support for teens', 'A supportive environment for young people facing life changes.', '02'],
  ['Relationship counselling', 'Explore communication, trust and healthier ways to connect.', '03']
];

const therapists = [
  ['Ashmita Singh', 'Counselling Psychologist', '4.8'],
  ['Sanskriti Sharma', 'Psychologist', '4.7'],
  ['Aadya Mehta', 'Therapist', '4.6']
];

export default function Home() {
  return (
    <>
      <Navbar />

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <i /> A SPACE FOR YOUR PERSONAL GROWTH
            </div>

            <h1>
  Come back to yourself.<br />
  <em>Heal what hurts.</em><br />
  Grow into who you are.
</h1>
            <p>
              Every relationship begins with the relationship you have with yourself.
              Take time to understand your emotions, discover the patterns that shape
              your life and move towards connections that feel healthier.
            </p>

            <div className="hero-actions">
              <a className="btn dark" href="#therapists">
                Meet your therapist ↗
              </a>
              <a className="btn outline" href="#how">
                Discover our approach
              </a>
            </div>

            <div className="trust-row">
              <span>✓ Private conversations</span>
              <span>✓ Therapist discovery</span>
              <span>✓ Online access</span>
            </div>
          </div>

          <div className="hero-art">
            <div className="art-orbit orbit-one" />
            <div className="art-orbit orbit-two" />
            <div className="art-sun">
              grow
              <br />
              <small>at your own pace</small>
            </div>
            <div className="art-note note-a">
              Give yourself<br />room to grow.
            </div>
            <div className="art-note note-b">
              A new perspective<br />begins within ✳
            </div>
            <div className="art-leaf">✳</div>
          </div>

          <div className="hero-bottom">
            A JOURNEY TOWARDS A BETTER YOU.
            <span>EXPLORE WHAT'S POSSIBLE ↓</span>
          </div>
        </section>

        <section className="stats">
          <div><b>Personal</b><span>Care centred around you</span></div>
          <div><b>Meaningful</b><span>Conversations that matter</span></div>
          <div><b>Supportive</b><span>A space to explore your feelings</span></div>
          <div><b>Flexible</b><span>Online therapy access</span></div>
        </section>

        <section className="section intro" id="how">
          <SectionTitle
            eyebrow="YOUR JOURNEY WITH UNFAZED"
            title="Small steps can lead to meaningful change."
            copy="Getting support doesn't have to feel complicated. Begin with what you're going through and take the next step when you're ready."
          />

          <div className="steps">
            {[
              ['01', 'Tell us what matters', 'Share a little about your concerns, expectations and the support you are looking for.'],
              ['02', 'Discover the right professional', 'Browse therapist profiles and explore their experience and areas of focus.'],
              ['03', 'Choose your session', 'Find an available appointment that works with your schedule.'],
              ['04', 'Begin your journey', 'Use your sessions to reflect, develop new perspectives and work towards your goals.']
            ].map(x => (
              <article className="step" key={x[0]}>
                <span>{x[0]}</span>
                <h3>{x[1]}</h3>
                <p>{x[2]}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section services" id="services">
          <SectionTitle
            eyebrow="WAYS WE CAN SUPPORT YOU"
            title="Different needs. A space to begin."
            copy="Explore support options designed around different experiences, relationships and stages of life."
          />

          <div className="service-grid">
            {services.map((s, i) => (
              <article className={`service-card tone-${i}`} key={s[0]}>
                <span className="card-number">{s[2]}</span>
                <div className="service-symbol">{['◒', '✳', '∞'][i]}</div>
                <h3>{s[0]}</h3>
                <p>{s[1]}</p>
                <a href="#therapists">View therapists ↗</a>
              </article>
            ))}
          </div>
        </section>

        <section className="section concerns">
          <SectionTitle
            eyebrow="YOUR EXPERIENCES MATTER"
            title="Whatever you're facing, you deserve to be heard."
            copy="Explore some of the areas where professional emotional support may help."
          />

          <div className="concern-grid">
            {concerns.map(c => (
              <article key={c[0]}>
                <span>{c[0]}</span>
                <div>
                  <h3>{c[1]}</h3>
                  <p>{c[2]}</p>
                </div>
                <b>↗</b>
              </article>
            ))}
          </div>
        </section>

        <section className="section therapists" id="therapists">
          <SectionTitle
            eyebrow="GET TO KNOW OUR PROFESSIONALS"
            title="Find someone you feel comfortable talking to."
            copy="Take a look at therapist profiles and learn about their professional backgrounds and approach to care."
          />

          <div className="therapist-grid">
            {therapists.map((t, i) => (
              <article className="therapist-card" key={t[0]}>
                <div className={`portrait portrait-${i}`}>
                  <span>{t[0].split(' ').map(n => n[0]).join('')}</span>
                </div>

                <div className="therapist-meta">
                  <span>★ {t[2]}</span>
                  <small>PROFESSIONAL</small>
                </div>

                <h3>{t[0]}</h3>
                <p>{t[1]}</p>
                <Link to="/register">View details ↗</Link>
              </article>
            ))}
          </div>

          <p className="center">
            <Link className="btn outline" to="/register">
              Are you a therapist? Create your profile ↗
            </Link>
          </p>
        </section>

        <section className="quote-band">
          <span>“</span>
          <blockquote>
            You deserve the same patience, kindness and understanding
            that you so freely offer to others.
          </blockquote>
          <small>MAKE YOUR WELL-BEING A PRIORITY.</small>
        </section>

        <section className="section pricing" id="pricing">
          <SectionTitle
            eyebrow="EXPLORE YOUR OPTIONS"
            title="Support that fits your journey."
            copy="Discover different ways to begin working towards your personal goals. Session details and fees are shared by individual therapists."
          />

          <div className="price-grid">
            <article>
              <span>AN INTRODUCTION</span>
              <h3>Initial conversation</h3>
              <strong>Get acquainted</strong>
              <p>Start by discussing what brings you here and what kind of support you may need.</p>
              <a href="#therapists">Explore professionals ↗</a>
            </article>

            <article className="featured-price">
              <span>PERSONALISED SUPPORT</span>
              <h3>Individual session</h3>
              <strong>One-to-one care</strong>
              <p>Set aside dedicated time to discuss your experiences and personal goals.</p>
              <a href="#therapists">Discover therapists ↗</a>
            </article>

            <article>
              <span>CONTINUED GROWTH</span>
              <h3>Session plans</h3>
              <strong>Multiple sessions</strong>
              <p>Explore ongoing sessions to maintain continuity in your work with a therapist.</p>
              <a href="#therapists">View available options ↗</a>
            </article>
          </div>
        </section>

        <section className="section faq" id="faq">
          <SectionTitle
            eyebrow="BEFORE YOU BEGIN"
            title="A few things you might want to know."
          />

          <details>
            <summary>Can I attend therapy sessions online?</summary>
            <p>
              Yes, online sessions can make professional support more accessible.
              Discuss the available session format with your chosen therapist.
            </p>
          </details>

          <details>
            <summary>How is my personal information handled?</summary>
            <p>
              Your personal information and session details should be handled
              with appropriate privacy, consent and security safeguards.
            </p>
          </details>

          <details>
            <summary>What happens if I want a different therapist?</summary>
            <p>
              Feeling comfortable with your therapist is important.
              You can explore other available professionals if you feel a different
              approach may suit you better.
            </p>
          </details>

          <details>
            <summary>How can I book my first appointment?</summary>
            <p>
              Browse the available therapist profiles, review their services
              and follow the booking process to request a session.
            </p>
          </details>
        </section>

        <section className="closing">
          <div>
            <span>A NEW WAY FORWARD</span>
            <h2>
              Make time for yourself.<br />
              <em>Begin within.</em>
            </h2>
            <p>
              Your journey towards self-understanding can start with one small step.
            </p>
            <a className="btn light-btn" href="#therapists">
              Take your first step ↗
            </a>
          </div>

          <div className="closing-mark">u.</div>
        </section>
      </main>

      <Footer />
    </>
  );
}
