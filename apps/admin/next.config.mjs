import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  // HSTS : sans effet en HTTP clair, et protège dès la première visite HTTPS ensuite.
  ...(process.env.NODE_ENV === 'production' ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
];

const nextConfig = {
  // Image conteneur : sortie autonome (serveur minimal) ; la racine du monorepo sert au traçage des dépendances.
  ...(process.env.NEXT_OUTPUT === 'standalone' ? { output: 'standalone', outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)) } : {}),
  // Le design system est publié en TypeScript/CSS source : Next le compile avec l'application.
  transpilePackages: ['@covoiturage/design-system'],
  reactStrictMode: true,
  poweredByHeader: false,
  // Le lint est exécuté séparément (script `lint`, CI) avec la configuration du projet.
  eslint: { ignoreDuringBuilds: true },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
