export async function GET(): Promise<Response> {
  const postgresConfigured = Boolean(process.env.POSTGRES_URL || process.env.DATABASE_URL);
  return Response.json({
    ok: true,
    service: 'freelancerhub',
    postgresConfigured,
    timestamp: new Date().toISOString(),
  });
}
