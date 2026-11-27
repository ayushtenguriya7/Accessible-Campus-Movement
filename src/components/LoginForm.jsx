'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { loginSchema } from '@/lib/authValidation';

function PasswordEyeIcon({ visible }) {
  if (visible) {
    return (
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
        />
      </svg>
    );
  }

  return (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18"
      />
    </svg>
  );
}

export default function LoginForm() {
  const router = useRouter();
  const [registrationNo, setRegistrationNo] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    // 1. Validate inputs on the frontend using Zod
    const parsed = loginSchema.safeParse({ registrationNo, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please enter registration number and password');
      return;
    }

    // 2. Send credentials to the login API
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials');
        return;
      }

      // 3. Redirect to dashboard after login cookie is set
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Unable to reach server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full bg-white rounded-2xl shadow-lg p-8 sm:p-10 border border-slate-100">
      <h1 className="text-3xl font-semibold text-slate-800 mb-6">Log in</h1>

      {error && (
        <div
          role="alert"
          className="mb-5 p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Registration Number */}
        <div className="relative">
          <input
            type="text"
            required
            value={registrationNo}
            onChange={(e) => setRegistrationNo(e.target.value)}
            placeholder="11111111"
            aria-label="Registration number"
            className="w-full bg-blue-50 text-slate-900 py-3.5 pl-4 pr-12 rounded-xl outline-none focus:ring-2 focus:ring-blue-400 font-medium"
          />
          <div className="absolute inset-y-0 right-0 flex items-center pr-4 pointer-events-none text-slate-600">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
          </div>
        </div>

        {/* Password */}
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••"
            aria-label="Password"
            className="w-full bg-blue-50 text-slate-900 py-3.5 pl-4 pr-12 rounded-xl outline-none focus:ring-2 focus:ring-blue-400 font-medium"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-600 hover:text-slate-800"
          >
            <PasswordEyeIcon visible={showPassword} />
          </button>
        </div>

        {/* Submit */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-orange-500 hover:bg-orange-600 text-white font-semibold text-lg rounded-xl shadow transition disabled:opacity-60"
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </div>
      </form>
    </div>
  );
}
