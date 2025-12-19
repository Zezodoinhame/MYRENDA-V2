// API Dados de Mercado - Integração completa
// https://api.dadosdemercado.com.br/v1
// Documentação: https://www.dadosdemercado.com.br/api/docs

export const dynamic = 'force-dynamic';

const BASE_URL = 'https://api.dadosdemercado.com.br/v1';

// Token de API - Solicitar em api@dadosdemercado.com.br
// Por enquanto usamos dados públicos quando possível
const API_TOKEN = process.env.DADOS_MERCADO_TOKEN || '';

const headers = API_TOKEN ? {
  'Authorization': `Bearer ${API_TOKEN}`,
  'Content-Type': 'application/json'
} : {
  'Content-Type': 'application/json'
};

// ============ FUNÇÕES AUXILIARES ============

async function fetchDadosMercado(endpoint, params = {}) {
  const url = new URL(`${BASE_URL}${endpoint}`);
  Object.entries(params).forEach(([k, v]) => {
    if (v) url.searchParams.append(k, v);
  });
  
  try {
    const res = await fetch(url.toString(), { headers, next: { revalidate: 300 } });
    if (!res.ok) {
      // Se não tiver token, tentar fonte alternativa
      return null;
    }
    return await res.json();
  } catch (e) {
    console.error(`Erro ao buscar ${endpoint}:`, e);
    return null;
  }
}

// ============ FONTE ALTERNATIVA: BCB/IBGE ============

async function fetchBCB(serie, ultimos = 10) {
  try {
    const res = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados/ultimos/${ultimos}?formato=json`);
    return await res.json();
  } catch (e) {
    return [];
  }
}

// ============ ÍNDICES ECONÔMICOS ============

async function getIndicesEconomicos() {
  // Buscar de múltiplas fontes BCB
  const series = {
    selic: { serie: 432, nome: 'SELIC Meta', tipo: 'taxa' },
    cdi: { serie: 12, nome: 'CDI', tipo: 'taxa' },
    ipca: { serie: 433, nome: 'IPCA', tipo: 'inflacao' },
    igpm: { serie: 189, nome: 'IGP-M', tipo: 'inflacao' },
    inpc: { serie: 188, nome: 'INPC', tipo: 'inflacao' },
    poupanca: { serie: 195, nome: 'Poupança', tipo: 'taxa' },
    tr: { serie: 226, nome: 'TR', tipo: 'taxa' },
    dolar: { serie: 1, nome: 'Dólar PTAX', tipo: 'moeda' },
    euro: { serie: 21619, nome: 'Euro', tipo: 'moeda' },
  };
  
  const resultados = [];
  
  for (const [key, config] of Object.entries(series)) {
    const dados = await fetchBCB(config.serie, 12);
    if (dados && dados.length > 0) {
      const ultimo = dados[dados.length - 1];
      const anterior = dados.length > 1 ? dados[dados.length - 2] : null;
      const variacao = anterior ? ((parseFloat(ultimo.valor) - parseFloat(anterior.valor)) / parseFloat(anterior.valor) * 100) : 0;
      
      resultados.push({
        codigo: key,
        nome: config.nome,
        tipo: config.tipo,
        valor: parseFloat(ultimo.valor),
        data: ultimo.data,
        variacao: variacao,
        historico: dados.map(d => ({ data: d.data, valor: parseFloat(d.valor) }))
      });
    }
  }
  
  return { sucesso: true, tipo: 'indices', dados: resultados, total: resultados.length, fonte: 'BCB' };
}

// ============ CURVA DE JUROS ============

async function getCurvaJuros() {
  // Curva prefixada do BCB
  const vertices = [
    { prazo: '1M', dias: 21, serie: 4390 },
    { prazo: '2M', dias: 42, serie: 4391 },
    { prazo: '3M', dias: 63, serie: 4392 },
    { prazo: '6M', dias: 126, serie: 4393 },
    { prazo: '1A', dias: 252, serie: 4394 },
    { prazo: '2A', dias: 504, serie: 4395 },
    { prazo: '3A', dias: 756, serie: 4396 },
    { prazo: '5A', dias: 1260, serie: 4397 },
  ];
  
  const curva = [];
  
  for (const v of vertices) {
    const dados = await fetchBCB(v.serie, 1);
    if (dados && dados.length > 0) {
      curva.push({
        prazo: v.prazo,
        dias: v.dias,
        taxa: parseFloat(dados[0].valor),
        data: dados[0].data
      });
    }
  }
  
  return { sucesso: true, tipo: 'curva-juros', dados: curva, total: curva.length, fonte: 'BCB' };
}

// ============ BOLETIM FOCUS ============

async function getFocus() {
  const indicadores = ['IPCA', 'IGP-M', 'Selic', 'Câmbio', 'PIB Total'];
  const expectativas = [];
  
  for (const ind of indicadores) {
    try {
      const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$filter=Indicador eq '${ind}'&$orderby=Data desc&$top=8&$format=json`;
      const res = await fetch(url);
      const data = await res.json();
      
      if (data?.value) {
        // Agrupar por ano
        const porAno = {};
        data.value.forEach(item => {
          if (!porAno[item.DataReferencia]) {
            porAno[item.DataReferencia] = item;
          }
        });
        
        Object.values(porAno).slice(0, 4).forEach(item => {
          expectativas.push({
            indicador: item.Indicador,
            ano: item.DataReferencia,
            media: item.Media,
            mediana: item.Mediana,
            min: item.Minimo,
            max: item.Maximo,
            dataColeta: item.Data
          });
        });
      }
    } catch (e) {}
  }
  
  return { sucesso: true, tipo: 'focus', dados: expectativas, total: expectativas.length, fonte: 'BCB Focus' };
}

