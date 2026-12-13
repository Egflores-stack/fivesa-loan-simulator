import { canAuthorizeLoans } from '../auth.js';
import { query } from '../db.js';

const formatCurrency = (amount, currency = 'NIO', locale = 'es-NI') =>
  new Intl.NumberFormat(locale || 'es-NI', {
    style: 'currency',
    currency: currency || 'NIO',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));

const normalizeStatus = (value) => String(value || '').trim().toUpperCase();

export const getDashboardStats = async (req, res) => {
  try {
    const empresaId = req.empresaId;
    const onlyOwnLoans = !canAuthorizeLoans(req.userRole);

    const filterParams = [empresaId];
    const ownerFilter = onlyOwnLoans ? ` AND c.asesor_id = $${filterParams.push(req.userId)}` : '';
    const baseWhere = `c.empresa_id = $1${ownerFilter}`;

    const [companyResult, totalsResult, monthlyResult, recentResult] = await Promise.all([
      query(
        `SELECT moneda_codigo, moneda_locale FROM pa.empresas WHERE id = $1 LIMIT 1`,
        [empresaId],
      ),
      query(
        `SELECT
           COUNT(DISTINCT CASE WHEN UPPER(TRIM(c.estado)) IN ('APROBADO', 'COMPLETADO') THEN c.cliente_id END)::int AS total_clients,
           COUNT(*)::int AS total_loans,
           COUNT(*) FILTER (WHERE UPPER(TRIM(c.estado)) = 'PENDIENTE')::int AS pending_loans,
           COUNT(*) FILTER (WHERE UPPER(TRIM(c.estado)) IN ('APROBADO', 'COMPLETADO'))::int AS approved_loans,
           COALESCE(SUM(CASE WHEN UPPER(TRIM(c.estado)) IN ('APROBADO', 'COMPLETADO') THEN c.monto_solicitado ELSE 0 END), 0) AS total_approved_amount
         FROM op.creditos c
         WHERE ${baseWhere}`,
        filterParams,
      ),
      query(
        `SELECT
           TO_CHAR(DATE_TRUNC('month', c.fecha_solicitud), 'Mon') AS month,
           COUNT(*) FILTER (WHERE UPPER(TRIM(c.estado)) IN ('APROBADO', 'COMPLETADO'))::int AS aprobados,
           COUNT(*) FILTER (WHERE UPPER(TRIM(c.estado)) = 'RECHAZADO')::int AS rechazados,
           COUNT(*) FILTER (WHERE UPPER(TRIM(c.estado)) = 'PENDIENTE')::int AS pendientes
         FROM op.creditos c
         WHERE ${baseWhere}
           AND c.fecha_solicitud >= NOW() - INTERVAL '6 months'
         GROUP BY DATE_TRUNC('month', c.fecha_solicitud)
         ORDER BY DATE_TRUNC('month', c.fecha_solicitud)`,
        filterParams,
      ),
      query(
        `SELECT c.id,
                c.monto_solicitado,
                c.plazo_meses,
                c.fecha_solicitud,
                c.estado,
                TRIM(CONCAT(cl.nombres, ' ', CASE WHEN cl.apellidos = '.' THEN '' ELSE cl.apellidos END)) AS cliente
         FROM op.creditos c
         JOIN cl.clientes cl ON cl.id = c.cliente_id
         WHERE ${baseWhere}
         ORDER BY c.fecha_solicitud DESC
         LIMIT 8`,
        filterParams,
      ),
    ]);

    const company = companyResult.rows[0] || {};
    const currencyCode = company.moneda_codigo || 'NIO';
    const currencyLocale = company.moneda_locale || 'es-NI';

    const totals = totalsResult.rows[0] || {};
    const totalLoans = Number(totals.total_loans || 0);
    const approvedLoans = Number(totals.approved_loans || 0);
    const approvalRate = totalLoans > 0 ? Math.round((approvedLoans / totalLoans) * 100) : 0;

    res.json({
      currency: { code: currencyCode, locale: currencyLocale },
      statsCards: [
        { title: 'Total Solicitudes', value: String(totalLoans), icon: 'FileText' },
        { title: 'Clientes Activos', value: String(totals.total_clients || 0), icon: 'Users' },
        {
          title: 'Monto Aprobado',
          value: formatCurrency(totals.total_approved_amount, currencyCode, currencyLocale),
          icon: 'DollarSign',
        },
        { title: 'Tasa de Aprobacion', value: `${approvalRate}%`, icon: 'TrendingUp' },
      ],
      loanRequestsData: monthlyResult.rows.map((row) => ({
        month: row.month,
        aprobados: Number(row.aprobados),
        rechazados: Number(row.rechazados),
        pendientes: Number(row.pendientes),
      })),
      recentRequests: recentResult.rows.map((row) => ({
        id: row.id,
        cliente: row.cliente,
        monto: Number(row.monto_solicitado || 0),
        plazo: `${Number(row.plazo_meses || 0)} meses`,
        fecha: new Date(row.fecha_solicitud).toISOString().split('T')[0],
        estado: normalizeStatus(row.estado),
      })),
    });
  } catch (error) {
    console.error('Error obteniendo dashboard stats:', error);
    res.status(500).json({
      message: 'Error obteniendo estadisticas del dashboard',
    });
  }
};
