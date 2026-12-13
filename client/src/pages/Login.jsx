import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, LogIn } from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import Button from '../components/common/Button';
import Input from '../components/common/Input';
import { useAuth } from '../hooks/useAuth';
import { getSafeRedirectPath } from '../utils/authHelpers';
import { isValidEmail } from '../utils/validation';

export default function Login() {
  const { login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const registrationMessage = location.state?.registrationMessage || '';
  const initialEmail =
    typeof location.state?.registeredEmail === 'string'
      ? location.state.registeredEmail
      : '';

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validateForm() {
    const errors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = 'Enter your email address.';
    } else if (!isValidEmail(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Enter your password.';
    }

    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;

    setServerError('');
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      await login({
        email: email.trim(),
        password,
      });
      const destination = getSafeRedirectPath(location.state?.from, '/dashboard');
      navigate(destination, { replace: true });
    } catch (error) {
      setFieldErrors(error?.fieldErrors || {});
      setServerError(error?.message || 'Unable to sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="guest-shell">
      <main className="guest-card">
        <div className="auth-header">
          <div className="auth-brand">
            <BrandLogo showTagline />
          </div>
          <h1 className="page-title">Welcome back</h1>
          <p className="page-subtitle">Sign in to access your FixVault knowledge base.</p>
        </div>

        {registrationMessage && !serverError && (
          <div className="alert alert--success" role="status">
            <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{registrationMessage}</span>
          </div>
        )}

        {serverError && (
          <div className="alert alert--error" role="alert">
            <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{serverError}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Input
            id="login-email"
            name="email"
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="developer@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: '' }));
              }
            }}
            error={fieldErrors.email}
            required
            disabled={isSubmitting}
          />

          <Input
            id="login-password"
            name="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: '' }));
              }
            }}
            error={fieldErrors.password}
            required
            showPasswordToggle
            disabled={isSubmitting}
          />

          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            className="auth-submit-btn"
          >
            <LogIn size={18} aria-hidden="true" />
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <p className="auth-footer">
          New to FixVault?{' '}
          <Link to="/register" state={{ from: location.state?.from }}>
            Create an account
          </Link>
        </p>
      </main>
    </div>
  );
}