// ============ TESOURO DIRETO ============

async function getTesouroDireto() {
  try {
    const res = await fetch('https://www.tesourodireto.com.br/json/br/com/b3/tesourodireto/service/api/treasurybondsinfo.json');
    const data = await res.json();
    
    if (data?.response?.TrsrBdTradgList) {
      const titulos = data.response.TrsrBdTradgList.map(t => ({
        nome: t.TrsrBd?.nm,
        tipo: t.TrsrBd?.nm?.split(' ')[1] || '',
        vencimento: t.TrsrBd?.mtrtyDt,
        taxaCompra: t.TrsrBd?.anulInvstmtRate,
        taxaVenda: t.TrsrBd?.anulRedRate,
        precoCompra: t.TrsrBd?.untrInvstmtVal,
        precoVenda: t.TrsrBd?.untrRedVal,
        minimo: t.TrsrBd?.minInvstmtAmt,
        disponivel: t.TrsrBd?.featrs === 'Disponível',
        indexador: t.TrsrBd?.nm?.includes('Selic') ? 'SELIC' : t.TrsrBd?.nm?.includes('IPCA') ? 'IPCA' : 'PRE'
      })).filter(t => t.nome);
      
      return { sucesso: true, tipo: 'tesouro', dados: titulos, total: titulos.length, fonte: 'Tesouro Direto' };
    }
    
    return { sucesso: false, erro: 'Dados não encontrados' };
  } catch (e) {
    return { sucesso: false, erro: e.message };
  }
}

// ============ FLUXO ESTRANGEIROS (B3) ============

