'use client';

import { useActionState, useEffect, useState } from 'react';
import { addComment } from '@/app/actions';
import { Avatar } from '@/components/Avatar';

/** Pole nowego komentarza pod płytą; czyści się po dodaniu. */
export function CommentForm({
  albumId,
  username,
  avatar,
  max,
}: {
  albumId: number;
  username: string;
  avatar: string | null;
  max: number;
}) {
  const [state, action, pending] = useActionState(addComment, undefined);
  const [text, setText] = useState('');

  useEffect(() => {
    if (state?.ok) setText('');
  }, [state]);

  const left = max - text.length;
  return (
    <form action={action} className="comment-form">
      <input type="hidden" name="album_id" value={albumId} />
      <Avatar username={username} avatar={avatar} size={36} />
      <div className="comment-form-body">
        <textarea
          name="body"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
          }}
          maxLength={max}
          rows={3}
          placeholder="Napisz komentarz: jak brzmi, które tłoczenie polecasz, gdzie kupić…"
          aria-label="Twój komentarz"
          required
        />
        {state?.error && <p className="error">{state.error}</p>}
        <div className="comment-form-foot">
          <span className={`small ${left < 100 ? '' : 'muted'}`}>
            {left < 300 ? `Zostało ${left} znaków` : 'Ctrl+Enter wysyła'}
          </span>
          <button className="btn btn-small" disabled={pending || !text.trim()}>
            {pending ? 'Wysyłanie…' : 'Skomentuj'}
          </button>
        </div>
      </div>
    </form>
  );
}
