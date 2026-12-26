export function GET() {
  // Liveness only: this endpoint does not test the database or collector.
  return Response.json({ status: "ok", component: "hkc-web", database: "not-configured", collector: "not-monitored" }, {
    headers: { "Cache-Control": "no-store" }
  });
}
