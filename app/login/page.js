'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../auth-context';

export default function LoginPage() {
  const router = useRouter();
  const { login, recuperarSenha } = useAuth();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [modo, setModo] = useState('login'); // 'login' ou 'recuperar'

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const result = await login(email, password);

    if (result.success) {
      router.push('/');
    } else {
      setErrorMsg(result.error || 'Email ou senha incorretos');
      setLoading(false);
    }
  };

  const handleRecuperar = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    const result = await recuperarSenha(email);

    if (result.success) {
      setSuccessMsg('Email de recuperação enviado! Verifique sua caixa de entrada.');
    } else {
      setErrorMsg(result.error || 'Erro ao enviar email');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#0d0d14] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-cyan-500 to-violet-600 rounded-2xl mb-4">
            <span className="text-3xl font-black text-white">M</span>
          </div>
          <h1 className="text-2xl font-bold text-white">MyRenda</h1>
          <p className="text-slate-400 mt-2">
            {modo === 'login' ? 'Faça login para acessar sua conta' : 'Recupere sua senha'}
          </p>
        </div>

        <div className="bg-[#1a1a28] rounded-2xl p-8 border border-[#2d2d3d]">
          {errorMsg && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-emerald-400 text-sm">
              {successMsg}
            </div>
          )}

          {modo === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-2">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 bg-[#0d0d14] border border-[#2d2d3d] rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  placeholder="seu@email.com"
                  required
                />
              </div>

              <div>
                <label className="block text-sm text-slate-400 mb-2">Senha</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 bg-[#0d0d14] border border-[#2d2d3d] rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  placeholder="••••••••"
                  required
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => { setModo('recuperar'); setErrorMsg(''); setSuccessMsg(''); }}
                  className="text-sm text-cyan-400 hover:underline"
                >
                  Esqueci minha senha
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-semibold rounded-lg hover:opacity-90 disabled:opacity-50"
              >
                {loading ? 'Entrando...' : 'Entrar'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRecuperar} className="space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-2">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 bg-[#0d0d14] border border-[#2d2d3d] rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                  placeholder="seu@email.com"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-semibold rounded-lg hover:opacity-90 disabled:opacity-50"
              >
                {loading ? 'Enviando...' : 'Enviar link de recuperação'}
              </button>

              <button
                type="button"
                onClick={() => { setModo('login'); setErrorMsg(''); setSuccessMsg(''); }}
                className="w-full py-3 bg-[#0d0d14] border border-[#2d2d3d] text-slate-400 font-medium rounded-lg hover:bg-[#2d2d3d]"
              >
                Voltar ao login
              </button>
            </form>
          )}
        </div>

        <p className="text-center mt-6 text-slate-400">
          Não tem uma conta?{' '}
          <Link href="/cadastro" className="text-cyan-400 hover:underline">Cadastre-se grátis</Link>
        </p>

        <p className="text-center mt-4">
          <Link href="/" className="text-slate-500 hover:text-white text-sm">← Voltar para a plataforma</Link>
        </p>
      </div>
    </div>
  );
}
