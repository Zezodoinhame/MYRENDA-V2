import { NextResponse } from 'next/server';

// Credenciais ANBIMA
const ANBIMA_CLIENT_ID = 'gQ8PFOoFmd3Y';
const ANBIMA_CLIENT_SECRET = 'AuCnjSsIYGGX';
const ANBIMA_BASE_URL = 'https://api.anbima.com.br';

// Cache do token (em memória - em produção usar Redis)
let tokenCache = {
  access_token: null,
  expires_at: null
};

// Função para obter access_token
async function getAccessToken() {
  // Verificar se token ainda é válido (com margem de 5 min)
  if (tokenCache.access_token && tokenCache.expires_at && Date.now() < tokenCache.expires_at - 300000) {
    return tokenCache.access_token;
  }

  // Gerar Basic Auth
  const credentials = Buffer.from(`${ANBIMA_CLIENT_ID}:${ANBIMA_CLIENT_SECRET}`).toString('base64');

  try {
    const response = await fetch(`${ANBIMA_BASE_URL}/oauth/access-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Basic ${credentials}`
      },
      body: JSON.stringify({ grant_type: 'client_credentials' })
    });

    if (!response.ok) {
      throw new Error(`Auth error: ${response.status}`);
    }

    const data = await response.json();
    
    // Cachear token
    tokenCache = {
      access_token: data.access_token,
      expires_at: Date.now() + (data.expires_in * 1000)
    };

    return data.access_token;
  } catch (error) {
    console.error('Erro ao obter token ANBIMA:', error);
    throw error;
  }
}

// Função genérica para fazer requisições à ANBIMA
async function anbimaRequest(endpoint, params = {}) {
  const accessToken = await getAccessToken();
  
  // Construir URL com query params
  const url = new URL(`${ANBIMA_BASE_URL}${endpoint}`);
  Object.keys(params).forEach(key => {
    if (params[key] !== undefined && params[key] !== null) {
      url.searchParams.append(key, params[key]);
    }
  });

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'client_id': ANBIMA_CLIENT_ID,
      'access_token': accessToken
    }
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`ANBIMA API error ${response.status}: ${errorText}`);
  }

  return response.json();
}

// API Routes Handler
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get('tipo');
  const codigo = searchParams.get('codigo');
  const data = searchParams.get('data');
  const dataInicio = searchParams.get('data-inicio');
  const dataFim = searchParams.get('data-fim');
  const page = searchParams.get('page') || '0';
  const size = searchParams.get('size') || '100';

  try {
    let resultado;

    switch (tipo) {
      // ========== FUNDOS ==========
      case 'fundos':
        resultado = await anbimaRequest('/feed/fundos/v1/fundos', { page, size });
        break;

      case 'fundo-detalhe':
        if (!codigo) return NextResponse.json({ error: 'Código do fundo é obrigatório' }, { status: 400 });
        resultado = await anbimaRequest(`/feed/fundos/v1/fundos/${codigo}`);
        break;

      case 'fundo-historico':
        if (!codigo) return NextResponse.json({ error: 'Código do fundo é obrigatório' }, { status: 400 });
        resultado = await anbimaRequest(`/feed/fundos/v1/fundos/${codigo}/serie-historica`, {
          'data-inicio': dataInicio,
          'data-fim': dataFim
        });
        break;

      // ========== DEBÊNTURES ==========
      case 'debentures':
        resultado = await anbimaRequest('/feed/precos-indices/v1/debentures/mercado-secundario', { data });
        break;

      case 'debentures-curvas':
        resultado = await anbimaRequest('/feed/precos-indices/v1/debentures/curvas-credito', { data });
        break;

      case 'projecoes':
        resultado = await anbimaRequest('/feed/precos-indices/v1/debentures/projecoes');
        break;

      // ========== CRI/CRA ==========
      case 'cri-cra':
        resultado = await anbimaRequest('/feed/precos-indices/v1/cri-cra/mercado-secundario', { data });
        break;

      // ========== TÍTULOS PÚBLICOS ==========
      case 'titulos-publicos':
        resultado = await anbimaRequest('/feed/precos-indices/v1/titulos-publicos/mercado-secundario-TPF', { data });
        break;

      // ========== ÍNDICES ==========
      case 'indices':
        resultado = await anbimaRequest('/feed/precos-indices/v1/indices', { data });
        break;

      case 'ima':
        resultado = await anbimaRequest('/feed/precos-indices/v1/indices/ima', { data });
        break;

      // ========== FIDC ==========
      case 'fidc':
        resultado = await anbimaRequest('/feed/precos-indices/v1/fidc/mercado-secundario', { data });
        break;

      // ========== LETRAS FINANCEIRAS ==========
      case 'letras-financeiras':
        resultado = await anbimaRequest('/feed/precos-indices/v1/lf/mercado-secundario', { data });
        break;

      // ========== FUNDOS ESTRUTURADOS ==========
      case 'fundos-estruturados':
        resultado = await anbimaRequest('/feed/fundos/v1/fundos-estruturados', { page, size });
        break;

      case 'fundos-etf':
        resultado = await anbimaRequest('/feed/fundos/v1/fundos-etf', { page, size });
        break;

      // ========== INSTITUIÇÕES ==========
      case 'instituicoes':
        resultado = await anbimaRequest('/feed/fundos/v1/fundos-instituicao', { page, size });
        break;

      default:
        return NextResponse.json({ 
          error: 'Tipo inválido',
          tipos_disponiveis: [
            'fundos', 'fundo-detalhe', 'fundo-historico',
            'debentures', 'debentures-curvas', 'projecoes',
            'cri-cra', 'titulos-publicos',
            'indices', 'ima', 'fidc', 'letras-financeiras',
            'fundos-estruturados', 'fundos-etf', 'instituicoes'
          ]
        }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      tipo,
      data: resultado,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro na API ANBIMA:', error);
    return NextResponse.json({
      success: false,
      error: error.message,
      tipo
    }, { status: 500 });
  }
}
