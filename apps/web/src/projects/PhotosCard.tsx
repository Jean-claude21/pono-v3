import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Icon } from '@pono/design';
import type { PhotosResponse, ProjectPhoto } from '@pono/contracts';
import { sendJson } from '@/account/viewer.ts';
import * as m from '@/paraglide/messages.js';

const PROBLEM: Record<string, () => string> = {
  photos_full: m.photos_error_full,
  too_large: m.photos_error_too_large,
  not_an_image: m.photos_error_not_image,
};

/** A file's bytes in base64 (the API takes JSON only, from the console's own origin). */
function asBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * The person's photos for the site (spec 018b): sent from the device or dropped on the card,
 * described for the agent, removed with a confirmation. The same photos can come from the chat.
 */
export function PhotosCard({ slug }: Readonly<{ slug: string }>) {
  const [read, setRead] = useState<PhotosResponse | null>(null);
  const [sending, setSending] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const base = `/v1/projects/${slug}/photos`;

  useEffect(() => {
    let live = true;
    fetch(base, { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<PhotosResponse>) : null))
      .catch(() => null)
      .then((value) => {
        if (live && value) setRead(value);
      });
    return () => {
      live = false;
    };
  }, [base]);

  async function send(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length) return setProblem(m.photos_error_not_image());
    setProblem(null);
    setSending(images.length);
    for (const file of images) {
      const data = await asBase64(file).catch(() => null);
      const response = data ? await sendJson('POST', base, { data }).catch(() => null) : null;
      setSending((n) => n - 1);
      if (!response?.ok) {
        const body = (await response?.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        setProblem((PROBLEM[body?.error?.code ?? ''] ?? m.photos_error_failed)());
        if (body?.error?.code === 'photos_full') break;
        continue;
      }
      const photo = (await response.json()) as ProjectPhoto;
      setRead((r) => (r ? { ...r, photos: [...r.photos, photo] } : r));
    }
    setSending(0);
  }

  function dropped(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void send([...event.dataTransfer.files]);
  }

  const photos = read?.photos ?? [];
  const full = read ? photos.length >= read.limit : false;
  return (
    <section
      id="photos"
      className={`box photos${dragging ? ' is-drop' : ''}`}
      aria-labelledby="photos-h"
      onDragOver={(e) => {
        if (full) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={full ? undefined : dropped}
    >
      <header className="box-h">
        <h2 id="photos-h">{m.photos_title()}</h2>
        {read ? (
          <span className="sub">
            {m.photos_count({ count: String(photos.length), limit: String(read.limit) })}
          </span>
        ) : null}
        <span className="sp" />
        <button
          type="button"
          className="btn"
          onClick={() => input.current?.click()}
          disabled={!read || full || sending > 0}
        >
          <Icon name="i-plus" />
          {m.photos_add()}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            void send([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
      </header>
      <div className="box-b photos-b">
        <p className="st-note">{photos.length ? m.photos_note() : m.photos_empty()}</p>
        {problem ? (
          <p className="err" role="alert">
            <Icon name="i-alert" />
            <span>{problem}</span>
          </p>
        ) : null}
        {sending > 0 ? (
          <p className="st-note" role="status">
            {m.photos_sending({ count: String(sending) })}
          </p>
        ) : null}
        {photos.length ? (
          <ul className="photo-grid">
            {photos.map((photo) => (
              <PhotoItem
                key={photo.id}
                base={base}
                photo={photo}
                onRemoved={() =>
                  setRead((r) =>
                    r ? { ...r, photos: r.photos.filter((p) => p.id !== photo.id) } : r,
                  )
                }
              />
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

function PhotoItem({
  base,
  photo,
  onRemoved,
}: Readonly<{ base: string; photo: ProjectPhoto; onRemoved: () => void }>) {
  const [description, setDescription] = useState(photo.description);
  const [saved, setSaved] = useState(photo.description);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function save() {
    if (description.trim() === saved) return;
    const response = await fetch(`${base}/${photo.id}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ description }),
    }).catch(() => null);
    if (!response?.ok) return;
    const next = ((await response.json()) as ProjectPhoto).description;
    setSaved(next);
    setDescription(next);
    setDone(true);
    window.setTimeout(() => setDone(false), 1600);
  }

  async function remove() {
    setBusy(true);
    const response = await sendJson('DELETE', `${base}/${photo.id}`).catch(() => null);
    setBusy(false);
    if (response?.ok) onRemoved();
  }

  return (
    <li className="photo">
      <img
        src={`${base}/${photo.id}/preview`}
        alt={saved || m.photos_alt()}
        width={photo.width}
        height={photo.height}
        loading="lazy"
      />
      <label className="photo-d">
        <textarea
          aria-label={m.photos_description()}
          rows={2}
          value={description}
          maxLength={300}
          placeholder={m.photos_description_placeholder()}
          onChange={(e) => setDescription(e.target.value)}
          onBlur={() => void save()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              (e.target as HTMLTextAreaElement).blur();
            }
          }}
        />
      </label>
      <div className="photo-acts">
        {done ? (
          <span className="photo-ok" role="status">
            <Icon name="i-check" />
            {m.photos_saved()}
          </span>
        ) : null}
        <span className="sp" />
        {confirm ? (
          <>
            <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>
              {m.photos_cancel()}
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => void remove()}
              disabled={busy}
            >
              {m.photos_remove_confirm()}
            </button>
          </>
        ) : (
          <button type="button" className="btn ghost" onClick={() => setConfirm(true)}>
            {m.photos_remove()}
          </button>
        )}
      </div>
      {confirm ? <p className="st-note">{m.photos_remove_note()}</p> : null}
    </li>
  );
}