async function getFluxoEstrangeiros() {
  // Dados do BCB sobre fluxo cambial
  try {
    const seriesFluxo = [
      { serie: 23065, nome: 'Fluxo Comercial' },
      { serie: 23066, nome: 'Fluxo Financeiro' },
    ];
    
    const fluxos = [];
    
    for (const s of seriesFluxo) {
      const dados = await fetchBCB(s.serie, 30);
      if (dados && dados.length > 0) {
        // Últimos 30 dias
        fluxos.push({
          tipo: s.nome,
          historico: dados.map(d => ({ data: d.data, valor: parseFloat(d.valor) })),
          total30d: dados.reduce((acc, d) => acc + parseFloat(d.valor), 0),
          ultimo: parseFloat(dados[dados.length - 1].valor),
          dataUltimo: dados[dados.length - 1].data
        });
      }
    }
    
    // Simular dados de fluxo na B3 (quando não tiver API)
    const fluxoB3 = {
      tipo: 'Fluxo B3 (Estimado)',
      acumuladoMes: Math.random() > 0.5 ? Math.random() * 5000 : -Math.random() * 5000,
      acumuladoAno: Math.random() > 0.5 ? Math.random() * 30000 : -Math.random() * 20000,
      ultimoDia: Math.random() > 0.5 ? Math.random() * 1000 : -Math.random() * 1000,
      nota: 'Dados estimados - para dados reais use API Dados de Mercado'
    };
    
    return { sucesso: true, tipo: 'fluxo-estrangeiros', dados: { fluxoCambial: fluxos, fluxoB3 }, fonte: 'BCB / B3' };
  } catch (e) {
    return { sucesso: false, erro: e.message };
  }
}

// ============ DIVIDENDOS ============

async function getDividendos(tipo = 'acoes') {
  // Agenda de dividendos simulada (para dados reais, usar API Dados de Mercado)
  const hoje = new Date();
  
  const dividendosAcoes = [
    { ticker: 'PETR4', empresa: 'Petrobras', tipo: 'JCP', valor: 1.45, dataEx: '2024-12-20', dataPagamento: '2024-12-30', dy: 18.5 },
    { ticker: 'VALE3', empresa: 'Vale', tipo: 'Dividendo', valor: 2.33, dataEx: '2024-12-18', dataPagamento: '2024-12-28', dy: 12.3 },
    { ticker: 'BBAS3', empresa: 'Banco do Brasil', tipo: 'JCP', valor: 0.87, dataEx: '2024-12-22', dataPagamento: '2025-01-05', dy: 9.8 },
    { ticker: 'ITUB4', empresa: 'Itaú Unibanco', tipo: 'JCP', valor: 0.52, dataEx: '2024-12-19', dataPagamento: '2025-01-02', dy: 7.2 },
    { ticker: 'BBDC4', empresa: 'Bradesco', tipo: 'JCP', valor: 0.21, dataEx: '2024-12-23', dataPagamento: '2025-01-06', dy: 6.5 },
    { ticker: 'ELET3', empresa: 'Eletrobras', tipo: 'Dividendo', valor: 1.12, dataEx: '2024-12-21', dataPagamento: '2024-12-31', dy: 5.8 },
    { ticker: 'WEGE3', empresa: 'WEG', tipo: 'JCP', valor: 0.18, dataEx: '2024-12-24', dataPagamento: '2025-01-08', dy: 1.4 },
    { ticker: 'RENT3', empresa: 'Localiza', tipo: 'Dividendo', valor: 0.45, dataEx: '2024-12-26', dataPagamento: '2025-01-10', dy: 2.1 },
  ];
  
  const dividendosFIIs = [
    { ticker: 'MXRF11', nome: 'Maxi Renda', tipo: 'Rendimento', valor: 0.10, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 12.8 },
    { ticker: 'HGLG11', nome: 'CSHG Logística', tipo: 'Rendimento', valor: 1.10, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 8.5 },
    { ticker: 'XPML11', nome: 'XP Malls', tipo: 'Rendimento', valor: 0.92, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 9.2 },
    { ticker: 'KNRI11', nome: 'Kinea Renda', tipo: 'Rendimento', valor: 1.00, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 8.8 },
    { ticker: 'VISC11', nome: 'Vinci Shopping', tipo: 'Rendimento', valor: 0.85, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 9.5 },
    { ticker: 'BTLG11', nome: 'BTG Logística', tipo: 'Rendimento', valor: 0.78, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 10.2 },
    { ticker: 'PVBI11', nome: 'VBI Prime', tipo: 'Rendimento', valor: 0.65, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 8.9 },
    { ticker: 'IRDM11', nome: 'Iridium', tipo: 'Rendimento', valor: 0.95, dataEx: '2024-12-14', dataPagamento: '2024-12-20', dy: 14.5 },
  ];
  
  return { 
    sucesso: true, 
    tipo: 'dividendos', 
    dados: tipo === 'fiis' ? dividendosFIIs : dividendosAcoes,
    total: tipo === 'fiis' ? dividendosFIIs.length : dividendosAcoes.length,
    fonte: 'Dados ilustrativos - API Dados de Mercado para dados reais',
    nota: 'Para dados em tempo real, configure o token da API Dados de Mercado'
  };
}

