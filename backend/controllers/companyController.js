import { pool, query } from '../db.js';
import { isSuperAdminIdentity } from '../auth.js';

export const DEFAULT_COMPANY_PARAMETERS = [
  ['SEGURO_VIDA_PCT', '0', 'NUMERO', 'Porcentaje de seguro de vida sobre saldo', 'CREDITO'],
  ['SEGURO_DANOS_PCT', '0', 'NUMERO', 'Porcentaje de seguro de danos sobre saldo', 'CREDITO'],
  ['COMISION_CREDITO_PCT', '0', 'NUMERO', 'Porcentaje de comision por desembolso', 'CREDITO'],
  ['MORA_DIAS_VENCIDO', '0', 'NUMERO', 'Dias de mora para considerar credito vencido', 'MORA'],
  ['MORA_CUOTAS_VENCIDAS', '0', 'NUMERO', 'Cantidad de cuotas vencidas para estado vencido', 'MORA'],
  ['SIMULADOR_MONTO_MIN', '5000', 'NUMERO', 'Monto minimo permitido en el simulador', 'SIMULADOR'],
  ['SIMULADOR_MONTO_MAX', '300000', 'NUMERO', 'Monto maximo permitido en el simulador', 'SIMULADOR'],
  ['SIMULADOR_MONTO_STEP', '1000', 'NUMERO', 'Incremento del deslizador de monto', 'SIMULADOR'],
  ['SIMULADOR_MONTO_DEFAULT', '50000', 'NUMERO', 'Monto inicial en el simulador', 'SIMULADOR'],
  ['SIMULADOR_PLAZO_MIN', '3', 'NUMERO', 'Plazo minimo en meses en el simulador', 'SIMULADOR'],
  ['SIMULADOR_PLAZO_MAX', '72', 'NUMERO', 'Plazo maximo en meses en el simulador', 'SIMULADOR'],
  ['SIMULADOR_PLAZO_DEFAULT', '24', 'NUMERO', 'Plazo inicial en meses en el simulador', 'SIMULADOR'],
  ['SIMULADOR_TASA_DEFAULT', '2', 'NUMERO', 'Tasa por periodo inicial en el simulador', 'SIMULADOR'],
  ['TIPO_CAMBIO_OFICIAL', '36.6243', 'NUMERO', 'Tipo de cambio oficial de referencia', 'MONEDA'],
];

export const DEFAULT_COMPANY_CATALOGS = [
  ['TIPO_CREDITO', 'PERSONAL', 'Personal', 1],
  ['TIPO_CREDITO', 'COMERCIAL', 'Comercial', 2],
  ['TIPO_CREDITO', 'HIPOTECARIO', 'Hipotecario', 3],
  ['TIPO_CREDITO', 'AUTOMOTRIZ', 'Automotriz', 4],
  ['TIPO_CREDITO', 'EDUCACION', 'Educacion', 5],
  ['FRECUENCIA_PAGO', 'SEMANAL', 'Semanal', 1],
  ['FRECUENCIA_PAGO', 'QUINCENAL', 'Quincenal', 2],
  ['FRECUENCIA_PAGO', 'MENSUAL', 'Mensual', 3],
  ['TIPO_IDENTIFICACION', 'DNI', 'Cedula / DNI', 1],
  ['TIPO_IDENTIFICACION', 'PASAPORTE', 'Pasaporte', 2],
  ['TIPO_IDENTIFICACION', 'RUC', 'RUC', 3],
  ['TIPO_ACCESO', 'Demo', 'Demo', 1],
  ['TIPO_ACCESO', 'Alquiler', 'Alquiler', 2],
  ['ROL_USUARIO', 'Administrador', 'Administrador', 1],
  ['ROL_USUARIO', 'Supervisor', 'Supervisor', 2],
  ['ROL_USUARIO', 'Asesor', 'Asesor', 3],
];

const ensureSuperAdmin = (req, res) => {
  if (!isSuperAdminIdentity(req.userUsername, req.userEmail)) {
    res.status(403).json({ message: 'Solo el super admin puede gestionar empresas y catalogos' });
    return false;
  }
  return true;
};

