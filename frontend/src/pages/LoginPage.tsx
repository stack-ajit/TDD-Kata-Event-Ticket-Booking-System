import { useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { afterLoginPath } from '../auth/guards';
import { AuthCard } from '../components/AuthCard';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { apiErrorMessages, isEmail, type FieldErrors } from '../lib/forms';

type Field = 'email' | 'password';
const FIELDS: readonly Field[] = ['email', 'password'];

function validate(email: string, password: string): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {};
  if (!email) errors.email = 'Email is required.';
  else if (!isEmail(email)) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Password is required.';
  return errors;
}

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmedEmail = email.trim();
    const errors = validate(trimmedEmail, password);
    setFieldErrors(errors);
    setFormError(null);
    const firstInvalid = FIELDS.find((field) => errors[field]);
    if (firstInvalid) {
      (firstInvalid === 'email' ? emailRef : passwordRef).current?.focus();
      return;
    }

    setPending(true);
    try {
      await auth.login({ email: trimmedEmail, password });
      navigate(afterLoginPath(location), { replace: true });
    } catch (error) {
      const messages = apiErrorMessages(error, FIELDS);
      setFieldErrors(messages.fieldErrors);
      setFormError(messages.formError);
      setPending(false);
    }
  }

  return (
    <AuthCard title="Log in">
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {auth.notice && <Alert tone="info">{auth.notice}</Alert>}
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          ref={emailRef}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
        />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        New here?{' '}
        <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-700">
          Create an account
        </Link>
      </p>
    </AuthCard>
  );
}
