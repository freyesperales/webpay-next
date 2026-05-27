import { pagar } from "./actions";

export default function CheckoutPage() {
  return (
    <main style={{ maxWidth: 480, margin: "60px auto", fontFamily: "system-ui" }}>
      <h1>Checkout demo</h1>
      <p>Monto en CLP (sin decimales). Usa cualquier valor &gt; 0.</p>
      <form action={pagar} style={{ display: "grid", gap: 12 }}>
        <label>
          Monto (CLP)
          <input
            name="amount"
            type="number"
            defaultValue={19990}
            min={1}
            required
            style={{ display: "block", width: "100%", padding: 8, marginTop: 4 }}
          />
        </label>
        <button
          type="submit"
          style={{
            padding: "12px 16px",
            background: "#1F6BA0",
            color: "white",
            border: 0,
            borderRadius: 6,
            cursor: "pointer",
          }}
        >
          Pagar con Webpay
        </button>
      </form>
    </main>
  );
}
