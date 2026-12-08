import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Kanban,
  Layers,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ApiError, authApi } from '../api/client'
import { BrandMark } from '../components/BrandMark'
import type { User } from '../types/auth'

interface LoginPageProps {
  onSuccess: (user: User) => void
  sessionNotice?: string | null
}

interface FieldErrors {
  email?: string
  password?: string
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginPage({ onSuccess, sessionNotice }: LoginPageProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function validate(): FieldErrors {
    const errors: FieldErrors = {}
    const trimmedEmail = email.trim()

    if (!trimmedEmail) {
      errors.email = 'Email address is required.'
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.'
    }

    if (!password) {
      errors.password = 'Password is required.'
    } else if (password.length < 6) {
      errors.password = 'Password must be at least 6 characters.'
    }

    return errors
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setServerError(null)

    const errors = validate()
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      return
    }

    setSubmitting(true)
    try {
      const response = await authApi.login(email.trim(), password)
      onSuccess(response.user)
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.detail)
      } else {
        setServerError('Something went wrong while signing in.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  function fillDemoCredentials() {
    setEmail('demo@laneboard.dev')
    setPassword('DemoPass123!')
    setFieldErrors({})
    setServerError(null)
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Brand Showcase Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#1E1714] p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(194,89,63,0.24),transparent_50%),radial-gradient(circle_at_bottom_right,rgba(168,72,48,0.18),transparent_48%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <BrandMark size="md" />
          <span className="text-lg font-semibold tracking-tight text-white">
            LaneBoard
          </span>
        </div>

        <div className="relative z-10 my-auto space-y-8 py-8">
          <div className="space-y-3">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#C2593F]/35 bg-[#C2593F]/15 px-3 py-1 text-xs font-medium text-[#F2A995]">
              <Sparkles className="h-3.5 w-3.5" />
              Team Issue Tracking
            </p>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white xl:text-4xl">
              Plan clearly. Ship predictably.
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-[#C7B9AE]">
              Organize team workflows, keep priorities visible, and move work
              smoothly from backlog to done in one calm workspace.
            </p>
          </div>

          {/* Minimal Product Highlight Card */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              </div>
              <span className="text-[11px] font-medium text-[#B8ABA1]">
                Workspace Preview
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#2A201C]/80 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Kanban className="h-4 w-4 text-[#E8846B]" />
                  <span className="text-xs font-medium text-[#F5EFEA]">
                    Structured lanes for every team
                  </span>
                </div>
                <span className="rounded bg-[#C2593F]/20 px-1.5 py-0.5 text-[10px] font-medium text-[#F2A995]">
                  Boards
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#2A201C]/80 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <Layers className="h-4 w-4 text-amber-300" />
                  <span className="text-xs font-medium text-[#F5EFEA]">
                    Clear priorities without clutter
                  </span>
                </div>
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                  Focus
                </span>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#2A201C]/80 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs font-medium text-[#F5EFEA]">
                    Private, authenticated workspaces
                  </span>
                </div>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                  Secure
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-6 text-xs text-[#B8ABA1]">
          <span>LaneBoard</span>
          <span>Issue &amp; Project Workspace</span>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="flex flex-col justify-center bg-[#FAF7F2] px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mx-auto w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandMark size="md" />
            <div>
              <h1 className="text-lg font-semibold text-[#231A16]">
                LaneBoard
              </h1>
              <p className="text-xs text-[#6E6259]">
                Issue &amp; Project Workspace
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E7E0D6] bg-white p-7 shadow-sm shadow-[#231A16]/5 sm:p-9">
            <div className="mb-6">
              <h1 className="text-2xl font-semibold tracking-tight text-[#231A16]">
                Welcome back
              </h1>
              <p className="mt-1.5 text-sm text-[#6E6259]">
                Sign in with your workspace email and password.
              </p>
            </div>

            {sessionNotice && !serverError && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{sessionNotice}</span>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{serverError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6259]" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }))
                      }
                    }}
                    placeholder="name@company.com"
                    aria-invalid={Boolean(fieldErrors.email)}
                    className={`block w-full rounded-xl border bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none transition ${
                      fieldErrors.email
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10'
                        : 'border-[#E7E0D6] focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15'
                    }`}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold uppercase tracking-wide text-[#6E6259]"
                  >
                    Password
                  </label>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6259]" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          password: undefined,
                        }))
                      }
                    }}
                    placeholder="Enter your password"
                    aria-invalid={Boolean(fieldErrors.password)}
                    className={`block w-full rounded-xl border bg-white py-2.5 pl-10 pr-10 text-sm text-[#231A16] placeholder-[#9C8E83] outline-none transition ${
                      fieldErrors.password
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-4 focus:ring-rose-500/10'
                        : 'border-[#E7E0D6] focus:border-[#C2593F] focus:ring-4 focus:ring-[#C2593F]/15'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#6E6259] transition hover:bg-[#F3EDE4] hover:text-[#231A16]"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#C2593F] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#C2593F]/20 transition hover:bg-[#A84830] focus:outline-none focus:ring-4 focus:ring-[#C2593F]/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Signing in...</span>
                  </>
                ) : (
                  <>
                    <span>Sign in to workspace</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#231A16]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Demo Account</span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-[#6E6259]">
                    demo@laneboard.dev &middot; DemoPass123!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fillDemoCredentials}
                  className="shrink-0 rounded-lg border border-[#E7E0D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#231A16] shadow-2xs transition hover:border-[#D4C9BA] hover:bg-[#F3EDE4]"
                >
                  Use demo
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
