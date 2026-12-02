import React, { useState } from 'react';
import { ArrowRight, Loader2, Lock, Mail, Radar, User } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { saveClientSupabaseConfig } from '../../lib/supabase';

export const AuthScreen: React.FC = () => {
  const { signIn, signUp, refreshIntegrations, showToast } = useApp();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signIn(email, password);
        showToast('Bem-vindo de volta ao Lead Scanner Lite.', 'success');
      } else {
        const res = await signUp(email, password, fullName);
        if (res.needsConfirmation) {
          setFeedback(
            'Conta criada. Verifique seu e-mail para confirmar o cadastro antes de entrar.'
          );
        } else {
          showToast('Conta criada com sucesso.', 'success');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível autenticar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisconnectLocal = async () => {
    saveClientSupabaseConfig('', '');
    await refreshIntegrations();
  };

  return (
    <div className="min-h-screen bg-[#090A0C] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-xl border border-[#262A30] bg-[#14161A] p-8">
        <div className="flex items-center gap-3 mb-7">
          <div className="h-10 w-10 rounded-lg border border-[#C5A46D]/30 bg-[#C5A46D]/10 flex items-center justify-center text-[#C5A46D]">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#F5F5F5] leading-tight">
              Lead Scanner Lite
            </h1>
            <p className="text-xs text-[#9299A3]">
              Acesso protegido via Supabase Auth + RLS
            </p>
          </div>
        </div>

        <div className="flex rounded-lg border border-[#262A30] bg-[#090A0C] p-1 mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setFeedback(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'login'
                ? 'bg-[#14161A] text-[#F5F5F5] border border-[#262A30]'
                : 'text-[#9299A3] hover:text-[#F5F5F5]'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
              setFeedback(null);
            }}
            className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
              mode === 'signup'
                ? 'bg-[#14161A] text-[#F5F5F5] border border-[#262A30]'
                : 'text-[#9299A3] hover:text-[#F5F5F5]'
            }`}
          >
            Criar conta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-medium text-[#9299A3] mb-1.5">
                Nome completo
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-[#9299A3] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Seu nome"
                  className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] pl-9 pr-3 py-2.5 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#9299A3] mb-1.5">E-mail</label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#9299A3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@empresa.com.br"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] pl-9 pr-3 py-2.5 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#9299A3] mb-1.5">Senha</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#9299A3] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo de 6 caracteres"
                className="w-full rounded-lg border border-[#262A30] bg-[#090A0C] pl-9 pr-3 py-2.5 text-sm text-[#F5F5F5] placeholder:text-[#68707C] focus:border-[#C5A46D] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-[#B55D5D]/40 bg-[#B55D5D]/10 px-3 py-2.5 text-xs text-[#DF9494]">
              {error}
            </div>
          )}

          {feedback && (
            <div className="rounded-lg border border-[#4BA36E]/40 bg-[#4BA36E]/10 px-3 py-2.5 text-xs text-[#7FD4A0]">
              {feedback}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#C5A46D] px-4 py-2.5 text-sm font-semibold text-[#090A0C] hover:bg-[#D4B57E] transition-colors disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                {mode === 'login' ? 'Entrar no CRM' : 'Criar conta'}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#262A30] flex items-center justify-between text-xs text-[#9299A3]">
          <span>Quer testar sem Supabase agora?</span>
          <button
            type="button"
            onClick={handleDisconnectLocal}
            className="text-[#C5A46D] hover:underline font-medium"
          >
            Usar modo local
          </button>
        </div>
      </div>
    </div>
  );
};
