import { query } from '../db.js';

export const getRiskMetrics = async (req, res) => {
  try {
    const empresaId = req.empresaId;

    // 1. Portfolio Health (Estado de Cartera)
    const healthResult = await query(
      `WITH DPD_Calculation AS (
          SELECT
            c.id AS credito_id,
            c.monto_solicitado,
            COALESCE(
              MAX(
                CASE
                  WHEN UPPER(TRIM(a.estado)) = 'PENDIENTE' AND a.fecha_vencimiento < CURRENT_DATE
                  THEN CURRENT_DATE - a.fecha_vencimiento
                  ELSE 0
                END
              ),
              0
            ) AS max_dpd
          FROM op.creditos c
          LEFT JOIN op.amortizaciones a ON c.id = a.credito_id
          WHERE c.empresa_id = $1
            AND UPPER(TRIM(c.estado)) IN ('APROBADO', 'COMPLETADO')
          GROUP BY c.id, c.monto_solicitado
       )
       SELECT
          CASE
            WHEN max_dpd = 0 THEN 'Sana'
            WHEN max_dpd <= 30 THEN 'En Riesgo'
            ELSE 'Vencida'
          END AS estado,
          COUNT(*)::int AS cantidad,
          COALESCE(SUM(monto_solicitado), 0) AS monto_total
       FROM DPD_Calculation
       GROUP BY 1`,
      [empresaId],
    );

    // 2. Projected Delinquency (Mora Proyectada en proximos 30 dias)
    const projectionResult = await query(
      `SELECT
        COALESCE(SUM(a.cuota_total), 0) AS monto_proyectado_30_dias,
        COUNT(*)::int AS cuotas_proyectadas
       FROM op.amortizaciones a
       JOIN op.creditos c ON c.id = a.credito_id
       WHERE c.empresa_id = $1
         AND UPPER(TRIM(a.estado)) = 'PENDIENTE'
         AND a.fecha_vencimiento BETWEEN CURRENT_DATE AND (CURRENT_DATE + INTERVAL '30 days')`,
      [empresaId],
    );

    // 3. Top Risk Clients
    const riskyClients = await query(
      `SELECT
        cl.id,
        TRIM(CONCAT(cl.nombres, ' ', CASE WHEN cl.apellidos = '.' THEN '' ELSE cl.apellidos END)) AS full_name,
        cr.id AS loan_id,
        cr.codigo AS loan_code,
        cr.monto_solicitado,
        MAX(CURRENT_DATE - am.fecha_vencimiento) AS dpd
       FROM cl.clientes cl
       JOIN op.creditos cr ON cl.id = cr.cliente_id
       JOIN op.amortizaciones am ON cr.id = am.credito_id
       WHERE cr.empresa_id = $1
         AND UPPER(TRIM(am.estado)) = 'PENDIENTE'
         AND am.fecha_vencimiento < CURRENT_DATE
       GROUP BY cl.id, cr.id, cr.codigo
       ORDER BY dpd DESC
       LIMIT 5`,
      [empresaId],
    );

    res.json({
      success: true,
      portfolioHealth: healthResult.rows,
      projectedMora: projectionResult.rows[0] || {
        monto_proyectado_30_dias: 0,
        cuotas_proyectadas: 0,
      },
      riskyClients: riskyClients.rows,
    });
  } catch (error) {
    console.error('Error calculando metricas de riesgo:', error);
    res.status(500).json({ success: false, message: 'Error interno del servidor' });
  }
};
