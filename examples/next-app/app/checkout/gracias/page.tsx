type Props = {
  searchParams: Promise<{ orden?: string; auth?: string }>;
};

export default async function GraciasPage({ searchParams }: Props) {
  const { orden, auth } = await searchParams;
  return (
    <main style={{ maxWidth: 480, margin: "60px auto", fontFamily: "system-ui" }}>
      <h1>¡Pago aprobado!</h1>
      <p>Orden: <strong>{orden}</strong></p>
      <p>Autorización: <strong>{auth}</strong></p>
    </main>
  );
}