export const seedCompanyDefaults = async (dbClient, empresaId, tipoCambio = 36.6243) => {
  for (const [codigo, valor, tipo, descripcion, categoria] of DEFAULT_COMPANY_PARAMETERS) {
    const finalValor = codigo === 'TIPO_CAMBIO_OFICIAL' ? String(tipoCambio) : valor;
    await dbClient.query(
      `INSERT INTO pa.parametros (empresa_id, codigo, valor, tipo, descripcion, categoria, activo)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       ON CONFLICT (empresa_id, codigo) DO NOTHING`,
      [empresaId, codigo, finalValor, tipo, descripcion, categoria],
    );
  }

  for (const [grupo, codigo, nombre, orden] of DEFAULT_COMPANY_CATALOGS) {
    await dbClient.query(
      `INSERT INTO pa.catalogos (empresa_id, grupo, codigo, nombre, orden, activo)
       VALUES ($1, $2, $3, $4, $5, true)
       ON CONFLICT (empresa_id, grupo, codigo) DO NOTHING`,
      [empresaId, grupo, codigo, nombre, orden],
    );
  }
};

export const parseParametersRows = (rows = [], company = null) => {
  const map = new Map(rows.map((row) => [row.codigo, Number(String(row.valor ?? '0').replace(',', '.')) || 0]));
  return {
    seguroVidaPct: map.get('SEGURO_VIDA_PCT') ?? 0,
    seguroDanosPct: map.get('SEGURO_DANOS_PCT') ?? 0,
    comisionPct: map.get('COMISION_CREDITO_PCT') ?? 0,
    diasMoraVencido: map.get('MORA_DIAS_VENCIDO') ?? 0,
    cuotasVencido: map.get('MORA_CUOTAS_VENCIDAS') ?? 0,
    montoMin: map.get('SIMULADOR_MONTO_MIN') || 5000,
    montoMax: map.get('SIMULADOR_MONTO_MAX') || 300000,
    montoStep: map.get('SIMULADOR_MONTO_STEP') || 1000,
    montoDefault: map.get('SIMULADOR_MONTO_DEFAULT') || 50000,
    plazoMin: map.get('SIMULADOR_PLAZO_MIN') || 3,
    plazoMax: map.get('SIMULADOR_PLAZO_MAX') || 72,
    plazoDefault: map.get('SIMULADOR_PLAZO_DEFAULT') || 24,
    tasaDefault: map.has('SIMULADOR_TASA_DEFAULT') ? map.get('SIMULADOR_TASA_DEFAULT') : 2,
    tipoCambioOficial:
      map.get('TIPO_CAMBIO_OFICIAL') || Number(company?.tipo_cambio || 36.6243),
  };
};

export const groupCatalogRows = (rows = []) => {
  const grouped = {};
  for (const row of rows) {
    if (!grouped[row.grupo]) {
      grouped[row.grupo] = [];
    }
    grouped[row.grupo].push({
      id: row.id,
      grupo: row.grupo,
      codigo: row.codigo,
      nombre: row.nombre,
      valor_extra: row.valor_extra || {},
      orden: row.orden,
      activo: row.activo,
    });
  }
  return grouped;
};

export const getPublicBranding = async (req, res) => {
  try {
    const companyCode = String(req.query.codigo || '').trim().toUpperCase();
    const result = companyCode
      ? await query(
          `SELECT id, codigo, nombre, razon_social, moneda_codigo, moneda_locale, tipo_cambio,
                  telefono, email, soporte_email, soporte_telefono
           FROM pa.empresas
           WHERE activo = true AND UPPER(codigo) = $1
           LIMIT 1`,
          [companyCode],
        )
      : await query(
          `SELECT id, codigo, nombre, razon_social, moneda_codigo, moneda_locale, tipo_cambio,
                  telefono, email, soporte_email, soporte_telefono
           FROM pa.empresas
           WHERE activo = true
           ORDER BY CASE WHEN UPPER(codigo) = 'CREDIA' THEN 0 ELSE 1 END, id ASC
           LIMIT 1`,
        );

    const company = result.rows[0] || {
      codigo: 'CREDIA',
      nombre: 'Credia',
      razon_social: 'Sistema de Simulacion Crediticia',
      moneda_codigo: 'NIO',
      moneda_locale: 'es-NI',
      tipo_cambio: 36.6243,
      soporte_email: 'soporte@cloudix.tech',
      soporte_telefono: '(505) 5734-6264',
    };

    res.json({ company });
  } catch (error) {
    console.error('Error obteniendo branding publico:', error);
    res.json({
      company: {
        codigo: 'CREDIA',
        nombre: 'Credia',
        razon_social: 'Sistema de Simulacion Crediticia',
        moneda_codigo: 'NIO',
        moneda_locale: 'es-NI',
        tipo_cambio: 36.6243,
        soporte_email: '',
        soporte_telefono: '',
      },
    });
  }
};

