import * as m from '@/paraglide/messages.js';

const IDEA_LIMIT = 2000;

/** The first thing asked: what the person wants to obtain, in their own words. */
export function Tell({
  idea,
  failed,
  waiting,
  onAgain,
  onIdea,
  onGo,
}: Readonly<{
  idea: string;
  failed: boolean;
  /** The page was reloaded further on: the sheets are being read. */
  waiting: boolean;
  onAgain: () => void;
  onIdea: (idea: string) => void;
  onGo: () => void;
}>) {
  const enough = idea.trim().length >= 8;
  return (
    <form
      className="stack nw"
      onSubmit={(event) => {
        event.preventDefault();
        if (enough) onGo();
      }}
    >
      <h2 className="big" tabIndex={-1}>
        {m.start_tell_title()}
      </h2>
      <div className="field">
        <label htmlFor="idea">{m.start_tell_label()}</label>
        <textarea
          id="idea"
          className="in-ta"
          rows={5}
          value={idea}
          maxLength={IDEA_LIMIT}
          placeholder={m.start_tell_example()}
          onChange={(e) => onIdea(e.target.value)}
          required
        />
      </div>
      {failed ? (
        <p className="err" role="alert">
          <span>
            {m.start_sheets_failed()}{' '}
            <button type="button" className="lnk" onClick={onAgain}>
              {m.start_again()}
            </button>
          </span>
        </p>
      ) : null}
      <div className="acts">
        <button type="submit" className="btn pri" disabled={!enough || waiting}>
          {waiting ? m.start_reading() : m.start_go()}
        </button>
        <a className="btn ghost" href="/projects">
          {m.agents_cancel()}
        </a>
      </div>
    </form>
  );
}
