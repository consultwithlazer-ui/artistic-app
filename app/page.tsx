export default function HomePage() {
  return (
    <main style={{ padding: 40, fontFamily: "system-ui, Arial" }}>
      <h1 style={{ fontSize: 32, fontWeight: 800 }}>
        Artistic App – Clean Slate Confirmed
      </h1>

      <p style={{ marginTop: 16, fontSize: 18 }}>
        If you see this page, the app is running correctly.
      </p>

      <p style={{ marginTop: 8, color: "#555" }}>
        Timestamp: {new Date().toLocaleString()}
      </p>
    </main>
  );
}