export const listCompanies = async (req, res) => {
  try {
    const isSuper = isSuperAdminIdentity(req.userUsername, req.userEmail);
    const includeInactive = isSuper && String(req.query.includeInactive || '') === 'true';

    const result = isSuper
      ? await query(
          `SELECT id, codigo, nombre, razon_social, ruc, moneda_codigo, moneda_locale, tipo_cambio,
                  telefono, email, direccion, soporte_email, soporte_telefono, activo, creado_en, actualizado_en
           FROM pa.empresas
           ${includeInactive ? '' : 'WHERE activo = true'}
           ORDER BY id ASC`,
        )
      : await query(
          `SELECT id, codigo, nombre, razon_social, ruc, moneda_codigo, moneda_locale, tipo_cambio,
                  telefono, email, direccion, soporte_email, soporte_telefono, activo, creado_en, actualizado_en
           FROM pa.empresas
           WHERE id = $1 AND activo = true
           LIMIT 1`,
          [req.empresaId],
        );

    res.json({ companies: result.rows });
  } catch (error) {
    console.error('Error listando empresas:', error);
    res.status(500).json({ message: 'No se pudieron cargar las empresas' });
  }
};

export const getCurrentCompany = async (req, res) => {
  try {
    const empresaId = req.empresaId;
    const [companyResult, paramsResult, catalogsResult] = await Promise.all([
      query(
        `SELECT id, codigo, nombre, razon_social, ruc, moneda_codigo, moneda_locale, tipo_cambio,
                telefono, email, direccion, soporte_email, soporte_telefono, activo
         FROM pa.empresas
         WHERE id = $1
         LIMIT 1`,
        [empresaId],
      ),
      query(
        `SELECT codigo, valor, tipo, descripcion, categoria
         FROM pa.parametros
         WHERE empresa_id = $1 AND activo = true`,
        [empresaId],
      ),
      query(
        `SELECT id, grupo, codigo, nombre, valor_extra, orden, activo
         FROM pa.catalogos
         WHERE empresa_id = $1 AND activo = true
         ORDER BY grupo ASC, orden ASC, id ASC`,
        [empresaId],
      ),
    ]);

    const company = companyResult.rows[0] || null;
    if (!company) {
      return res.status(404).json({ message: 'Empresa activa no encontrada' });
    }

    res.json({
      company,
      parameters: parseParametersRows(paramsResult.rows, company),
      catalogs: groupCatalogRows(catalogsResult.rows),
    });
  } catch (error) {
    console.error('Error obteniendo contexto de empresa:', error);
    res.status(500).json({ message: 'No se pudo cargar la configuracion de la empresa' });
  }
};

export const getActiveParameters = async (req, res) => {
  try {
    const empresaId = req.empresaId;
    const [companyResult, paramsResult] = await Promise.all([
      query(`SELECT tipo_cambio, moneda_codigo, moneda_locale FROM pa.empresas WHERE id = $1 LIMIT 1`, [empresaId]),
      query(
        `SELECT codigo, valor
         FROM pa.parametros
         WHERE empresa_id = $1 AND activo = true`,
        [empresaId],
      ),
    ]);

    const company = companyResult.rows[0] || null;
    res.json({
      parameters: parseParametersRows(paramsResult.rows, company),
      currency: {
        code: company?.moneda_codigo || 'NIO',
        locale: company?.moneda_locale || 'es-NI',
      },
    });
  } catch (error) {
    console.error('Error consultando parametros activos:', error);
    res.status(500).json({ message: 'No se pudieron cargar los parametros activos' });
  }
};

export const getCatalogs = async (req, res) => {
  try {
    const empresaId = req.empresaId;
    const grupo = String(req.query.grupo || '').trim().toUpperCase();
    const params = [empresaId];
    let groupFilter = '';
    if (grupo) {
      params.push(grupo);
      groupFilter = ` AND UPPER(grupo) = $2`;
    }

    const result = await query(
      `SELECT id, grupo, codigo, nombre, valor_extra, orden, activo
       FROM pa.catalogos
       WHERE empresa_id = $1 AND activo = true${groupFilter}
       ORDER BY grupo ASC, orden ASC, id ASC`,
      params,
    );

    res.json({
      items: result.rows,
      catalogs: groupCatalogRows(result.rows),
    });
  } catch (error) {
    console.error('Error consultando catalogos:', error);
    res.status(500).json({ message: 'No se pudieron cargar los catalogos' });
  }
};

