# Ejemplo Next.js — webpay-next

Demo mínima que muestra el flujo completo de Webpay Plus en Next.js 16 App Router con Server Actions.

## Estructura

```
app/
  checkout/
    page.tsx          ← form con monto + botón "Pagar"
    actions.ts        ← Server Action que llama a startPayment
    gracias/page.tsx  ← redirect aquí después de pagar
  api/
    webpay/
      return/route.ts ← procesa el retorno de Transbank
```

## Probar contra sandbox

```bash
# Desde la raíz del repo
cd examples/next-app
npm install
npm run dev
```

Abre http://localhost:3000/checkout, pon cualquier monto y paga con:
- Tarjeta: `4051 8856 0044 6623`
- CVV: `123`, fecha futura
- RUT: `11.111.111-1`, clave: `123`

## Notas

- En este ejemplo NO seteamos `WEBPAY_COMMERCE_CODE` ni `WEBPAY_API_KEY` — el SDK cae a credenciales públicas de integración.
- El `returnUrl` debe ser absoluto. En desarrollo usamos `http://localhost:3000/api/webpay/return`; Transbank acepta URLs locales solo en ambiente integración.
