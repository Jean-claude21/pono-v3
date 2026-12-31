import { useState, type FormEvent } from 'react';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';
import { PhotosCard } from '@/projects/PhotosCard.tsx';

const COLOURS = [
  { value: '#1f6b58', name: m.start_colour_green },
  { value: '#a8324a', name: m.start_colour_red },
  { value: '#32508c', name: m.start_colour_blue },
  { value: '#7a4a16', name: m.start_colour_brown },
] as const;

/** Asked just before the mockup, and never required: what the person already has (C8, C9). */
export function StyleCard({ slug }: Readonly<{ slug: string }>) {
  const [colour, setColour] = useState('');
  const [site, setSite] = useState('');
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function launch(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem(null);
    const address = site.trim();
    const response = await sendJson('POST', `/v1/projects/${slug}/mockup`, {
      ...(colour ? { colour } : {}),
      ...(address ? { site: /^https?:\/\//i.test(address) ? address : `https://${address}` } : {}),
      ...(words.trim() ? { words: words.trim() } : {}),
    }).catch(() => null);
    if (response?.ok) {
      const { id } = (await response.json()) as { id: string };
      window.location.href = `/projects/${slug}/specs/${id}`;
      return;
    }
    const body = (await response?.json().catch(() => null)) as { error?: { code?: string } } | null;
    setBusy(false);
    setProblem(
      !response
        ? m.error_network()
        : body?.error?.code === 'invalid_style'
          ? m.start_style_wrong()
          : body?.error?.code === 'mockup_asked'
            ? m.start_style_asked()
            : m.start_style_failed(),
    );
  }

  return (
    <div className="stack">
      <section className="box" aria-labelledby="style-h">
        <header className="box-h">
          <h2 id="style-h">{m.start_style()}</h2>
        </header>
        <form className="box-b stack" onSubmit={launch}>
          <p className="msg">{m.start_style_note()}</p>
          <div className="field">
            <span className="fl" id="style-c">
              {m.start_colour()}
            </span>
            <div className="tints" role="group" aria-labelledby="style-c">
              {COLOURS.map(({ value, name }) => (
                <button
                  key={value}
                  type="button"
                  style={{ background: value }}
                  aria-label={name()}
                  title={name()}
                  aria-pressed={colour === value}
                  onClick={() => setColour(colour === value ? '' : value)}
                />
              ))}
              <input
                type="color"
                aria-label={m.start_colour_other()}
                title={m.start_colour_other()}
                value={colour || '#808080'}
                onChange={(e) => setColour(e.target.value)}
              />
              <span className="st-note" role="status">
                {colour ? m.start_colour_chosen({ colour }) : m.start_colour_none()}
              </span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="style-s">{m.start_site()}</label>
            <input
              id="style-s"
              className="in-t"
              inputMode="url"
              value={site}
              maxLength={290}
              autoComplete="off"
              onChange={(e) => setSite(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="style-w">{m.start_style_words()}</label>
            <textarea
              id="style-w"
              className="in-ta"
              rows={2}
              value={words}
              maxLength={600}
              onChange={(e) => setWords(e.target.value)}
            />
          </div>
          {problem ? (
            <p className="err" role="alert">
              <span>{problem}</span>
            </p>
          ) : null}
          <div className="acts">
            <button type="submit" className="btn pri" disabled={busy}>
              {busy ? m.start_mockup_going() : m.start_mockup()}
            </button>
          </div>
          <p className="st-note">{m.start_mockup_note()}</p>
        </form>
      </section>
      <PhotosCard slug={slug} />
    </div>
  );
}