export const upsertCatalogItem = async (req, res) => {
  try {
    if (!ensureSuperAdmin(req, res)) return;

    const empresaId = req.empresaId;
    const grupo = String(req.body.grupo || '').trim().toUpperCase();
    const codigo = String(req.body.codigo || '').trim();
    const nombre = String(req.body.nombre || '').trim();
    const orden = Number(req.body.orden ?? 0) || 0;

    if (!grupo || !codigo || !nombre) {
      return res.status(400).json({ message: 'Grupo, codigo y nombre son obligatorios' });
    }

    const result = await query(
      `INSERT INTO pa.catalogos (empresa_id, grupo, codigo, nombre, orden, activo)
       VALUES ($1, $2, $3, $4, $5, true)
       ON CONFLICT (empresa_id, grupo, codigo)
       DO UPDATE SET nombre = EXCLUDED.nombre, orden = EXCLUDED.orden, activo = true, actualizado_en = NOW()
       RETURNING id, grupo, codigo, nombre, valor_extra, orden, activo`,
      [empresaId, grupo, codigo, nombre, orden],
    );

    res.status(201).json({
      message: 'Catalogo guardado correctamente',
      item: result.rows[0],
    });
  } catch (error) {
    console.error('Error guardando item de catalogo:', error);
    res.status(500).json({ message: 'No se pudo guardar el elemento del catalogo' });
  }
};

export const deleteCatalogItem = async (req, res) => {
  try {
    if (!ensureSuperAdmin(req, res)) return;

    const itemId = parseInt(req.params.id, 10);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return res.status(400).json({ message: 'ID de catalogo invalido' });
    }

    const result = await query(
      `UPDATE pa.catalogos
       SET activo = false, actualizado_en = NOW()
       WHERE id = $1 AND empresa_id = $2
       RETURNING id`,
      [itemId, req.empresaId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Elemento de catalogo no encontrado' });
    }

    res.json({ message: 'Elemento de catalogo desactivado correctamente' });
  } catch (error) {
    console.error('Error desactivando item de catalogo:', error);
    res.status(500).json({ message: 'No se pudo desactivar el elemento del catalogo' });
  }
};

