'use client';

import { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from './lib/supabase';

const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // Buscar perfil do usuário
  const fetchProfile = async (userId) => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    
    if (data) {
      setProfile(data);
    }
  };

  useEffect(() => {
    // Verificar sessão atual
    const getSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setUser(session?.user ?? null);
      if (session?.user) {
        await fetchProfile(session.user.id);
      }
      setLoading(false);
    };

    getSession();

    // Escutar mudanças de autenticação
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) {
        await fetchProfile(session.user.id);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Login com email e senha
  const login = async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        // Traduzir erros comuns
        let msg = error.message;
        if (msg.includes('Invalid login credentials')) {
          msg = 'Email ou senha incorretos';
        } else if (msg.includes('Email not confirmed')) {
          msg = 'Confirme seu email antes de fazer login';
        }
        return { success: false, error: msg };
      }

      return { success: true, user: data.user };
    } catch (error) {
      return { success: false, error: 'Erro ao fazer login' };
    }
  };

  // Cadastro com email e senha
  const cadastro = async (nome, email, password) => {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            nome: nome,
            full_name: nome,
          }
        }
      });

      if (error) {
        let msg = error.message;
        if (msg.includes('already registered')) {
          msg = 'Este email já está cadastrado';
        } else if (msg.includes('Password should be')) {
          msg = 'A senha deve ter pelo menos 6 caracteres';
        }
        return { success: false, error: msg };
      }

      // Criar perfil do usuário na tabela profiles
      if (data.user) {
        await supabase.from('profiles').upsert({
          id: data.user.id,
          nome: nome,
          email: email,
          plano: 'free',
          created_at: new Date().toISOString(),
        });
      }

      return { success: true, user: data.user, needsConfirmation: !data.session };
    } catch (error) {
      return { success: false, error: 'Erro ao criar conta' };
    }
  };

  // Logout
  const logout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setProfile(null);
  };

  // Recuperar senha
  const recuperarSenha = async (email) => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: 'Erro ao enviar email' };
    }
  };

  // Atualizar perfil
  const atualizarPerfil = async (dados) => {
    if (!user) return { success: false, error: 'Não autenticado' };
    
    try {
      const { error } = await supabase
        .from('profiles')
        .update(dados)
        .eq('id', user.id);

      if (error) {
        return { success: false, error: error.message };
      }

      await fetchProfile(user.id);
      return { success: true };
    } catch (error) {
      return { success: false, error: 'Erro ao atualizar perfil' };
    }
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      profile,
      loading, 
      login, 
      cadastro, 
      logout, 
      recuperarSenha,
      atualizarPerfil,
      supabase 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
