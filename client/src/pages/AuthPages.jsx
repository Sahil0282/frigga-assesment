import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Field } from '../components/ui/Field.jsx';
import { Logo } from '../components/ui/Logo.jsx';

function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <Logo className="mb-8 text-lg" />
      <div className="w-full max-w-sm rounded-2xl border border-line bg-white p-7 shadow-sm">
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      <p className="mt-6 text-sm text-muted">{footer}</p>
    </div>
  );
}

function FormError({ error }) {
  if (!error || error.code === 'VALIDATION_ERROR') return null;
  return (
    <p role="alert" className="rounded-lg bg-down-soft px-3 py-2 text-sm text-down">
      {error.message}
    </p>
  );
}

function useAuthForm(mutation, initial) {
  const [values, setValues] = useState(initial);
  const fieldErrors = mutation.error?.fieldErrors ?? {};
  const bind = (name) => ({
    name,
    value: values[name],
    onChange: (e) => setValues((v) => ({ ...v, [name]: e.target.value })),
    error: fieldErrors[name],
  });
  return { values, bind };
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { values, bind } = useAuthForm(login, { email: '', password: '' });

  const onSubmit = (e) => {
    e.preventDefault();
    login.mutate(values, {
      onSuccess: () => navigate(location.state?.from ?? '/', { replace: true }),
    });
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to see how your services are doing."
      footer={
        <>
          New to PulseCheck?{' '}
          <Link to="/register" className="font-medium text-ink underline-offset-2 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError error={login.error} />
        <Field label="Email" type="email" autoComplete="email" required {...bind('email')} />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          {...bind('password')}
        />
        <Button type="submit" className="w-full" loading={login.isPending}>
          Log in
        </Button>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { values, bind } = useAuthForm(register, { name: '', email: '', password: '' });

  const onSubmit = (e) => {
    e.preventDefault();
    register.mutate(values, { onSuccess: () => navigate('/', { replace: true }) });
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start monitoring your sites and APIs in a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-ink underline-offset-2 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError error={register.error} />
        <Field label="Name" autoComplete="name" required {...bind('name')} />
        <Field label="Email" type="email" autoComplete="email" required {...bind('email')} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          required
          {...bind('password')}
        />
        <Button type="submit" className="w-full" loading={register.isPending}>
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
