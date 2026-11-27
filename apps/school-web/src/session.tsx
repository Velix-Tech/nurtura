import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './data/api';
import type { Persona } from './data/types';

// Demo session: which persona is signed in and which campus is in view.
// Replaced by the real session (cookie, /v1/me, school switcher) when the backend lands.

interface SessionValue {
  persona: Persona | null;
  signIn: (persona: Persona) => void;
  signOut: () => void;
  /** Campus filter for school-wide roles; campus-scoped roles are pinned to their campus. */
  campusId: string | null;
  setCampusId: (id: string | null) => void;
}

const SessionContext = createContext<SessionValue | null>(null);
// v2: personas carry teaching assignments; older stored personas are ignored.
const KEY = 'nurtura.demo.persona.v2';

function load(): Persona | null {
  const as = new URLSearchParams(window.location.search).get('as');
  const linked = as ? api.demoPersona(as) : undefined;
  if (linked) return linked;
  try {
    const raw = localStorage.getItem(KEY);
    const stored = raw ? (JSON.parse(raw) as Persona) : null;
    // Re-read from the demo data so stored personas pick up current teaching assignments.
    return stored ? (api.demoPersona(stored.id) ?? (stored.studentId ? api.adultStudentPersona(stored.studentId) : undefined) ?? null) : null;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [persona, setPersona] = useState<Persona | null>(load);
  const [campusFilter, setCampusFilter] = useState<string | null>(null);

  // Keep the signed-in persona in step with the demo data (e.g. teaching assignments changed in settings).
  useEffect(
    () =>
      api.subscribe(() =>
        setPersona((previous) => (previous ? (previous.role === 'adult_student' && previous.studentId ? api.adultStudentPersona(previous.studentId) ?? previous : api.demoPersona(previous.id) ?? previous) : previous)),
      ),
    [],
  );

  const value = useMemo<SessionValue>(
    () => ({
      persona,
      signIn: (selectedPersona) => {
        setPersona(selectedPersona);
        setCampusFilter(null);
        try {
          localStorage.setItem(KEY, JSON.stringify(selectedPersona));
        } catch {
          /* storage unavailable: session lasts for this tab only */
        }
      },
      signOut: () => {
        setPersona(null);
        try {
          localStorage.removeItem(KEY);
        } catch {
          /* ignore */
        }
      },
      campusId: persona?.campusId ?? campusFilter,
      setCampusId: setCampusFilter,
    }),
    [persona, campusFilter],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const sessionValue = useContext(SessionContext);
  if (!sessionValue) throw new Error('useSession outside SessionProvider');
  return sessionValue;
}

/** For screens behind the app shell, where a persona is guaranteed. */
export function usePersona(): Persona {
  const { persona } = useSession();
  if (!persona) throw new Error('usePersona without a signed-in persona');
  return persona;
}
