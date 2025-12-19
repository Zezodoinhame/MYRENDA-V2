import './globals.css';
import Providers from './providers';

export const metadata = { 
  title: 'MyRenda - Sua Plataforma Financeira', 
  description: 'Gestão inteligente de investimentos, crédito e patrimônio',
  icons: { icon: '/favicon.ico' }
};

export default function RootLayout({ children }) { 
  return (
    <html lang="pt-BR">
      <body>
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  ); 
}
