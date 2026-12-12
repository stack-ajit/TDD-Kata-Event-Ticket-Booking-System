import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { AuthCard } from '../components/AuthCard';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import {
  NAME_MAX_LENGTH,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_CHARACTERS,
  apiErrorMessages,
  characterCount,
  isEmail,
  utf8Bytes,
  type FieldErrors,
} from '../lib/forms';

type Field = 'name' | 'email' | 'password';
const FIELDS: readonly Field[] = ['name', 'email', 'password'];

interface Values {
  name: string;
  email: string;
  password: string;
}

function validate({ name, email, password }: Values): FieldErrors<Field> {
  const errors: FieldErrors<Field> = {};
  if (!name) errors.name = 'Name is required.';
  // .length, as the backend measures it.
  else if (name.length > NAME_MAX_LENGTH)
    errors.name = `Name must be at most ${NAME_MAX_LENGTH} characters.`;
  if (!email) errors.email = 'Email is required.';
  else if (!isEmail(email)) errors.email = 'Enter a valid email address.';
  if (characterCount(password) < PASSWORD_MIN_CHARACTERS)
    errors.password = `Password must be at least ${PASSWORD_MIN_CHARACTERS} characters.`;
  else if (utf8Bytes(password) > PASSWORD_MAX_BYTES)
    errors.password = `Password is too long: at most ${PASSWORD_MAX_BYTES} bytes (emoji and accented letters count as more than one).`;
  return errors;
}

export function RegisterPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState<Values>({ name: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Field>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const focus = (field: Field) =>
    ({ name: nameRef, email: emailRef, password: passwordRef })[field].current?.focus();

  const set = (field: Field) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [field]: event.target.value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    // Name and email are trimmed; a password is used exactly as typed.
    const input = {
      name: values.name.trim(),
      email: values.email.trim(),
      password: values.password,
    };
    const errors = validate(input);
    setFieldErrors(errors);
    setFormError(null);
    const firstInvalid = FIELDS.find((field) => errors[field]);
    if (firstInvalid) {
      focus(firstInvalid);
      return;
    }

    setPending(true);
    try {
      await auth.register(input);
      navigate('/events', { replace: true });
    } catch (error) {
      setPending(false);
      if (error instanceof ApiError && error.code === 'EMAIL_TAKEN') {
        setFieldErrors({ email: error.message });
        focus('email');
        return;
      }
      const messages = apiErrorMessages(error, FIELDS);
      setFieldErrors(messages.fieldErrors);
      setFormError(messages.formError);
    }
  }

  return (
    <AuthCard title="Create an account">
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          ref={nameRef}
          label="Name"
          name="name"
          autoComplete="name"
          value={values.name}
          onChange={set('name')}
          error={fieldErrors.name}
        />
        <TextField
          ref={emailRef}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={values.email}
          onChange={set('email')}
          error={fieldErrors.email}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          type="password"
          name="password"
          autoComplete="new-password"
          value={values.password}
          onChange={set('password')}
          error={fieldErrors.password}
          hint={`At least ${PASSWORD_MIN_CHARACTERS} characters.`}
        />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-700">
          Log in
        </Link>
      </p>
    </AuthCard>
  );
}
