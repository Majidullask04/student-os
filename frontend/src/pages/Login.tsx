import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ArrowRight,
  ArrowUpRight,
  Lock,
  Mail,
  User,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Relay } from '@lucasmarkes/hairline/react';
import { GithubIcon, GoogleIcon } from '../components/ui/BrandIcons';
import { StudentOsLogo } from '../components/ui/StudentOsLogo';
import { supabase } from '../lib/supabase';
import { api } from '../services/api';

const WORKFLOW = [
  { step: '01', label: 'Syllabus', detail: 'Upload a PDF, image or planner URL.' },
  { step: '02', label: 'Roadmap', detail: 'Get a paced, citation-backed curriculum.' },
  { step: '03', label: 'Projects', detail: 'Build proof of work against each milestone.' },
  { step: '04', label: 'Career', detail: 'Track readiness and close the gaps.' },
];

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleError = (err: unknown) => {
    const message =
      err instanceof Error ? err.message : 'Authentication failed. Please try again.';
    setErrorMsg(message.replace(/^AuthApiError:\s*/, ''));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { name } },
        });
        if (error) throw error;

        await api.signup({ email, password, name });
        localStorage.removeItem('student_os_demo_guest');

        if (data.session) {
          navigate('/onboarding');
        } else {
          setSuccessMsg(
            'Account created. If email confirmation is enabled, verify your inbox before signing in.'
          );
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;

        localStorage.removeItem('student_os_demo_guest');
        if (data.session?.access_token) {
          localStorage.setItem('student_os_auth_token', data.session.access_token);
        }
        await api.login({ email, password });
        const onboarded = await api.isOnboarded();
        navigate(onboarded ? '/' : '/onboarding');
      }
    } catch (err) {
      handleError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: 'github' | 'google') => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/` },
      });
      if (error) throw error;
    } catch (err) {
      handleError(err);
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!email.trim()) {
      setErrorMsg('Enter your email address first, then request a reset link.');
      return;
    }
    setErrorMsg(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      setSuccessMsg('Password reset link sent. Check your inbox.');
    } catch (err) {
      handleError(err);
    }
  };

  return (
    <div className="grid min-h-screen grid-cols-1 bg-canvas lg:grid-cols-12">
      {/* Form */}
      <div className="flex flex-col lg:col-span-7">
        <header className="flex items-center justify-between px-6 py-6 sm:px-10">
          <StudentOsLogo size={32} showText />
          <a
            href="https://github.com/Majidullask04/student-os"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 text-[12px] font-medium text-ink-muted transition-colors hover:text-ink sm:flex"
          >
            Documentation
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          </a>
        </header>

        <div className="flex flex-1 items-center justify-center px-6 pb-12 pt-4 sm:px-10">
          <div className="w-full max-w-[380px]">
            <div className="mb-7">
              <h1 className="text-[28px] font-semibold leading-tight text-ink">
                {isSignUp ? 'Create your workspace' : 'Sign in to Student OS'}
              </h1>
              <p className="mt-2 text-[13px] text-ink-soft">
                {isSignUp
                  ? 'One account for your syllabus, roadmap, projects and career.'
                  : 'Continue where your roadmap left off.'}
              </p>
            </div>

            {errorMsg && (
              <div
                className="mb-4 flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] text-danger"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div
                className="mb-4 flex items-start gap-2 rounded-md border border-success/20 bg-success-soft px-3 py-2.5 text-[12px] text-success"
                role="status"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>{successMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleOAuth('google')}
                disabled={loading}
                className="btn-secondary h-10"
              >
                <GoogleIcon className="h-4 w-4" />
                Google
              </button>
              <button
                type="button"
                onClick={() => handleOAuth('github')}
                disabled={loading}
                className="btn-secondary h-10"
              >
                <GithubIcon className="h-4 w-4" />
                GitHub
              </button>
            </div>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-line" />
              <span className="text-[11px] font-medium text-ink-muted">
                or continue with email
              </span>
              <span className="h-px flex-1 bg-line" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
              {isSignUp && (
                <div>
                  <label htmlFor="name" className="field-label">
                    Full name
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                      strokeWidth={1.75}
                    />
                    <input
                      id="name"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Alex Johnson"
                      className="field-input pl-9"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="email" className="field-label">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    strokeWidth={1.75}
                  />
                  <input
                    id="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@university.edu"
                    className="field-input pl-9"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="password" className="field-label">
                    Password
                  </label>
                  {!isSignUp && (
                    <button
                      type="button"
                      onClick={handleResetPassword}
                      className="mb-1.5 text-[11px] font-medium text-accent hover:text-accent-hover"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                    strokeWidth={1.75}
                  />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="At least 8 characters"
                    className="field-input pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="btn-icon absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} />
                    )}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary h-10 w-full">
                {loading
                  ? 'Please wait…'
                  : isSignUp
                    ? 'Create account'
                    : 'Sign in'}
                {!loading && <ArrowRight className="h-4 w-4" strokeWidth={1.75} />}
              </button>
            </form>

            <p className="mt-4 text-center text-[12px] text-ink-soft">
              {isSignUp ? 'Already have an account?' : 'No account yet?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setIsSignUp((value) => !value);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="font-semibold text-accent hover:text-accent-hover"
              >
                {isSignUp ? 'Sign in' : 'Create one'}
              </button>
            </p>

            <p className="mt-6 text-center text-[10px] leading-relaxed text-ink-muted">
              Your syllabus, roadmap and project data stay attached to this account.
            </p>
          </div>
        </div>
      </div>

      {/* Schematic panel */}
      <aside className="relative hidden flex-col justify-between border-l border-line bg-sidebar p-10 lg:col-span-5 lg:flex xl:p-14">
        <div>
          <p className="text-[11px] font-medium text-ink-muted">The workspace</p>
          <h2 className="mt-2 max-w-sm text-[22px] font-semibold leading-snug text-ink">
            One connected system from syllabus to offer letter.
          </h2>
        </div>

        <div className="flex flex-1 items-center justify-center py-8">
          <Relay
            className="hairline-plate hairline-plate--sidebar max-w-[420px]"
            intensity={0.6}
            aria-label="Diagram of four connected tracks: syllabus, roadmap, projects and career"
          />
        </div>

        <ol className="divide-y divide-line border-t border-line">
          {WORKFLOW.map((item) => (
            <li key={item.step} className="flex items-baseline gap-4 py-3">
              <span className="mono w-6 shrink-0 text-[11px] text-ink-muted">{item.step}</span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold text-ink">{item.label}</span>
                <span className="block text-[11px] leading-relaxed text-ink-soft">
                  {item.detail}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
};
