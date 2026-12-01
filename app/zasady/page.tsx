import { permanentRedirect } from 'next/navigation';

/** Dawny adres zasad; pełny regulamin jest pod /regulamin (kotwice, np. #sklepy, zostają w przeglądarce). */
export default function Page() {
  permanentRedirect('/regulamin');
}