export const createCompany = async (req, res) => {
  const dbClient = await pool.connect();
  try {
    if (!ensureSuperAdmin(req, res)) return;

    const codigo = String(req.body.codigo || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const nombre = String(req.body.nombre || '').trim();
    const razonSocial = String(req.body.razon_social || nombre).trim();
    const ruc = req.body.ruc ? String(req.body.ruc).trim() : null;
    const monedaCodigo = String(req.body.moneda_codigo || 'NIO').trim().toUpperCase();
    const monedaLocale = String(req.body.moneda_locale || (monedaCodigo === 'USD' ? 'en-US' : 'es-NI')).trim();
    const tipoCambio = Number(req.body.tipo_cambio ?? 36.6243);
    const telefono = req.body.telefono ? String(req.body.telefono).trim() : null;
    const email = req.body.email ? String(req.body.email).trim() : null;
    const direccion = req.body.direccion ? String(req.body.direccion).trim() : null;
    const soporteEmail = req.body.soporte_email ? String(req.body.soporte_email).trim() : email;
    const soporteTelefono = req.body.soporte_telefono ? String(req.body.soporte_telefono).trim() : telefono;

    if (!codigo || !nombre) {
      return res.status(400).json({ message: 'Codigo y nombre de la empresa son obligatorios' });
    }

    if (!Number.isFinite(tipoCambio) || tipoCambio <= 0) {
      return res.status(400).json({ message: 'El tipo de cambio debe ser mayor que cero' });
    }

    await dbClient.query('BEGIN');

    const existing = await dbClient.query(
      `SELECT id FROM pa.empresas WHERE UPPER(codigo) = $1 LIMIT 1`,
      [codigo],
    );
    if (existing.rowCount > 0) {
      await dbClient.query('ROLLBACK');
      return res.status(400).json({ message: 'Ya existe una empresa con ese codigo' });
    }

    const insertResult = await dbClient.query(
      `INSERT INTO pa.empresas
       (codigo, nombre, razon_social, ruc, moneda_codigo, moneda_locale, tipo_cambio,
        telefono, email, direccion, soporte_email, soporte_telefono, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true)
       RETURNING id, codigo, nombre, razon_social, ruc, moneda_codigo, moneda_locale, tipo_cambio,
                 telefono, email, direccion, soporte_email, soporte_telefono, activo, creado_en, actualizado_en`,
      [
        codigo,
        nombre,
        razonSocial,
        ruc,
        monedaCodigo,
        monedaLocale,
        tipoCambio,
        telefono,
        email,
        direccion,
        soporteEmail,
        soporteTelefono,
      ],
    );

    const createdCompany = insertResult.rows[0];
    await seedCompanyDefaults(dbClient, createdCompany.id, tipoCambio);

    await dbClient.query('COMMIT');

    res.status(201).json({
      message: 'Empresa creada correctamente',
      company: createdCompany,
    });
  } catch (error) {
    try {
      await dbClient.query('ROLLBACK');
    } catch {}
    console.error('Error creando empresa:', error);
    res.status(500).json({ message: 'No se pudo crear la empresa' });
  } finally {
    dbClient.release();
  }
};

export const updateCompany = async (req, res) => {
  const dbClient = await pool.connect();
  try {
    if (!ensureSuperAdmin(req, res)) return;

    const companyId = parseInt(req.params.id, 10);
    if (!Number.isInteger(companyId) || companyId <= 0) {
      return res.status(400).json({ message: 'ID de empresa invalido' });
    }

    const allowedFields = [
      'nombre',
      'razon_social',
      'ruc',
      'moneda_codigo',
      'moneda_locale',
      'tipo_cambio',
      'telefono',
      'email',
      'direccion',
      'soporte_email',
      'soporte_telefono',
      'activo',
    ];

    const updates = [];
    const values = [];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        let value = req.body[field];
        if (field === 'moneda_codigo') value = String(value || 'NIO').trim().toUpperCase();
        if (field === 'tipo_cambio') {
          const parsed = Number(value);
          if (!Number.isFinite(parsed) || parsed <= 0) {
            return res.status(400).json({ message: 'El tipo de cambio debe ser mayor que cero' });
          }
          value = parsed;
        }
        values.push(value);
        updates.push(`${field} = $${values.length}`);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ message: 'No hay datos validos para actualizar' });
    }

    await dbClient.query('BEGIN');

    values.push(companyId);
    const result = await dbClient.query(
      `UPDATE pa.empresas
       SET ${updates.join(', ')}, actualizado_en = NOW()
       WHERE id = $${values.length}
       RETURNING id, codigo, nombre, razon_social, ruc, moneda_codigo, moneda_locale, tipo_cambio,
                 telefono, email, direccion, soporte_email, soporte_telefono, activo, creado_en, actualizado_en`,
      values,
    );

    if (result.rowCount === 0) {
      await dbClient.query('ROLLBACK');
      return res.status(404).json({ message: 'Empresa no encontrada' });
    }

    const updated = result.rows[0];
    if (req.body.tipo_cambio !== undefined) {
      await dbClient.query(
        `INSERT INTO pa.parametros (empresa_id, codigo, valor, tipo, descripcion, categoria, activo)
         VALUES ($1, 'TIPO_CAMBIO_OFICIAL', $2, 'NUMERO', 'Tipo de cambio oficial de referencia', 'MONEDA', true)
         ON CONFLICT (empresa_id, codigo)
         DO UPDATE SET valor = EXCLUDED.valor, activo = true, actualizado_en = NOW()`,
        [companyId, String(updated.tipo_cambio)],
      );
    }

    await dbClient.query('COMMIT');

    res.json({
      message: 'Empresa actualizada correctamente',
      company: updated,
    });
  } catch (error) {
    try {
      await dbClient.query('ROLLBACK');
    } catch {}
    console.error('Error actualizando empresa:', error);
    res.status(500).json({ message: 'No se pudo actualizar la empresa' });
  } finally {
    dbClient.release();
  }
};

export const deleteCompany = async (req, res) => {
  try {
    if (!ensureSuperAdmin(req, res)) return;

    const companyId = parseInt(req.params.id, 10);
    if (!Number.isInteger(companyId) || companyId <= 0) {
      return res.status(400).json({ message: 'ID de empresa invalido' });
    }

    const activeCountResult = await query(`SELECT COUNT(*)::int AS total FROM pa.empresas WHERE activo = true`);
    if (Number(activeCountResult.rows[0]?.total || 0) <= 1) {
      return res.status(400).json({ message: 'Debe existir al menos una empresa activa en el sistema' });
    }

    const result = await query(
      `UPDATE pa.empresas
       SET activo = false, actualizado_en = NOW()
       WHERE id = $1
       RETURNING id`,
      [companyId],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ message: 'Empresa no encontrada' });
    }

    res.json({ message: 'Empresa desactivada correctamente' });
  } catch (error) {
    console.error('Error desactivando empresa:', error);
    res.status(500).json({ message: 'No se pudo desactivar la empresa' });
  }
};
