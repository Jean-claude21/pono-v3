import { BRANDS, CODE_BRAND, Icon, PUBLIC_BRANDS, type IconName } from '@pono/design';
import { LEGAL_MAIL } from '@/legal/content.ts';
import * as m from '@/paraglide/messages.js';
import { LangSwitch, LegalFoot } from '@/shell/Entry.tsx';
import { Logo } from '@/shell/Logo.tsx';

/**
 * The public page (spec 066). Every sentence says what exists; the check it shows is a real one, on
 * the trial project of spec 064. `open`: anyone may sign in here, or only the accounts it names.
 */
export function Landing({ open }: Readonly<{ open: boolean }>) {
  return (
    <div className="entry land">
      <header className="land-h">
        <a href="/" className="entry-home" aria-label={m.entry_home()}>
          <Logo />
          {m.meta_title()}
        </a>
        <nav aria-label={m.land_nav()}>
          <a href="#proof">{m.land_nav_proof()}</a>
          <a href="#how">{m.land_nav_how()}</a>
          <a href="#questions">{m.land_nav_questions()}</a>
        </nav>
        <LangSwitch />
        <a className="btn" href="/sign-in">
          {m.land_sign_in()}
        </a>
      </header>
      <main>
        <section className="land-top">
          <div className="land-say">
            <h1>{m.land_title()}</h1>
            <p>{m.land_lede()}</p>
            <Start open={open} />
            <small>{open ? m.land_fine_open() : m.land_fine_closed()}</small>
          </div>
          <Sheet />
        </section>
        <Proof />
        <How />
        <After />
        <Tools />
        <Questions />
        <section className="land-end">
          <h2>{m.land_end_title()}</h2>
          <Start open={open} />
          <p>{m.land_signature()}</p>
        </section>
      </main>
      <LegalFoot />
    </div>
  );
}

function Start({ open }: Readonly<{ open: boolean }>) {
  return open ? (
    <a className="btn pri" href="/sign-in">
      <Icon name={BRANDS[CODE_BRAND]!.icon} />
      {m.land_start()}
    </a>
  ) : (
    <a
      className="btn pri"
      href={`mailto:${LEGAL_MAIL}?subject=${encodeURIComponent(m.land_ask_subject())}`}
    >
      <Icon name="i-send" />
      {m.land_ask()}
    </a>
  );
}

/** What Pono hands to the person before their decision: the request, and each criterion judged. */
function Sheet() {
  const criteria = [
    { text: m.land_sheet_c1(), proven: true },
    { text: m.land_sheet_c2(), proven: true },
    { text: m.land_sheet_c3(), proven: true },
    { text: m.land_sheet_c4(), proven: false },
  ];
  return (
    <figure className="land-sheet">
      <figcaption>{m.land_sheet_label()}</figcaption>
      <div className="land-ask">
        <span>{m.land_sheet_ask()}</span>
        <p>{m.land_sheet_ask_text()}</p>
      </div>
      <ul>
        {criteria.map(({ text, proven }) => (
          <li key={text} className={proven ? 'ok' : 'open'}>
            <Icon name={proven ? 'i-check' : 'i-alert'} />
            <p>{text}</p>
            <span>{proven ? m.land_sheet_pass() : m.land_sheet_unclear()}</span>
          </li>
        ))}
      </ul>
      <p className="land-sum">{m.land_sheet_foot()}</p>
      <small>{m.land_sheet_note()}</small>
    </figure>
  );
}

function Proof() {
  return (
    <section className="land-proof" id="proof">
      <div className="land-lead">
        <h2>{m.land_proof_title()}</h2>
        <p>{m.land_proof_text()}</p>
      </div>
      <figure>
        <img
          src="/landing/check.webp"
          width={780}
          height={586}
          alt={m.land_proof_alt()}
          loading="lazy"
        />
        <figcaption>{m.land_proof_caption()}</figcaption>
      </figure>
      <dl>
        <div className="bad">
          <dt>
            <Icon name="i-alert" />
            {m.land_proof_before()}
          </dt>
          <dd>{m.land_proof_before_quote()}</dd>
        </div>
        <div className="ok">
          <dt>
            <Icon name="i-check" />
            {m.land_proof_after()}
          </dt>
          <dd>{m.land_proof_after_quote()}</dd>
        </div>
      </dl>
    </section>
  );
}

function How() {
  const steps = [
    [m.land_how_1(), m.land_how_1_text()],
    [m.land_how_2(), m.land_how_2_text()],
    [m.land_how_3(), m.land_how_3_text()],
  ];
  return (
    <section className="land-how" id="how">
      <h2>{m.land_how_title()}</h2>
      <ol>
        {steps.map(([title, text]) => (
          <li key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function After() {
  return (
    <section className="land-after">
      <div className="land-lead">
        <h2>{m.land_after_title()}</h2>
        <p>{m.land_after_text()}</p>
      </div>
      <div>
        <figure>
          <figcaption>{m.land_after_loop_label()}</figcaption>
          <blockquote>{m.land_after_loop()}</blockquote>
        </figure>
        <ul>
          {[m.land_after_1(), m.land_after_2(), m.land_after_3()].map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Tools() {
  const rows: [string, { name: string; icon: IconName }[]][] = [
    [m.land_tools_talk(), PUBLIC_BRANDS.talk],
    [m.land_tools_build(), PUBLIC_BRANDS.build],
    [m.land_tools_code(), PUBLIC_BRANDS.code],
    [m.land_tools_host(), PUBLIC_BRANDS.host],
    [m.land_tools_watch(), PUBLIC_BRANDS.watch],
    [m.land_tools_pay(), PUBLIC_BRANDS.pay],
  ];
  return (
    <section className="land-tools">
      <h2>{m.land_tools_title()}</h2>
      <dl>
        {rows.map(([role, tools]) => (
          <div key={role}>
            <dt>{role}</dt>
            <dd>
              {tools.map(({ name, icon }) => (
                <span key={name}>
                  <Icon name={icon} />
                  {name}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Questions() {
  const all = [
    [m.land_q1(), m.land_a1()],
    [m.land_q2(), m.land_a2()],
    [m.land_q3(), m.land_a3()],
    [m.land_q4(), m.land_a4()],
    [m.land_q5(), m.land_a5()],
    [m.land_q6(), m.land_a6()],
  ];
  return (
    <section className="land-q" id="questions">
      <h2>{m.land_q_title()}</h2>
      <div>
        {all.map(([question, answer]) => (
          <details key={question}>
            <summary>
              {question}
              <Icon name="i-plus" />
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
