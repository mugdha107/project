import React, { useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { authAPI } from '../../utils/api';
import './Auth.css';

const Register = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [loading, setLoading] = useState(false);

  const { name, email, password, confirmPassword } = formData;

  const onChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Password strength evaluation
  const passwordStrength = useMemo(() => {
    const pwd = password || '';
    let score = 0;
    const checks = {
      length: pwd.length >= 8,
      upper: /[A-Z]/.test(pwd),
      lower: /[a-z]/.test(pwd),
      number: /\d/.test(pwd),
      special: /[^A-Za-z0-9]/.test(pwd)
    };
    Object.values(checks).forEach(ok => { if (ok) score += 1; });
    let label = 'Weak';
    if (score >= 4) label = 'Strong';
    else if (score >= 3) label = 'Medium';
    return { score, label, checks };
  }, [password]);

  const onSubmit = async (e) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      const response = await authAPI.register({ name, email, password });
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('user', JSON.stringify(response.data));
      toast.success('Registration successful!');
      navigate('/dashboard');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card">
        <h2>Register for Expense Splitter</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label>Name</label>
            <input
              type="text"
              name="name"
              value={name}
              onChange={onChange}
              required
              placeholder="Enter your name"
            />
          </div>
          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              name="email"
              value={email}
              onChange={onChange}
              required
              placeholder="Enter your email"
            />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              name="password"
              value={password}
              onChange={onChange}
              required
              minLength="6"
              placeholder="Enter your password"
            />
            <div className="password-strength">
              <div className={`strength-bars ${passwordStrength.label.toLowerCase()}`}>
                <span className={passwordStrength.score >= 1 ? 'filled' : ''}></span>
                <span className={passwordStrength.score >= 2 ? 'filled' : ''}></span>
                <span className={passwordStrength.score >= 3 ? 'filled' : ''}></span>
                <span className={passwordStrength.score >= 4 ? 'filled' : ''}></span>
                <span className={passwordStrength.score >= 5 ? 'filled' : ''}></span>
              </div>
              <div className={`strength-label ${passwordStrength.label.toLowerCase()}`}>
                {password ? `Strength: ${passwordStrength.label}` : 'Use 8+ chars with case, number, symbol'}
              </div>
              <ul className="strength-hints">
                <li className={passwordStrength.checks.length ? 'ok' : ''}>At least 8 characters</li>
                <li className={passwordStrength.checks.upper ? 'ok' : ''}>An uppercase letter (A-Z)</li>
                <li className={passwordStrength.checks.number ? 'ok' : ''}>A number (0-9)</li>
                <li className={passwordStrength.checks.special ? 'ok' : ''}>A symbol (!@#$%)</li>
              </ul>
            </div>
          </div>
          <div className="form-group">
            <label>Confirm Password</label>
            <input
              type="password"
              name="confirmPassword"
              value={confirmPassword}
              onChange={onChange}
              required
              placeholder="Confirm your password"
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Registering...' : 'Register'}
          </button>
        </form>
        <p className="auth-link">
          Already have an account? <Link to="/login">Login here</Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
