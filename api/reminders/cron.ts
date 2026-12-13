export async function GET(request: Request): Promise<Response> {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization');

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    return Response.json(
      { ok: false, error: 'POSTGRES_URL or DATABASE_URL is not configured.' },
      { status: 503 },
    );
  }

  // Dynamic import keeps frontend Vite builds lightweight when pg is installed on Vercel
  const pgModuleName = 'pg';
  const { Pool } = (await import(/* @vite-ignore */ pgModuleName)) as {
    Pool: new (config: { connectionString: string; ssl?: { rejectUnauthorized: boolean } }) => {
      query: (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
      end: () => Promise<void>;
    };
  };

  const pool = new Pool({
    connectionString,
    ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false },
  });

  try {
    const todayIso = new Date().toISOString().slice(0, 10);
    const dueResult = await pool.query(
      `SELECT i.id, i.owner_id, i.invoice_number, i.due_date, i.total_amount,
              c.id AS client_id, c.name AS client_name, c.email AS client_email
       FROM invoices i
       JOIN clients c ON c.id = i.client_id
       WHERE i.status IN ('sent', 'overdue')
         AND i.due_date <= ($1::date + INTERVAL '3 days')
         AND (i.last_reminded_at IS NULL OR i.last_reminded_at::date < $1::date)`,
      [todayIso],
    );

    let dispatched = 0;
    for (const row of dueResult.rows) {
      const logId = `rem_cron_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const ruleType = String(row.due_date) < todayIso ? 'overdue_7' : 'upcoming';
      const subject = `Payment reminder: Invoice ${row.invoice_number}`;
      const preview = `Automated reminder for invoice ${row.invoice_number} due on ${row.due_date}.`;

      await pool.query(
        `INSERT INTO reminder_logs
          (id, owner_id, invoice_id, client_id, rule_type, channel, recipient_email, subject, message_preview, status)
         VALUES ($1, $2, $3, $4, $5, 'email', $6, $7, $8, 'sent')`,
        [logId, row.owner_id, row.id, row.client_id, ruleType, row.client_email, subject, preview],
      );

      await pool.query(
        `UPDATE invoices
         SET reminder_count = reminder_count + 1,
             last_reminded_at = NOW(),
             status = CASE WHEN due_date < $1::date THEN 'overdue' ELSE status END,
             updated_at = NOW()
         WHERE id = $2`,
        [todayIso, row.id],
      );
      dispatched += 1;
    }

    return Response.json({ ok: true, checkedDate: todayIso, dispatched });
  } catch (error) {
    console.error('Automated reminder cron error:', error);
    return Response.json({ ok: false, error: 'Failed to process reminder sweep' }, { status: 500 });
  } finally {
    await pool.end();
  }
}
