import type { SpecResponse } from '@pono/contracts';
import * as m from '@/paraglide/messages.js';

/**
 * The review of a spec once on staging (spec 019): what held, what the plan should change, the
 * lesson, and the next spec it proposed, which waits for the person's « yes ».
 */
export function Review({
  slug,
  review,
}: Readonly<{ slug: string; review: NonNullable<SpecResponse['review']> }>) {
  if (review.state === 'running') return <p className="spec-review-note">{m.review_running()}</p>;
  if (review.state === 'unreadable')
    return <p className="spec-review-note">{m.review_unreadable()}</p>;
  return (
    <div className="spec-review">
      {review.summary ? <p>{review.summary}</p> : null}
      {review.planChanges.length ? (
        <>
          <h3>{m.review_plan()}</h3>
          <ul>
            {review.planChanges.map((change, i) => (
              <li key={i}>{change}</li>
            ))}
          </ul>
        </>
      ) : null}
      {review.lessons.length ? (
        <>
          <h3>{m.review_lessons()}</h3>
          <ul>
            {review.lessons.map((lesson, i) => (
              <li key={i}>{lesson}</li>
            ))}
          </ul>
        </>
      ) : null}
      {review.next ? (
        <p className="spec-review-note">
          {m.review_next({ number: review.next.number, title: review.next.title })}{' '}
          <a className="lnk" href={`/projects/${slug}/specs/${review.next.id}`}>
            {m.review_open_next()}
          </a>
        </p>
      ) : (
        <p className="spec-review-note">{m.review_no_next()}</p>
      )}
    </div>
  );
}
