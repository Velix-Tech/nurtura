import { Link, useNavigate } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { Logo } from '../components/AppShell';
import { Button, ErrorNote, Field, Input } from '../components/ui';
import { api } from '../data/api';
import { useRedeemActivation } from '../data/queries';
import { useSession } from '../session';

/** The student's own account activation, after school management issued a one-time code (age re-checked). */
export function ActivatePage() {
  const redeem = useRedeemActivation();
  const { signIn } = useSession();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [form, setForm] = useState({ loginId: '', code: '', password: '', confirm: '', contact: '', confirm18: false, acceptTerms: false });
  const [done, setDone] = useState<string | null>(null);
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) => setForm((previous) => ({ ...previous, [field]: event.target.value }));
  const mismatch = form.confirm.length > 0 && form.password !== form.confirm;

  return (
    <div className="flex min-h-full items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-line bg-white p-6 sm:p-8">
        <Logo />
        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto size-12 text-ok" aria-hidden />
            <h1 className="text-xl font-semibold">Your account is ready</h1>
            <p className="text-sm text-muted">From now on, sign in with your own email or phone and the password you chose. Keep your password to yourself.</p>
            <Button
              className="w-full"
              onClick={() => {
                const persona = api.adultStudentPersona(done);
                if (persona) {
                  signIn(persona);
                  void navigate({ to: '/me' });
                }
              }}
            >
              Open my dashboard (demo)
            </Button>
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-xl font-semibold">Activate your student account</h1>
              <p className="mt-1 text-sm text-muted">For students aged 18 and over. Use the login ID and one-time code from your school office.</p>
            </div>
            {step === 1 ? (
              <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); setStep(2); }}>
                <Field label="Login ID" hint="e.g. BPS-7K3M9QX">{(id) => <Input id={id} value={form.loginId} onChange={set('loginId')} autoComplete="off" className="font-mono uppercase" />}</Field>
                <Field label="One-time code" hint="e.g. K7QM-2XPA">{(id) => <Input id={id} value={form.code} onChange={set('code')} autoComplete="one-time-code" className="font-mono uppercase" />}</Field>
                <Button type="submit" className="w-full" disabled={form.loginId.trim().length < 5 || form.code.trim().length < 9}>Continue</Button>
              </form>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  redeem.mutate(
                    { loginId: form.loginId, code: form.code, password: form.password, contact: form.contact, confirm18: form.confirm18, acceptTerms: form.acceptTerms },
                    { onSuccess: (studentId) => setDone(studentId) },
                  );
                }}
              >
                <Field label="Your email or phone number" hint="Your own, not your parent's. We'll use it for sign-in and security alerts.">{(id) => <Input id={id} value={form.contact} onChange={set('contact')} autoComplete="email" />}</Field>
                <Field label="Choose a password" hint="At least 10 characters">{(id) => <Input id={id} type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />}</Field>
                <Field label="Confirm password" error={mismatch ? 'Passwords do not match' : undefined}>{(id) => <Input id={id} type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />}</Field>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={form.confirm18} onChange={(event) => setForm((previous) => ({ ...previous, confirm18: event.target.checked }))} /> I confirm I am 18 years or older.</label>
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={form.acceptTerms} onChange={(event) => setForm((previous) => ({ ...previous, acceptTerms: event.target.checked }))} /> I accept the Terms of Service and Privacy Policy.</label>
                <ErrorNote error={redeem.error} />
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" onClick={() => setStep(1)}>Back</Button>
                  <Button type="submit" className="flex-1" busy={redeem.isPending} disabled={mismatch || !form.password || !form.contact}>Activate my account</Button>
                </div>
              </form>
            )}
            <p className="text-xs text-muted">Under 18? You don't need an account: your parent or guardian uses Nurtura for you. <Link to="/sign-in" className="font-medium text-brand-700 hover:underline">Back to sign in</Link></p>
          </>
        )}
      </div>
    </div>
  );
}
