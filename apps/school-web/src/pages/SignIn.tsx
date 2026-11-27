import { Navigate, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Logo } from '../components/AppShell';
import { Button, ErrorNote, Field, Input, Loading, Select } from '../components/ui';
import { usePersonas } from '../data/queries';
import { homeFor, ROLE_LABEL } from '../domain/access';
import { useSession } from '../session';


export function SignInPage() {
  const { persona, signIn } = useSession();
  const personas = usePersonas();
  const navigate = useNavigate();
  const [chosen, setChosen] = useState('');
  const selected = personas.data?.find((candidate) => candidate.id === chosen);
  if (persona) return <Navigate to={homeFor(persona.role)} />;

  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <section className="flex flex-col justify-between bg-brand-800 px-8 py-10 text-white lg:px-14">
        <Logo className="text-white [&>span]:bg-white [&>span]:text-brand-800" />
        <div className="my-12 max-w-md">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight lg:text-4xl">Help schools recognise, nurture and prepare children for life.</h1>
          <p className="mt-4 text-brand-100">Attendance, assignments, fees and parent communication for Nigerian schools, built around the way schools actually work.</p>
        </div>
        <p className="text-sm text-brand-200">Children under 18 do not sign in to Nurtura. Parents and guardians act for them. Students aged 18+ with a code from school can <a href="/activate" className="font-semibold text-white underline">activate their account</a>.</p>
      </section>

      <section className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-md space-y-8">
          <div>
            <h2 className="text-xl font-semibold">Explore the demo school</h2>
            <p className="mt-1 text-sm text-muted">Choose a role at BrightPath Schools. Everything you see is synthetic demo data.</p>
          </div>

          {personas.isLoading && <Loading variant="inline" />}
          <ErrorNote error={personas.error} />
          {personas.data && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const chosenPersona = personas.data.find((candidate) => candidate.id === chosen);
                if (!chosenPersona) return;
                signIn(chosenPersona);
                void navigate({ to: homeFor(chosenPersona.role) });
              }}
            >
              <Field label="Sign in as">
                {(id) => (
                  <Select
                    id={id}
                    value={chosen}
                    onValueChange={setChosen}
                    placeholder="Choose a demo user"
                    options={personas.data.map((personaOption) => ({ value: personaOption.id, label: `${personaOption.fullName} · ${ROLE_LABEL[personaOption.role]}` }))}
                  />
                )}
              </Field>
              {selected && <p className="text-sm text-muted">{selected.title}</p>}
              <Button type="submit" disabled={!selected} className="w-full">
                Continue <ArrowRight className="size-4" aria-hidden />
              </Button>
            </form>
          )}

          <form className="space-y-4 rounded-xl border border-dashed border-line p-4" onSubmit={(event) => event.preventDefault()}>
            <p className="text-sm text-muted">Real sign-in (email, phone or Google) connects when the backend is live.</p>
            <Field label="Email or phone">{(id) => <Input id={id} disabled placeholder="you@school.ng" />}</Field>
            <Field label="Password">{(id) => <Input id={id} type="password" disabled />}</Field>
            <Button type="submit" disabled className="w-full">Sign in</Button>
          </form>
        </div>
      </section>
    </div>
  );
}
