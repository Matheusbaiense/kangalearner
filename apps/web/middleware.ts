/** Next.js só carrega `middleware.ts` ao lado de `app/`. A lógica vive em `src/middleware.ts` (INFRA-5). */
export { middleware } from "./src/middleware";

// O Next lê `config` por análise estática: re-exportado de outro arquivo, o matcher é ignorado.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|assets|icons/|data/|images/|brand/|monitoring|api/webhook|api/webhooks).*)"
  ]
};
