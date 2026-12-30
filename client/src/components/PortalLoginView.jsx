import { useState, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import {
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Users,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import PeervoMark from './PeervoMark';
import { isValidEmail, validateRequiredText } from '../utils/validation';

const PORTAL_CONFIG = {
  student: {
    asideEyebrow: 'Your campus, connected',
    asideTitle: (
      <>
        Learn together.
        <br />
        Build what’s next.
      </>
    ),
    asideSubtitle:
      'A focused home for student projects, useful notes, and the people who make ideas real.',
    asideHighlights: [
      'Showcase work you are proud of',
      'Find notes when you need them',
      'Collaborate in real time',
    ],
    asideGradient: 'from-indigo-600 via-indigo-700 to-violet-900',
    badgeClass: 'bg-gradient-to-tr from-primary to-violet-600 text-on-primary',
    title: 'Student Login',
    subtitle: 'Sign in to continue your student journey',
    emailPlaceholder: 'alex@uni.edu',
    submitLabel: 'Sign in to Student Portal',
    defaultRedirect: '/dashboard',
  },
  admin: {
    asideEyebrow: 'Campus administration',
    asideTitle: (
      <>
        Manage Peervo.
        <br />
        Support your campus.
      </>
    ),
    asideSubtitle:
      'Dedicated administrative access for moderating content, reviewing activity, and managing users.',
    asideHighlights: [
      'Monitor platform and campus activity',
      'Moderate projects, notes, and comments',
      'Manage student accounts safely',
    ],
    asideGradient: 'from-slate-900 via-slate-800 to-indigo-950',
    badgeClass: 'bg-slate-900 text-white',
    title: 'Admin Login',
    subtitle: 'Sign in to manage Peervo campus activity',
    emailPlaceholder: 'admin@peervo.edu',
    submitLabel: 'Sign in to Admin Portal',
    defaultRedirect: '/admin',
  },
};

export default function PortalLoginView({ portal = 'student' }) {
  const isAdminPortal = portal === 'admin';
  const config = PORTAL_CONFIG[isAdminPortal ? 'admin' : 'student'];

  const { login } = useContext(AuthContext);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    if (!isValidEmail(email)) {
      setSubmitting(false);
      setError('Please enter a valid email address.');
      return;
    }

    const passwordError = validateRequiredText(password, 'Password', 8);
    if (passwordError) {
      setSubmitting(false);
      setError(passwordError);
      return;
    }

    try {
      const signedInUser = await login(email, password, isAdminPortal ? 'admin' : 'student');
      navigate(isAdminPortal || signedInUser.isAdmin ? '/admin' : config.defaultRedirect);
    } catch (err) {
      if (err.code === 'ERR_NETWORK' || err.message?.includes('Network Error')) {
        const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname);
        setError(
          isLocalDevelopment
            ? 'Cannot connect to the backend. Make sure "npm run dev" is running in your terminal.'
            : 'Peervo cannot reach the login service right now. Please try again shortly.'
        );
      } else {
        setError(err.response?.data?.message || 'Invalid email or password. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-5xl grid overflow-hidden rounded-[2rem] border border-ink/[0.09] bg-surface/70 shadow-2xl shadow-indigo-950/30 backdrop-blur-2xl lg:grid-cols-[1.05fr_0.95fr]">
        <aside
          className={`relative hidden overflow-hidden bg-gradient-to-br ${config.asideGradient} p-10 lg:flex lg:flex-col lg:justify-between`}
        >
          <div className="absolute -right-24 -top-20 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-emerald-300/20 blur-2xl" />
          <div className="relative">
            <PeervoMark className="mb-10 h-12 w-12" />
            <p className="mb-4 text-xs font-extrabold uppercase tracking-[0.22em] text-on-primary-muted">
              {config.asideEyebrow}
            </p>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white">
              {config.asideTitle}
            </h1>
            <p className="mt-5 max-w-sm text-sm leading-6 text-on-primary-muted/80">
              {config.asideSubtitle}
            </p>
          </div>
          <div className="relative space-y-3">
            {config.asideHighlights.map((item) => (
              <div key={item} className="flex items-center gap-3 text-sm font-semibold text-white">
                <CheckCircle2 className="h-4 w-4 text-on-primary-muted" />
                {item}
              </div>
            ))}
          </div>
        </aside>

        <div className="relative p-7 sm:p-10">
          <div className="absolute top-0 right-0 w-48 h-48 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="mb-7 text-center">
            <div
              className={`mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl shadow-md ${config.badgeClass}`}
            >
              {isAdminPortal ? <ShieldCheck className="h-6 w-6" /> : <GraduationCap className="h-6 w-6" />}
            </div>
            <h2 className="text-2xl font-extrabold text-ink tracking-tight">{config.title}</h2>
            <p className="mt-1 text-sm text-muted">{config.subtitle}</p>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-600 text-xs font-semibold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-5 h-5 text-muted absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={config.emailPlaceholder}
                  className="input-field py-2.5 pl-11 pr-4"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink uppercase tracking-wider mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-5 h-5 text-muted absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={6}
                  maxLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value.slice(0, 8))}
                  placeholder="••••••••"
                  className="input-field py-2.5 pl-11 pr-4"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="primary-button w-full px-4 py-3.5 mt-2"
            >
              <span>{submitting ? 'Signing in...' : config.submitLabel}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {isAdminPortal ? (
            <>
              <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-primary-strong" />
                Authorized administrators only
              </div>
              <p className="text-center text-xs text-muted mt-4">
                Are you a student?{' '}
                <Link to="/login" className="text-primary-strong hover:underline font-semibold">
                  Go to Student Login
                </Link>
              </p>
            </>
          ) : (
            <>
              <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-muted">
                <Users className="h-3.5 w-3.5 text-primary-strong" />
                Join students who build together
              </div>
              <p className="text-center text-xs text-muted mt-4">
                Don't have an account?{' '}
                <Link to="/register" className="text-primary-strong hover:underline font-semibold">
                  Create Profile
                </Link>
              </p>
              <p className="text-center text-xs text-muted mt-2">
                Administrator?{' '}
                <Link to="/admin/login" className="text-primary-strong hover:underline font-semibold">
                  Admin Login
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
