import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Check, PackageCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Brand } from '../components/brand.jsx';
import { FormField } from '../components/ui/form-field.jsx';
import { useAuth } from '../features/auth/auth-context.jsx';
import { loginFormSchema, registerFormSchema } from '../features/auth/schemas.js';

const benefits = [
  'Know what is on hand at a glance',
  'Keep every stock change accounted for',
  'Replenish with clear, practical signals',
];

export function AuthPage({ mode }) {
  const isRegister = mode === 'register';
  const schema = isRegister ? registerFormSchema : loginFormSchema;
  const { login, register: createAccount } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const {
    register: registerField,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { name: '', email: '', password: '' },
  });

  const onSubmit = async (values) => {
    setSubmitting(true);
    try {
      if (isRegister) await createAccount(values);
      else await login(values);
      const requestedPath = location.state?.from?.pathname;
      const destination = requestedPath?.startsWith('/') && !['/login', '/register'].includes(requestedPath)
        ? requestedPath
        : '/dashboard';
      navigate(destination, { replace: true });
    } catch (error) {
      setError('root.server', { type: 'server', message: error.message });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-story" aria-label="About StockCheck">
        <Brand />
        <div className="auth-story-content">
          <span className="story-icon" aria-hidden="true"><PackageCheck size={24} /></span>
          <p className="eyebrow">Inventory, in focus</p>
          <h1>Make every item count.</h1>
          <p className="story-copy">A calmer way to keep stock visible, movements traceable, and your next order easier to plan.</p>
          <ul className="benefit-list">
            {benefits.map((benefit) => <li key={benefit}><Check size={16} aria-hidden="true" />{benefit}</li>)}
          </ul>
        </div>
        <p className="story-footer">Simple inventory control for growing teams.</p>
      </section>

      <section className="auth-panel" aria-labelledby="auth-title">
        <div className="auth-mobile-brand"><Brand /></div>
        <div className="auth-form-wrap">
          <p className="eyebrow">{isRegister ? 'Get started' : 'Welcome back'}</p>
          <h2 id="auth-title">{isRegister ? 'Create your account' : 'Sign in to StockCheck'}</h2>
          <p className="auth-subtitle">{isRegister ? 'Set up your workspace in just a moment.' : 'Enter your details to access your inventory.'}</p>

          <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
            {errors.root?.server && <div className="form-alert" role="alert">{errors.root.server.message}</div>}
            {isRegister && (
              <FormField
                id="name"
                label="Full name"
                placeholder="e.g. Jordan Lee"
                autoComplete="name"
                error={errors.name?.message}
                {...registerField('name')}
              />
            )}
            <FormField
              id="email"
              label="Email address"
              type="email"
              placeholder="you@company.com"
              autoComplete="email"
              error={errors.email?.message}
              {...registerField('email')}
            />
            <FormField
              id="password"
              label="Password"
              type="password"
              placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              error={errors.password?.message}
              {...registerField('password')}
            />
            {isRegister && <p className="password-note">Use 8–72 characters. Your password is securely hashed before it is stored.</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={submitting}>
              {submitting ? (isRegister ? 'Creating account…' : 'Signing in…') : (isRegister ? 'Create account' : 'Sign in')}
              {!submitting && <ArrowRight size={17} aria-hidden="true" />}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : 'New to StockCheck?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link>
          </p>
          <p className="auth-security">Your workspace is private to your account.</p>
        </div>
      </section>
    </main>
  );
}
