/**
 * Build a tiny self-submitting HTML form that POSTs `token_ws` to Transbank.
 *
 * Webpay Plus requires a **POST** redirect (not GET) because the token must
 * travel in the body. Next.js' `redirect()` only does 307/308 GETs, so we
 * return raw HTML from the route handler / page instead.
 */
export function buildRedirectHtml(url: string, token: string): string {
  const safeUrl = escapeHtml(url);
  const safeToken = escapeHtml(token);
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>Redirigiendo a Webpay…</title>
<meta name="robots" content="noindex">
<style>
  body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;color:#1A1D21}
  .box{text-align:center}
  .spinner{width:32px;height:32px;border:3px solid #e5e7eb;border-top-color:#1F6BA0;border-radius:50%;animation:spin 1s linear infinite;margin:0 auto 16px}
  @keyframes spin{to{transform:rotate(360deg)}}
</style>
</head>
<body>
  <div class="box">
    <div class="spinner" aria-hidden="true"></div>
    <p>Redirigiendo a Webpay…</p>
    <noscript>
      <p>Activa JavaScript o haz clic en continuar.</p>
      <button type="submit" form="wp">Continuar</button>
    </noscript>
  </div>
  <form id="wp" method="POST" action="${safeUrl}">
    <input type="hidden" name="token_ws" value="${safeToken}">
  </form>
  <script>document.getElementById('wp').submit();</script>
</body>
</html>`;
}

/**
 * Build a `Response` ready to return from a Next.js route handler or
 * Server Action. Inlines the POST form HTML and sets no-store so the
 * browser doesn't cache the redirect.
 */
export function redirectToWebpay(url: string, token: string): Response {
  return new Response(buildRedirectHtml(url, token), {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
