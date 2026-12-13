import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, UserPlus } from 'lucide-react';
import BrandLogo from '../components/common/BrandLogo';
import Button from '../components/common/Button';
import Input from '../components/common/Input';
import { useAuth } from '../hooks/useAuth';
import { isValidEmail, VALIDATION_LIMITS } from '../utils/validation';

export default function Register() {
  const { register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validateForm() {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.name = 'Name is required.';
    } else if (trimmedName.length > VALIDATION_LIMITS.NAME_MAX) {
      errors.name = `Name must be ${VALIDATION_LIMITS.NAME_MAX} characters or fewer.`;
    }

    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!isValidEmail(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (
      password.length < VALIDATION_LIMITS.PASSWORD_MIN ||
      password.length > VALIDATION_LIMITS.PASSWORD_MAX
    ) {
      errors.password = `Password must be between ${VALIDATION_LIMITS.PASSWORD_MIN} and ${VALIDATION_LIMITS.PASSWORD_MAX} characters.`;
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Confirm your password.';
    } else if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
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

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    try {
      const createdUser = await register({
        name: trimmedName,
        email: trimmedEmail,
        password,
      });

      navigate('/login', {
        replace: true,
        state: {
          from: location.state?.from,
          registeredEmail: createdUser?.email || trimmedEmail,
          registrationMessage: 'Account created successfully. Please sign in to continue.',
        },
      });
    } catch (error) {
      setFieldErrors(error?.fieldErrors || {});
      setServerError(error?.message || 'Unable to create account. Please try again.');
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
          <h1 className="page-title">Create account</h1>
          <p className="page-subtitle">Join FixVault to document and share solved bugs.</p>
        </div>

        {serverError && (
          <div className="alert alert--error" role="alert">
            <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>{serverError}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Input
            id="register-name"
            name="name"
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Ada Lovelace"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (fieldErrors.name) {
                setFieldErrors((prev) => ({ ...prev, name: '' }));
              }
            }}
            error={fieldErrors.name}
            required
            disabled={isSubmitting}
          />

          <Input
            id="register-email"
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
            id="register-password"
            name="password"
            label="Password"
            type="password"
            autoComplete="new-password"
            placeholder="Create a strong password"
            hint="Use 8–72 characters. Note: bcrypt evaluates up to 72 UTF-8 bytes."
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

          <Input
            id="register-confirm-password"
            name="confirmPassword"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
              }
            }}
            error={fieldErrors.confirmPassword}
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
            <UserPlus size={18} aria-hidden="true" />
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <p className="auth-footer">
          Already have an account?{' '}
          <Link to="/login" state={{ from: location.state?.from }}>
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
}
