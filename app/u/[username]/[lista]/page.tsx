import Link from 'next/link';
import { notFound } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { followList, profileByName } from '@/lib/social';
import { PersonList } from '@/components/PersonList';

const LISTY = { obserwujacy: 'Obserwujący', obserwowani: 'Obserwowani' } as const;
type Lista = keyof typeof LISTY;

export async function generateMetadata({ params }: { params: Promise<{ username: string; lista: string }> }) {
  const { username, lista } = await params;
  return { title: `${LISTY[lista as Lista] ?? ''}: ${decodeURIComponent(username)}`, robots: { index: false } };
}

export default async function Page({ params }: { params: Promise<{ username: string; lista: string }> }) {
  const { username, lista } = await params;
  if (!(lista in LISTY)) notFound();
  const owner = profileByName(decodeURIComponent(username));
  if (!owner) notFound();
  const me = await currentUser();
  const isMe = me?.id === owner.id;
  // Prywatny profil nie pokazuje obserwujących ani obserwowanych nikomu poza właścicielem
  if (!owner.profile_public && !isMe) notFound();
  const people = followList(owner.id, lista as Lista, isMe);

  return (
    <div className="form-page">
      <p className="small"><Link href={`/u/${owner.username}`} style={{ color: 'var(--accent)' }}>← {owner.username}</Link></p>
      <h1>{LISTY[lista as Lista]}</h1>
      <nav className="tabs">
        {(Object.keys(LISTY) as Lista[]).map((k) => (
          <Link key={k} href={`/u/${owner.username}/${k}`} className={k === lista ? 'active' : ''}>{LISTY[k]}</Link>
        ))}
      </nav>
      {people.length === 0 ? (
        <p className="muted">
          {lista === 'obserwujacy' ? 'Nikt jeszcze nie obserwuje tej półki.' : 'Ta osoba jeszcze nikogo nie obserwuje.'}
          {isMe && lista === 'obserwowani' && <> <Link href="/obserwowani" style={{ color: 'var(--accent)' }}>Znajdź kolekcjonerów</Link></>}
        </p>
      ) : (
        <PersonList people={people} />
      )}
      {!isMe && <p className="muted small">Osoby z prywatnym profilem nie są tu pokazywane.</p>}
    </div>
  );
}
