# webpay-next

TypeScript SDK para **Transbank Webpay Plus** con soporte de primera clase para **Next.js App Router** (Server Actions + Route Handlers).

[![npm](https://img.shields.io/npm/v/webpay-next.svg)](https://www.npmjs.com/package/webpay-next)
[![license](https://img.shields.io/npm/l/webpay-next.svg)](./LICENSE)

> Construido para Next.js 14/15/16. Funciona también en cualquier Node.js 18+ que use `fetch` global.

---

## Por qué este SDK

El SDK oficial de Transbank existe pero arrastra patrones de hace 10 años: clases estáticas mutables, sin tipos en respuestas, requiere Express, sin soporte de Server Actions. `webpay-next` está pensado para el stack moderno:

- **TypeScript estricto** — request y response 100% tipados (camelCase).
- **Sin estado global** — `new WebpayClient(...)`, reutilizable y seguro entre requests.
- **Next.js App Router built-in** — un `createWebpayHandler` y un `startPayment` resuelven el flujo completo.
- **Webpay requiere redirect por POST** y `redirect()` de Next solo hace GET — el paquete devuelve el HTML auto-submit por ti.
- **Errores tipados** — `WebpayApiError`, `WebpayValidationError`, `WebpayNetworkError`.
- **Dual ESM/CJS**, tree-shakeable, sin runtime deps.

---

## Instalación

```bash
npm install webpay-next
```

Requiere Node 18+ (para `fetch` global).

---

## Quickstart con Next.js (App Router)

### 1) Server Action que inicia el pago

```ts
// app/checkout/actions.ts
"use server";

import { startPayment } from "webpay-next/next";

export async function pagar(formData: FormData) {
  return startPayment({
    environment: process.env.NODE_ENV === "production" ? "production" : "integration",
    commerceCode: process.env.WEBPAY_COMMERCE_CODE,
    apiKey: process.env.WEBPAY_API_KEY,
    buyOrder: String(formData.get("buyOrder")),
    sessionId: String(formData.get("sessionId")),
    amount: Number(formData.get("amount")),
    returnUrl: "https://tu-sitio.cl/api/webpay/return",
  });
}
```

Llámalo desde un `<form action={pagar}>`. La respuesta es un HTML que hace auto-POST a Transbank.

### 2) Route handler para procesar el retorno

```ts
// app/api/webpay/return/route.ts
import { createWebpayHandler } from "webpay-next/next";

const handler = createWebpayHandler({
  environment: process.env.NODE_ENV === "production" ? "production" : "integration",
  commerceCode: process.env.WEBPAY_COMMERCE_CODE,
  apiKey: process.env.WEBPAY_API_KEY,
  returnUrl: "https://tu-sitio.cl/api/webpay/return",

  onSuccess: async (tx) => {
    // tx está tipado y trae buyOrder, authorizationCode, amount, status, etc.
    // Guarda la orden como pagada en tu DB, manda email, etc.
    await marcarOrdenComoPagada(tx.buyOrder, tx.authorizationCode);
    return `/checkout/gracias?orden=${tx.buyOrder}`;
  },

  onCancel: () => "/checkout/cancelado",
});

export const GET = handler;
export const POST = handler;
```

Eso es todo. El flujo completo Webpay Plus en ~25 líneas.

---

## Variables de entorno

```bash
# .env.local
WEBPAY_COMMERCE_CODE=597055555532
WEBPAY_API_KEY=579B532A7440BB0C9079DED94D31EA1615BACEB56610332264630D42D0A36B1C
```

⚠️ Los valores arriba son las **credenciales públicas de integración** de Transbank — solo funcionan contra el ambiente sandbox. Para producción, Transbank te entrega tus credenciales cuando aprueban tu comercio.

Si no pasas credenciales y `environment === "integration"`, el SDK usa las sandbox por defecto.

---

## API de bajo nivel

Si no usas Next.js, importa el cliente directo:

```ts
import { WebpayClient } from "webpay-next";

const wp = new WebpayClient({ environment: "integration" });

// 1) Crear transacción
const { token, url } = await wp.create({
  buyOrder: "ORD-001",
  sessionId: "sess-42",
  amount: 19990, // CLP
  returnUrl: "https://example.com/return",
});

// 2) Redirigir al usuario a `url` con POST de token_ws=token
//    (en Next.js usa redirectToWebpay() de webpay-next/next)

// 3) Cuando vuelve, confirmar
const tx = await wp.commit(token);
console.log(tx.status); // "AUTHORIZED" si todo OK
console.log(tx.authorizationCode);

// 4) Consultar estado
await wp.status(token);

// 5) Reembolsar (parcial o total)
await wp.refund(token, 19990);

// 6) Capturar (solo si tu comercio tiene captura diferida)
await wp.capture(token, {
  buyOrder: "ORD-001",
  authorizationCode: "123456",
  captureAmount: 19990,
});
```

---

## Tarjetas de prueba (ambiente integración)

| Tarjeta | Número | CVV | Vencimiento |
|---|---|---|---|
| **Visa (aprobada)** | 4051 8856 0044 6623 | 123 | cualquier futuro |
| **Mastercard (rechazada)** | 5186 0595 5959 0568 | 123 | cualquier futuro |
| **Redcompra (débito aprobado)** | 4051 8842 3993 7763 | — | — |

En el formulario de Transbank usa:
- RUT: `11.111.111-1`
- Clave: `123`

---

## Errores

Todos los errores extienden `WebpayError`:

```ts
import { WebpayApiError, WebpayValidationError, WebpayNetworkError } from "webpay-next";

try {
  await wp.commit(token);
} catch (e) {
  if (e instanceof WebpayApiError) {
    // e.status, e.body — Transbank devolvió un error
  } else if (e instanceof WebpayValidationError) {
    // input inválido (token vacío, monto negativo, etc.)
  } else if (e instanceof WebpayNetworkError) {
    // fetch falló (timeout, ECONNRESET, etc.)
  }
}
```

---

## FAQ

**¿Soporta Oneclick / Webpay Mall?**
Aún no. v0.1 cubre solo Webpay Plus (el flujo de compra única, que es el 90% de los casos). Oneclick está en el roadmap.

**¿Funciona en Edge runtime?**
Sí — el cliente usa solo `fetch`. El handler de Next también es Edge-compatible si tus callbacks (`onSuccess`) no usan APIs Node-only.

**¿Por qué un POST-form en vez de `redirect()`?**
Webpay exige redirect HTTP **por POST** con `token_ws` en el body. `redirect()` de Next solo emite 307/308 que son GET. El SDK te ahorra escribir el HTML auto-submit.

**¿Manejas Cart-Token de WooCommerce?**
No es necesario. Webpay es independiente del carrito; tú solo le pasas el monto final. Si usas WooCommerce headless, llama a `startPayment` después de crear la orden en WC.

---

## Roadmap

- [x] Webpay Plus (create / commit / status / refund / capture)
- [x] Next.js App Router handler + Server Action helper
- [ ] Oneclick Mall (inscripción + cobro recurrente)
- [ ] Webpay Mall (multi-comercio)
- [ ] Webhook helpers para notificación asíncrona

---

## Contribuir

PRs bienvenidos. Para correr el repo:

```bash
git clone https://github.com/freyesperales/webpay-next
cd webpay-next
npm install
npm test
npm run build
```

---

## Licencia

[MIT](./LICENSE) © Francisco Reyes