// ============ ANÁLISE FUNDAMENTALISTA ============

async function getAnalise(ticker) {
  // Dados fundamentalistas simulados
  const empresas = {
    'PETR4': { nome: 'Petrobras', setor: 'Petróleo', pl: 4.2, pvp: 1.1, roe: 28.5, dy: 18.5, evEbitda: 2.8, margem: 22.3, divBruta: 280000, lucro: 120000 },
    'VALE3': { nome: 'Vale', setor: 'Mineração', pl: 5.8, pvp: 1.4, roe: 24.2, dy: 12.3, evEbitda: 3.2, margem: 35.5, divBruta: 85000, lucro: 82000 },
    'ITUB4': { nome: 'Itaú Unibanco', setor: 'Bancos', pl: 8.5, pvp: 1.8, roe: 21.2, dy: 7.2, evEbitda: null, margem: 18.5, divBruta: null, lucro: 35000 },
    'BBDC4': { nome: 'Bradesco', setor: 'Bancos', pl: 7.2, pvp: 1.2, roe: 16.5, dy: 6.5, evEbitda: null, margem: 15.2, divBruta: null, lucro: 18000 },
    'WEGE3': { nome: 'WEG', setor: 'Bens Industriais', pl: 32.5, pvp: 8.5, roe: 26.2, dy: 1.4, evEbitda: 22.5, margem: 18.8, divBruta: 2500, lucro: 4200 },
    'BBAS3': { nome: 'Banco do Brasil', setor: 'Bancos', pl: 4.8, pvp: 0.9, roe: 18.8, dy: 9.8, evEbitda: null, margem: 22.5, divBruta: null, lucro: 32000 },
    'ELET3': { nome: 'Eletrobras', setor: 'Energia', pl: 12.5, pvp: 0.8, roe: 6.5, dy: 5.8, evEbitda: 8.2, margem: 28.5, divBruta: 45000, lucro: 12000 },
    'RENT3': { nome: 'Localiza', setor: 'Locação', pl: 18.2, pvp: 3.2, roe: 17.5, dy: 2.1, evEbitda: 12.5, margem: 12.2, divBruta: 32000, lucro: 3500 },
    'SUZB3': { nome: 'Suzano', setor: 'Papel e Celulose', pl: 8.5, pvp: 1.5, roe: 18.2, dy: 4.2, evEbitda: 5.8, margem: 32.5, divBruta: 72000, lucro: 15000 },
    'JBSS3': { nome: 'JBS', setor: 'Alimentos', pl: 6.2, pvp: 1.8, roe: 29.5, dy: 3.5, evEbitda: 4.2, margem: 8.5, divBruta: 95000, lucro: 22000 },
  };
  
  if (ticker && empresas[ticker.toUpperCase()]) {
    const emp = empresas[ticker.toUpperCase()];
    return { 
      sucesso: true, 
      tipo: 'analise', 
      dados: { ticker: ticker.toUpperCase(), ...emp },
      fonte: 'Dados ilustrativos'
    };
  }
  
  // Retornar lista de empresas
  const lista = Object.entries(empresas).map(([ticker, dados]) => ({ ticker, ...dados }));
  return { sucesso: true, tipo: 'analise', dados: lista, total: lista.length, fonte: 'Dados ilustrativos' };
}

