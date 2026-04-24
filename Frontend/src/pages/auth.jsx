// Auth.jsx
import React, { useState, useRef, useEffect } from 'react';
import api from '../api/axios';
import '../styles/auth.css';

const Auth = () => {
  const [mode, setMode] = useState('login'); // login, signup, createOrg, forgotPassword
  const [step, setStep] = useState(1); // for forgot password flow
  
  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  
  // Error states
  const [errors, setErrors] = useState({});
  
  // Loading state
  const [loading, setLoading] = useState(false);

  // refs for focus traps
  const loginRef = useRef(null);
  const signupRef = useRef(null);
  const createOrgRef = useRef(null);
  const forgotRef = useRef(null);
  // transient storage for sensitive values (not persisted)
  const transientEmailRef = useRef('');

  // focus-trap hook
  const useFocusTrap = (ref, enabled) => {
    useEffect(() => {
      const node = ref?.current;
      if (!enabled || !node) return;

      const selector = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
      const focusable = Array.from(node.querySelectorAll(selector)).filter((el) => el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      const handleKey = (e) => {
        if (e.key !== 'Tab') return;
        if (e.shiftKey) {
          if (document.activeElement === first) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      node.addEventListener('keydown', handleKey);

      // focus first element when enabled
      const toFocus = node.querySelector('input, button, select, textarea, [tabindex]:not([tabindex="-1"])');
      toFocus?.focus();

      return () => node.removeEventListener('keydown', handleKey);
    }, [ref, enabled]);
  };

  // attach focus traps per mode
  useFocusTrap(loginRef, mode === 'login');
  useFocusTrap(signupRef, mode === 'signup');
  useFocusTrap(createOrgRef, mode === 'createOrg');
  useFocusTrap(forgotRef, mode === 'forgotPassword');

  const validateEmail = (email) => {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  };

  const validatePassword = (password) => {
    const hasMinLength = password.length >= 8;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);
    
    return {
      isValid: hasMinLength && hasUpperCase && hasLowerCase && hasNumber && hasSpecialChar,
      errors: {
        minLength: !hasMinLength,
        upperCase: !hasUpperCase,
        lowerCase: !hasLowerCase,
        number: !hasNumber,
        specialChar: !hasSpecialChar
      }
    };
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const newErrors = {};
    
    if (!email) newErrors.email = 'Email is required';
    else if (!validateEmail(email)) newErrors.email = 'Invalid email format';
    
    if (!password) newErrors.password = 'Password is required';
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setLoading(true);
    try {
      const response = await api.post('/auth/login', { email, password });
      const { token, user } = response.data;
      localStorage.setItem('token', token);
      if (user?.name) localStorage.setItem('userName', user.name);
      // store organization for dashboard usage (if any)
      if (user?.organization_id) localStorage.setItem('orgId', user.organization_id);
      setErrors({});
      // clear sensitive inputs
      setPassword('');
      setEmail('');
      // redirect based on role
      if (user?.role === 'ADMIN') {
        window.location.href = '/admin';
      } else {
        window.location.href = '/member';
      }
    } catch (error) {
      const msg = error.response?.data?.msg || error.response?.data?.message || 'Login failed';
      if (msg === 'User not found') newErrors.email = 'Email not registered';
      else if (msg === 'Invalid credentials') newErrors.password = 'Incorrect password';
      else newErrors.general = msg;
      setErrors(newErrors);
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    const newErrors = {};
    
    if (!name) newErrors.name = 'Name is required';
    if (!email) newErrors.email = 'Email is required';
    else if (!validateEmail(email)) newErrors.email = 'Invalid email format';
    if (!mobile) newErrors.mobile = 'Mobile number is required';
    if (!password) newErrors.password = 'Password is required';
    else {
      const validation = validatePassword(password);
      if (!validation.isValid) {
        const passwordErrors = [];
        if (validation.errors.minLength) passwordErrors.push('minimum 8 characters');
        if (validation.errors.upperCase) passwordErrors.push('one uppercase letter');
        if (validation.errors.lowerCase) passwordErrors.push('one lowercase letter');
        if (validation.errors.number) passwordErrors.push('one number');
        if (validation.errors.specialChar) passwordErrors.push('one special character');
        newErrors.password = `Password must contain: ${passwordErrors.join(', ')}`;
      }
    }
    if (password !== confirmPassword) newErrors.confirmPassword = 'Passwords do not match';
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setLoading(true);
    try {
      const response = await api.post('/auth/signup', { name, email, mobile, password });
      // auto-login after signup
      await new Promise((r) => setTimeout(r, 300));
      const loginRes = await api.post('/auth/login', { email, password });
      localStorage.setItem('token', loginRes.data.token);
      if (loginRes.data?.user?.name) localStorage.setItem('userName', loginRes.data.user.name);
      setErrors({});
      // clear sensitive inputs
      setPassword('');
      setConfirmPassword('');
      setEmail('');
      setName('');
      setMobile('');
      window.location.href = '/member';
    } catch (error) {
      const msg = error.response?.data?.msg || error.response?.data?.message || 'Signup failed';
      if (msg === 'User already exists') newErrors.email = 'Email already registered';
      else if (msg === 'Invalid email format') newErrors.email = 'Invalid email format';
      else newErrors.general = msg;
      setErrors(newErrors);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    const newErrors = {};
    
    if (!name) newErrors.name = 'Full name is required';
    if (!email) newErrors.email = 'Email is required';
    else if (!validateEmail(email)) newErrors.email = 'Invalid email format';
    if (!mobile) newErrors.mobile = 'Mobile number is required';
    if (!password) newErrors.password = 'Password is required';
    else {
      const validation = validatePassword(password);
      if (!validation.isValid) {
        const passwordErrors = [];
        if (validation.errors.minLength) passwordErrors.push('minimum 8 characters');
        if (validation.errors.upperCase) passwordErrors.push('one uppercase letter');
        if (validation.errors.lowerCase) passwordErrors.push('one lowercase letter');
        if (validation.errors.number) passwordErrors.push('one number');
        if (validation.errors.specialChar) passwordErrors.push('one special character');
        newErrors.password = `Password must contain: ${passwordErrors.join(', ')}`;
      }
    }
    if (!organizationName) newErrors.organizationName = 'Organization name is required';
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setLoading(true);
    try {
      const response = await api.post('/org/create-org', {
        name,
        email,
        mobile,
        password,
        orgName: organizationName,
      });
      // persist created organization id so admin dashboard has context
      const orgId = response.data?.organizationId || response.data?.organization_id || response.data?.organizationId;
      if (orgId) localStorage.setItem('orgId', String(orgId));
      // auto-login newly created admin
      const loginRes = await api.post('/auth/login', { email, password });
      localStorage.setItem('token', loginRes.data.token);
      if (loginRes.data?.user?.name) localStorage.setItem('userName', loginRes.data.user.name);
      setErrors({});
      // clear sensitive inputs
      setPassword('');
      setOrganizationName('');
      setEmail('');
      setName('');
      setMobile('');
      // after creating org, navigate to member view
      window.location.href = '/admin';
    } catch (error) {
      const msg = error.response?.data?.msg || error.response?.data?.message || 'Organization creation failed';
      if (msg === 'User already exists') newErrors.email = 'Email already registered';
      else newErrors.general = msg;
      setErrors(newErrors);
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    const newErrors = {};
    
    if (!email) newErrors.email = 'Email is required';
    else if (!validateEmail(email)) newErrors.email = 'Invalid email format';
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email });
      // keep email only transiently (not in React state)
      transientEmailRef.current = email;
      setEmail('');
      setStep(2);
      setErrors({});
    } catch (error) {
      const msg = error.response?.data?.msg || 'Failed to send OTP';
      if (msg === 'User not found') setErrors({ email: 'Email not registered' });
      else setErrors({ general: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const newErrors = {};
    
    if (!otp) newErrors.otp = 'OTP is required';
    else if (otp.length !== 6) newErrors.otp = 'OTP must be 6 digits';
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setLoading(true);
    try {
      // use transient email stored during send-otp
      const targetEmail = transientEmailRef.current || email;
      await api.post('/auth/verify-otp', { email: targetEmail, otp });
      setStep(3);
      setErrors({});
    } catch (error) {
      const msg = error.response?.data?.msg || 'Invalid OTP';
      if (msg === 'Invalid OTP') setErrors({ otp: 'Invalid OTP' });
      else if (msg === 'OTP expired') setErrors({ otp: 'OTP expired' });
      else setErrors({ general: msg });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    const newErrors = {};
    
    if (!newPassword) newErrors.newPassword = 'Password is required';
    else {
      const validation = validatePassword(newPassword);
      if (!validation.isValid) {
        const passwordErrors = [];
        if (validation.errors.minLength) passwordErrors.push('minimum 8 characters');
        if (validation.errors.upperCase) passwordErrors.push('one uppercase letter');
        if (validation.errors.lowerCase) passwordErrors.push('one lowercase letter');
        if (validation.errors.number) passwordErrors.push('one number');
        if (validation.errors.specialChar) passwordErrors.push('one special character');
        newErrors.newPassword = `Password must contain: ${passwordErrors.join(', ')}`;
      }
    }
    if (newPassword !== confirmNewPassword) newErrors.confirmNewPassword = 'Passwords do not match';
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    
    setLoading(true);
    try {
      const targetEmail = transientEmailRef.current || email;
      await api.post('/auth/reset-password', { email: targetEmail, newPassword });
      // clear transient and visible sensitive fields
      transientEmailRef.current = '';
      setMode('login');
      setStep(1);
      setEmail('');
      setOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setErrors({});
    } catch (error) {
      const msg = error.response?.data?.msg || 'Password reset failed';
      setErrors({ general: msg });
    } finally {
      setLoading(false);
    }
  };

  const renderLoginForm = () => (
    <form ref={loginRef} onSubmit={handleLogin}>
      <div className="form-top">
        <h2>Welcome to WorkHive</h2>
        <p className="subtitle">Login to your account</p>
      </div>

      <div className="form-body centered">
        <div className="form-group">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className={errors.email ? 'error' : ''}
          />
          {errors.email && <span className="error-text">{errors.email}</span>}
        </div>

        <div className="form-group">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className={errors.password ? 'error' : ''}
          />
          {errors.password && <span className="error-text">{errors.password}</span>}
        </div>

        {errors.general && <div className="error-text general">{errors.general}</div>}
      </div>

      <div className="form-bottom">
        <button type="submit" disabled={loading}>
          {loading ? 'Logging in...' : 'Login'}
        </button>

        <div className="links">
          <button type="button" onClick={() => {
            setMode('forgotPassword');
            setStep(1);
            setErrors({});
          }} className="link-btn">
            Forgot password?
          </button>
          <button type="button" onClick={() => {
            setMode('signup');
            setErrors({});
          }} className="link-btn">
            Don't have an account? Sign up
          </button>
          <button type="button" onClick={() => {
            setMode('createOrg');
            setErrors({});
          }} className="link-btn">
            Create organization
          </button>
        </div>
      </div>
    </form>
  );

  const renderSignupForm = () => (
    <form ref={signupRef} onSubmit={handleSignup}>
      <div className="form-top signup-top">
        <h2>Create account</h2>
        <p className="subtitle">Join WorkHive today</p>
      </div>

      <div className="form-body">
        <div className="form-group">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className={errors.name ? 'error' : ''}
          />
          {errors.name && <span className="error-text">{errors.name}</span>}
        </div>

        <div className="form-group">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className={errors.email ? 'error' : ''}
          />
          {errors.email && <span className="error-text">{errors.email}</span>}
        </div>

        <div className="form-group">
          <input
            type="tel"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="Mobile number"
            className={errors.mobile ? 'error' : ''}
          />
          {errors.mobile && <span className="error-text">{errors.mobile}</span>}
        </div>

        <div className="form-group">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className={errors.password ? 'error' : ''}
          />
          {errors.password && <span className="error-text">{errors.password}</span>}
        </div>

        <div className="form-group">
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm password"
            className={errors.confirmPassword ? 'error' : ''}
          />
          {errors.confirmPassword && <span className="error-text">{errors.confirmPassword}</span>}
        </div>

        {errors.general && <div className="error-text general">{errors.general}</div>}
      </div>

      <div className="form-bottom">
        <button type="submit" disabled={loading}>
          {loading ? 'Creating account...' : 'Sign up'}
        </button>

        <div className="links">
          <button type="button" onClick={() => {
            setMode('login');
            setErrors({});
          }} className="link-btn">
            Back to login
          </button>
        </div>
      </div>
    </form>
  );

  const renderCreateOrgForm = () => (
    <form ref={createOrgRef} onSubmit={handleCreateOrg}>
      <div className="form-top create-top">
        <h2>Create organization</h2>
        <p className="subtitle">Set up your workspace</p>
      </div>

      <div className="form-body">
        <div className="form-group">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className={errors.name ? 'error' : ''}
          />
          {errors.name && <span className="error-text">{errors.name}</span>}
        </div>

        <div className="form-group">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className={errors.email ? 'error' : ''}
          />
          {errors.email && <span className="error-text">{errors.email}</span>}
        </div>

        <div className="form-group">
          <input
            type="tel"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="Mobile number"
            className={errors.mobile ? 'error' : ''}
          />
          {errors.mobile && <span className="error-text">{errors.mobile}</span>}
        </div>

        <div className="form-group">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            className={errors.password ? 'error' : ''}
          />
          {errors.password && <span className="error-text">{errors.password}</span>}
        </div>

        <div className="form-group">
          <input
            type="text"
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            placeholder="Organization name"
            className={errors.organizationName ? 'error' : ''}
          />
          {errors.organizationName && <span className="error-text">{errors.organizationName}</span>}
        </div>

        {errors.general && <div className="error-text general">{errors.general}</div>}
      </div>

      <div className="form-bottom">
        <button type="submit" disabled={loading}>
          {loading ? 'Creating...' : 'Create organization'}
        </button>

        <div className="links">
          <button type="button" onClick={() => {
            setMode('login');
            setErrors({});
          }} className="link-btn">
            Back to login
          </button>
        </div>
      </div>
    </form>
  );

  const renderForgotPasswordForm = () => (
    <form ref={forgotRef} onSubmit={step === 1 ? handleSendOtp : step === 2 ? handleVerifyOtp : handleResetPassword}>
      <div className="form-top">
        {step === 1 && (
          <>
            <h2>Forgot password</h2>
            <p className="subtitle">Enter your email to receive OTP</p>
          </>
        )}
        {step === 2 && (
          <>
            <h2>Verify OTP</h2>
            <p className="subtitle">Enter the 6-digit code sent to {email}</p>
          </>
        )}
        {step === 3 && (
          <>
            <h2>Reset password</h2>
            <p className="subtitle">Create a new password</p>
          </>
        )}
      </div>

      <div className="form-body">
        {step === 1 && (
          <>
            <div className="form-group">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className={errors.email ? 'error' : ''}
              />
              {errors.email && <span className="error-text">{errors.email}</span>}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="form-group">
              <input
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                maxLength="6"
                className={errors.otp ? 'error' : ''}
              />
              {errors.otp && <span className="error-text">{errors.otp}</span>}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="form-group">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className={errors.newPassword ? 'error' : ''}
              />
              {errors.newPassword && <span className="error-text">{errors.newPassword}</span>}
            </div>

            <div className="form-group">
              <input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Confirm new password"
                className={errors.confirmNewPassword ? 'error' : ''}
              />
              {errors.confirmNewPassword && <span className="error-text">{errors.confirmNewPassword}</span>}
            </div>
          </>
        )}

        {errors.general && <div className="error-text general">{errors.general}</div>}
      </div>

      <div className="form-bottom">
        <button type="submit" disabled={loading}>
          {step === 1 ? (loading ? 'Sending...' : 'Send OTP') : step === 2 ? (loading ? 'Verifying...' : 'Verify OTP') : (loading ? 'Resetting...' : 'Reset password')}
        </button>

        <div className="links">
          <button type="button" onClick={() => {
            setMode('login');
            setStep(1);
            setErrors({});
          }} className="link-btn">
            Back to login
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <div className="auth-container">
      <div className="auth-card">
        <div className="auth-left">
          {mode === 'login' && renderLoginForm()}
          {mode === 'signup' && renderSignupForm()}
          {mode === 'createOrg' && renderCreateOrgForm()}
          {mode === 'forgotPassword' && renderForgotPasswordForm()}
        </div>
        
        <div className="auth-right">
          <div className="image-overlay"></div>
          <svg className="illustration" viewBox="0 0 800 600" xmlns="http://www.w3.org/2000/svg">
            <rect width="800" height="600" fill="#6B46C1" opacity="0.1"/>
            <circle cx="400" cy="300" r="150" fill="#9F7AEA" opacity="0.2"/>
            <rect x="250" y="200" width="300" height="200" rx="10" fill="#805AD5" opacity="0.3"/>
            <rect x="300" y="150" width="200" height="50" rx="5" fill="#B794F4" opacity="0.4"/>
            <circle cx="400" cy="400" r="30" fill="#D6BCFA" opacity="0.5"/>
            <path d="M300 350 L500 350" stroke="#E9D8FD" strokeWidth="3" opacity="0.6"/>
            <path d="M320 370 L480 370" stroke="#E9D8FD" strokeWidth="2" opacity="0.4"/>
            <circle cx="250" cy="250" r="20" fill="#9F7AEA" opacity="0.3"/>
            <circle cx="550" cy="280" r="15" fill="#B794F4" opacity="0.3"/>
            <path d="M150 450 L650 450" stroke="#E9D8FD" strokeWidth="4" opacity="0.3"/>
            <rect x="350" y="450" width="100" height="40" rx="5" fill="#805AD5" opacity="0.3"/>
          </svg>
          <div className="image-content">
            <h3>Work smarter together</h3>
            <p>Collaborate seamlessly with your team</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;