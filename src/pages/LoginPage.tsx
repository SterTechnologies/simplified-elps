import React, { useState } from 'react';
import { Mail, Lock, User as UserIcon, LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type Mode = 'signin' | 'signup' | 'forgot';

export default function LoginPage() {
  const { signInWithPassword, signUpWithPassword, signInWithOAuth, sendPasswordReset } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setError(null);
    setInfo(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    reset();
    setBusy(true);
    try {
      if (mode === 'signin') {
        const { error } = await signInWithPassword(email, password);
        if (error) setError(error);
      } else if (mode === 'signup') {
        const { error } = await signUpWithPassword(email, password, fullName);
        if (error) setError(error);
        else setInfo('Account created. Check your email to confirm, then sign in.');
      } else {
        const { error } = await sendPasswordReset(email);
        if (error) setError(error);
        else setInfo('Password reset email sent. Check your inbox.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: 'google' | 'azure') => {
    reset();
    const { error } = await signInWithOAuth(provider);
    if (error) setError(error);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8">
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-indigo-600 rounded-xl flex items-center justify-center mx-auto mb-3">
            <LogIn className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Leave Planner</h1>
          <p className="text-sm text-slate-500 mt-1">
            {mode === 'signin' && 'Sign in to your account'}
            {mode === 'signup' && 'Create a new account'}
            {mode === 'forgot' && 'Reset your password'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Full Name</label>
              <div className="relative">
                <UserIcon className="absolute left-3 top-2.5 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  placeholder="Jane Doe"
                  className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@company.com"
                  className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          )}
          {mode === 'forgot' && (
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 w-5 h-5 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@company.com"
                  className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          )}

          {(mode === 'signin' || mode === 'signup') && (
            <div>
              <label className="block text-sm font-medium text-slate-600 mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 w-5 h-5 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>
          )}

          {error && <p className="text-sm text-red-600 bg-red-50 p-2 rounded">{error}</p>}
          {info && <p className="text-sm text-green-700 bg-green-50 p-2 rounded">{info}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg flex items-center justify-center gap-2"
          >
            {mode === 'signin' && <LogIn className="w-5 h-5" />}
            {mode === 'signup' && <UserPlus className="w-5 h-5" />}
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Send Reset Link'}
          </button>
        </form>

        {mode !== 'forgot' && (
          <>
            <div className="flex items-center gap-3 my-4">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-xs text-slate-400">or continue with</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => handleOAuth('google')}
                className="border border-slate-300 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50"
              >
                Google
              </button>
              <button
                onClick={() => handleOAuth('azure')}
                className="border border-slate-300 rounded-lg py-2.5 text-sm font-medium hover:bg-slate-50"
              >
                Microsoft
              </button>
            </div>
          </>
        )}

        <div className="mt-6 text-center text-sm space-y-1">
          {mode === 'signin' && (
            <>
              <button onClick={() => { setMode('forgot'); reset(); }} className="text-indigo-600 hover:underline">
                Forgot password?
              </button>
              <p className="text-slate-500">
                No account?{' '}
                <button onClick={() => { setMode('signup'); reset(); }} className="text-indigo-600 hover:underline">
                  Sign up
                </button>
              </p>
            </>
          )}
          {mode === 'signup' && (
            <p className="text-slate-500">
              Have an account?{' '}
              <button onClick={() => { setMode('signin'); reset(); }} className="text-indigo-600 hover:underline">
                Sign in
              </button>
            </p>
          )}
          {mode === 'forgot' && (
            <button onClick={() => { setMode('signin'); reset(); }} className="text-indigo-600 hover:underline">
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}