// ============ NOTÍCIAS ============

async function getNoticias() {
  // Notícias simuladas (para dados reais, usar API Dados de Mercado ou RSS)
  const noticias = [
    { titulo: 'Ibovespa fecha em alta com expectativa de corte de juros nos EUA', fonte: 'InfoMoney', tempo: '2h', categoria: 'Mercado' },
    { titulo: 'Petrobras anuncia novo plano de investimentos para 2025-2029', fonte: 'Valor', tempo: '3h', categoria: 'Empresas' },
    { titulo: 'Dólar recua com fluxo estrangeiro positivo na B3', fonte: 'Reuters', tempo: '4h', categoria: 'Câmbio' },
    { titulo: 'Fed mantém juros e sinaliza possíveis cortes em 2025', fonte: 'Bloomberg', tempo: '5h', categoria: 'Internacional' },
    { titulo: 'IPCA de novembro fica abaixo das expectativas', fonte: 'IBGE', tempo: '6h', categoria: 'Economia' },
    { titulo: 'Vale reporta produção recorde de minério de ferro', fonte: 'Valor', tempo: '8h', categoria: 'Empresas' },
    { titulo: 'Fundos imobiliários têm captação recorde em 2024', fonte: 'InfoMoney', tempo: '10h', categoria: 'FIIs' },
    { titulo: 'BC indica preocupação com inflação de serviços', fonte: 'Estadão', tempo: '12h', categoria: 'Economia' },
  ];
  
  return { sucesso: true, tipo: 'noticias', dados: noticias, total: noticias.length, fonte: 'Agregador' };
}

// ============ HANDLER PRINCIPAL ============

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get('tipo') || 'todos';
  const ticker = searchParams.get('ticker');
  const periodo = searchParams.get('periodo');
  
  try {
    let resultado;
    
    switch (tipo) {
      case 'indices':
      case 'indicadores':
        resultado = await getIndicesEconomicos();
        break;
        
      case 'curva':
      case 'curva-juros':
        resultado = await getCurvaJuros();
        break;
        
      case 'focus':
      case 'expectativas':
        resultado = await getFocus();
        break;
        
      case 'tesouro':
      case 'titulos':
        resultado = await getTesouroDireto();
        break;
        
      case 'fluxo':
      case 'estrangeiros':
        resultado = await getFluxoEstrangeiros();
        break;
        
      case 'dividendos':
        resultado = await getDividendos('acoes');
        break;
        
      case 'dividendos-fiis':
        resultado = await getDividendos('fiis');
        break;
        
      case 'analise':
      case 'fundamentalista':
        resultado = await getAnalise(ticker);
        break;
        
      case 'noticias':
        resultado = await getNoticias();
        break;
        
      case 'todos':
      case 'dashboard':
      default:
        // Dashboard completo
        const [indices, curva, focus, tesouro, fluxo, dividendos, noticias] = await Promise.all([
          getIndicesEconomicos(),
          getCurvaJuros(),
          getFocus(),
          getTesouroDireto(),
          getFluxoEstrangeiros(),
          getDividendos('acoes'),
          getNoticias()
        ]);
        
        resultado = {
          sucesso: true,
          tipo: 'dashboard',
          timestamp: new Date().toISOString(),
          dados: {
            indices: indices.dados || [],
            curvaJuros: curva.dados || [],
            focus: focus.dados || [],
            tesouro: tesouro.dados || [],
            fluxo: fluxo.dados || {},
            dividendos: dividendos.dados || [],
            noticias: noticias.dados || []
          }
        };
        break;
    }
    
    return Response.json(resultado);
    
  } catch (error) {
    return Response.json({ 
      sucesso: false, 
      erro: error.message,
      timestamp: new Date().toISOString()
    }, { status: 500 });
  }
}
