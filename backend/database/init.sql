-- Esquema idempotente para CREDIA Loan Simulator (Multiempresa)
-- Basado en la estructura de los esquemas us, cl, op, pa y public.user_admin_profiles

CREATE SCHEMA IF NOT EXISTS cl;
CREATE SCHEMA IF NOT EXISTS op;
CREATE SCHEMA IF NOT EXISTS pa;
CREATE SCHEMA IF NOT EXISTS us;

CREATE OR REPLACE FUNCTION public.actualizar_timestamp() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.actualizado_en = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS pa.empresas (
    id SERIAL PRIMARY KEY,
    codigo character varying(30) NOT NULL UNIQUE,
    nombre character varying(150) NOT NULL,
    razon_social character varying(200),
    ruc character varying(50),
    moneda_codigo character varying(10) NOT NULL DEFAULT 'NIO',
    moneda_locale character varying(15) NOT NULL DEFAULT 'es-NI',
    tipo_cambio numeric(12,4) NOT NULL DEFAULT 36.6243,
    telefono character varying(50),
    email character varying(150),
    direccion text,
    soporte_email character varying(150),
    soporte_telefono character varying(50),
    activo boolean NOT NULL DEFAULT true,
    creado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    actualizado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pa.catalogos (
    id SERIAL PRIMARY KEY,
    empresa_id integer NOT NULL REFERENCES pa.empresas(id),
    grupo character varying(50) NOT NULL,
    codigo character varying(50) NOT NULL,
    nombre character varying(120) NOT NULL,
    valor_extra jsonb DEFAULT '{}'::jsonb,
    orden integer NOT NULL DEFAULT 0,
    activo boolean NOT NULL DEFAULT true,
    creado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    actualizado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT catalogos_empresa_grupo_codigo_key UNIQUE (empresa_id, grupo, codigo)
);

CREATE TABLE IF NOT EXISTS us.usuarios (
    id SERIAL PRIMARY KEY,
    empresa_id integer REFERENCES pa.empresas(id),
    usuario character varying(50) NOT NULL UNIQUE,
    email character varying(255) NOT NULL UNIQUE,
    password_hash character varying(255) NOT NULL,
    rol character varying(20) DEFAULT 'ASESOR'::character varying NOT NULL,
    nombres character varying(100) NOT NULL,
    apellidos character varying(100) NOT NULL,
    telefono character varying(20),
    activo boolean DEFAULT true,
    creado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    actualizado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE OR REPLACE FUNCTION us.generar_usuario(nombres character varying, apellidos character varying) RETURNS character varying
    LANGUAGE plpgsql
    AS $$
DECLARE
    PRIMERA_LETRA CHAR(1);
    PRIMER_APELLIDO VARCHAR;
    USUARIO_BASE VARCHAR(50);
    CONTADOR INTEGER := 1;
    USUARIO_FINAL VARCHAR(50);
BEGIN
    PRIMERA_LETRA := LOWER(SUBSTRING(TRIM(NOMBRES) FROM 1 FOR 1));
    PRIMER_APELLIDO := LOWER(REPLACE(SPLIT_PART(APELLIDOS, ' ', 1), ' ', ''));
    USUARIO_BASE := PRIMERA_LETRA || PRIMER_APELLIDO;
    USUARIO_FINAL := USUARIO_BASE;

    WHILE EXISTS (SELECT 1 FROM us.usuarios WHERE usuario = USUARIO_FINAL) LOOP
        USUARIO_FINAL := USUARIO_BASE || CONTADOR::TEXT;
        CONTADOR := CONTADOR + 1;
    END LOOP;

    RETURN USUARIO_FINAL;
END;
$$;

CREATE TABLE IF NOT EXISTS us.accesos (
    id SERIAL PRIMARY KEY,
    usuario_id integer REFERENCES us.usuarios(id),
    empresa_id integer REFERENCES pa.empresas(id),
    accion character varying(100) NOT NULL,
    ip character varying(45),
    user_agent text,
    fecha timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    exitoso boolean DEFAULT true,
    detalle text
);

CREATE TABLE IF NOT EXISTS cl.clientes (
    id SERIAL PRIMARY KEY,
    empresa_id integer REFERENCES pa.empresas(id),
    identificacion character varying(20) NOT NULL,
    tipo_identificacion character varying(20) DEFAULT 'DNI'::character varying,
    nombres character varying(100) NOT NULL,
    apellidos character varying(100) NOT NULL,
    fecha_nacimiento date,
    genero character varying(1),
    telefono character varying(20),
    email character varying(100),
    direccion text,
    ocupacion character varying(100),
    ingreso_mensual numeric(10,2),
    estado_civil text,
    activo boolean DEFAULT true,
    creado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    asesor_id integer REFERENCES us.usuarios(id)
);

CREATE TABLE IF NOT EXISTS cl.documentos (
    id SERIAL PRIMARY KEY,
    empresa_id integer REFERENCES pa.empresas(id),
    cliente_id integer NOT NULL REFERENCES cl.clientes(id) ON DELETE CASCADE,
    tipo_documento character varying(50) NOT NULL,
    nombre_archivo character varying(255),
    mimetype character varying(100),
    size_bytes integer,
    storage_path text NOT NULL,
    metadata jsonb DEFAULT '{}'::jsonb,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS op.creditos (
    id SERIAL PRIMARY KEY,
    empresa_id integer REFERENCES pa.empresas(id),
    codigo character varying(30) NOT NULL,
    cliente_id integer REFERENCES cl.clientes(id),
    monto_solicitado numeric(12,2) NOT NULL,
    tasa_interes numeric(5,2) NOT NULL,
    plazo_meses integer NOT NULL,
    tipo_credito character varying(50),
    destino character varying(100),
    estado character varying(20) DEFAULT 'PENDIENTE'::character varying,
    fecha_solicitud timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    fecha_aprobacion timestamp without time zone,
    fecha_desembolso timestamp without time zone,
    observaciones text,
    aprobado_por integer REFERENCES us.usuarios(id),
    asesor_id integer REFERENCES us.usuarios(id)
);

CREATE TABLE IF NOT EXISTS op.amortizaciones (
    id SERIAL PRIMARY KEY,
    empresa_id integer REFERENCES pa.empresas(id),
    credito_id integer REFERENCES op.creditos(id),
    numero_cuota integer NOT NULL,
    fecha_vencimiento date NOT NULL,
    capital numeric(12,2) NOT NULL,
    interes numeric(12,2) NOT NULL,
    seguro_vida numeric(12,2) NOT NULL DEFAULT 0,
    seguro_danos numeric(12,2) NOT NULL DEFAULT 0,
    cuota_total numeric(12,2) NOT NULL,
    saldo_capital numeric(12,2) NOT NULL,
    estado character varying(20) DEFAULT 'PENDIENTE'::character varying,
    fecha_pago date,
    monto_pagado numeric(12,2),
    dias_mora integer DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pa.parametros (
    id SERIAL PRIMARY KEY,
    empresa_id integer REFERENCES pa.empresas(id),
    codigo character varying(50) NOT NULL,
    valor text,
    tipo character varying(20) DEFAULT 'TEXTO'::character varying,
    descripcion character varying(255),
    categoria character varying(50),
    activo boolean DEFAULT true,
    actualizado_en timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.user_admin_profiles (
    auth_source TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    company TEXT,
    access_type TEXT,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (auth_source, user_id)
);

-- Triggers de timestamp
DROP TRIGGER IF EXISTS usuarios_actualizar_timestamp ON us.usuarios;
CREATE TRIGGER usuarios_actualizar_timestamp
    BEFORE UPDATE ON us.usuarios
    FOR EACH ROW
    EXECUTE FUNCTION public.actualizar_timestamp();

DROP TRIGGER IF EXISTS empresas_actualizar_timestamp ON pa.empresas;
CREATE TRIGGER empresas_actualizar_timestamp
    BEFORE UPDATE ON pa.empresas
    FOR EACH ROW
    EXECUTE FUNCTION public.actualizar_timestamp();

DROP TRIGGER IF EXISTS catalogos_actualizar_timestamp ON pa.catalogos;
CREATE TRIGGER catalogos_actualizar_timestamp
    BEFORE UPDATE ON pa.catalogos
    FOR EACH ROW
    EXECUTE FUNCTION public.actualizar_timestamp();

-- Migraciones idempotentes sobre tablas existentes
ALTER TABLE us.usuarios ADD COLUMN IF NOT EXISTS empresa_id integer REFERENCES pa.empresas(id);
ALTER TABLE us.accesos ADD COLUMN IF NOT EXISTS empresa_id integer REFERENCES pa.empresas(id);
ALTER TABLE cl.clientes ADD COLUMN IF NOT EXISTS empresa_id integer REFERENCES pa.empresas(id);
ALTER TABLE op.creditos ADD COLUMN IF NOT EXISTS empresa_id integer REFERENCES pa.empresas(id);
ALTER TABLE op.amortizaciones ADD COLUMN IF NOT EXISTS empresa_id integer REFERENCES pa.empresas(id);
ALTER TABLE pa.parametros ADD COLUMN IF NOT EXISTS empresa_id integer REFERENCES pa.empresas(id);
ALTER TABLE op.amortizaciones ADD COLUMN IF NOT EXISTS seguro_vida numeric(12,2) NOT NULL DEFAULT 0;
ALTER TABLE op.amortizaciones ADD COLUMN IF NOT EXISTS seguro_danos numeric(12,2) NOT NULL DEFAULT 0;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'cl'
          AND table_name = 'clientes'
          AND column_name = 'estado_civil'
          AND data_type <> 'text'
    ) THEN
        ALTER TABLE cl.clientes ALTER COLUMN estado_civil TYPE text;
    END IF;
END
$$;

-- Empresa por defecto
INSERT INTO pa.empresas (codigo, nombre, razon_social, moneda_codigo, moneda_locale, tipo_cambio, soporte_email, soporte_telefono, activo)
VALUES ('CREDIA', 'Credia', 'Credia Servicios Financieros', 'NIO', 'es-NI', 36.6243, 'soporte@cloudix.tech', '(505) 5734-6264', true)
ON CONFLICT (codigo) DO NOTHING;

-- Backfill de empresa_id con la empresa por defecto
DO $$
DECLARE
    default_empresa_id INTEGER;
BEGIN
    SELECT id INTO default_empresa_id FROM pa.empresas WHERE codigo = 'CREDIA' LIMIT 1;
    IF default_empresa_id IS NULL THEN
        SELECT id INTO default_empresa_id FROM pa.empresas ORDER BY id ASC LIMIT 1;
    END IF;

    UPDATE us.usuarios SET empresa_id = default_empresa_id WHERE empresa_id IS NULL;
    UPDATE cl.clientes SET empresa_id = default_empresa_id WHERE empresa_id IS NULL;
    UPDATE op.creditos c
    SET empresa_id = COALESCE(
        (SELECT cl.empresa_id FROM cl.clientes cl WHERE cl.id = c.cliente_id),
        default_empresa_id
    )
    WHERE c.empresa_id IS NULL;
    UPDATE op.amortizaciones a
    SET empresa_id = COALESCE(
        (SELECT c.empresa_id FROM op.creditos c WHERE c.id = a.credito_id),
        default_empresa_id
    )
    WHERE a.empresa_id IS NULL;
    UPDATE pa.parametros SET empresa_id = default_empresa_id WHERE empresa_id IS NULL;
END
$$;

-- Ajustar restricciones UNIQUE para que sean por empresa
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'clientes_identificacion_key') THEN
        ALTER TABLE cl.clientes DROP CONSTRAINT clientes_identificacion_key;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'creditos_codigo_key') THEN
        ALTER TABLE op.creditos DROP CONSTRAINT creditos_codigo_key;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'parametros_codigo_key') THEN
        ALTER TABLE pa.parametros DROP CONSTRAINT parametros_codigo_key;
    END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_clientes_empresa_identificacion ON cl.clientes (empresa_id, identificacion);
CREATE UNIQUE INDEX IF NOT EXISTS idx_creditos_empresa_codigo ON op.creditos (empresa_id, codigo);
CREATE UNIQUE INDEX IF NOT EXISTS idx_parametros_empresa_codigo ON pa.parametros (empresa_id, codigo);
CREATE INDEX IF NOT EXISTS idx_usuarios_empresa_id ON us.usuarios (empresa_id);
CREATE INDEX IF NOT EXISTS idx_clientes_empresa_id ON cl.clientes (empresa_id);
CREATE INDEX IF NOT EXISTS idx_creditos_empresa_id ON op.creditos (empresa_id);
CREATE INDEX IF NOT EXISTS idx_amortizaciones_empresa_id ON op.amortizaciones (empresa_id);
CREATE INDEX IF NOT EXISTS idx_catalogos_empresa_grupo ON pa.catalogos (empresa_id, grupo);

-- Parametros base por empresa para la empresa CREDIA
DO $$
DECLARE
    default_empresa_id INTEGER;
BEGIN
    SELECT id INTO default_empresa_id FROM pa.empresas WHERE codigo = 'CREDIA' LIMIT 1;

    INSERT INTO pa.parametros (empresa_id, codigo, valor, tipo, descripcion, categoria, activo)
    VALUES
        (default_empresa_id, 'SEGURO_VIDA_PCT', '0', 'NUMERO', 'Porcentaje de seguro de vida sobre saldo', 'CREDITO', true),
        (default_empresa_id, 'SEGURO_DANOS_PCT', '0', 'NUMERO', 'Porcentaje de seguro de danos sobre saldo', 'CREDITO', true),
        (default_empresa_id, 'COMISION_CREDITO_PCT', '0', 'NUMERO', 'Porcentaje de comision por desembolso', 'CREDITO', true),
        (default_empresa_id, 'MORA_DIAS_VENCIDO', '0', 'NUMERO', 'Dias de mora para considerar credito vencido', 'MORA', true),
        (default_empresa_id, 'MORA_CUOTAS_VENCIDAS', '0', 'NUMERO', 'Cantidad de cuotas vencidas para estado vencido', 'MORA', true),
        (default_empresa_id, 'SIMULADOR_MONTO_MIN', '5000', 'NUMERO', 'Monto minimo permitido en el simulador', 'SIMULADOR', true),
        (default_empresa_id, 'SIMULADOR_MONTO_MAX', '300000', 'NUMERO', 'Monto maximo permitido en el simulador', 'SIMULADOR', true),
        (default_empresa_id, 'SIMULADOR_MONTO_STEP', '1000', 'NUMERO', 'Incremento del deslizador de monto', 'SIMULADOR', true),
        (default_empresa_id, 'SIMULADOR_MONTO_DEFAULT', '50000', 'NUMERO', 'Monto inicial en el simulador', 'SIMULADOR', true),
        (default_empresa_id, 'SIMULADOR_PLAZO_MIN', '3', 'NUMERO', 'Plazo minimo en meses en el simulador', 'SIMULADOR', true),
        (default_empresa_id, 'SIMULADOR_PLAZO_MAX', '72', 'NUMERO', 'Plazo maximo en meses en el simulador', 'SIMULADOR', true),
        (default_empresa_id, 'SIMULADOR_PLAZO_DEFAULT', '24', 'NUMERO', 'Plazo inicial en meses en el simulador', 'SIMULADOR', true),
        (default_empresa_id, 'SIMULADOR_TASA_DEFAULT', '2', 'NUMERO', 'Tasa por periodo inicial en el simulador', 'SIMULADOR', true),
        (default_empresa_id, 'TIPO_CAMBIO_OFICIAL', '36.6243', 'NUMERO', 'Tipo de cambio oficial de referencia', 'MONEDA', true)
    ON CONFLICT (empresa_id, codigo) DO NOTHING;

    INSERT INTO pa.catalogos (empresa_id, grupo, codigo, nombre, orden, activo)
    VALUES
        (default_empresa_id, 'TIPO_CREDITO', 'PERSONAL', 'Personal', 1, true),
        (default_empresa_id, 'TIPO_CREDITO', 'COMERCIAL', 'Comercial', 2, true),
        (default_empresa_id, 'TIPO_CREDITO', 'HIPOTECARIO', 'Hipotecario', 3, true),
        (default_empresa_id, 'TIPO_CREDITO', 'AUTOMOTRIZ', 'Automotriz', 4, true),
        (default_empresa_id, 'TIPO_CREDITO', 'EDUCACION', 'Educacion', 5, true),
        (default_empresa_id, 'FRECUENCIA_PAGO', 'SEMANAL', 'Semanal', 1, true),
        (default_empresa_id, 'FRECUENCIA_PAGO', 'QUINCENAL', 'Quincenal', 2, true),
        (default_empresa_id, 'FRECUENCIA_PAGO', 'MENSUAL', 'Mensual', 3, true),
        (default_empresa_id, 'TIPO_IDENTIFICACION', 'DNI', 'Cedula / DNI', 1, true),
        (default_empresa_id, 'TIPO_IDENTIFICACION', 'PASAPORTE', 'Pasaporte', 2, true),
        (default_empresa_id, 'TIPO_IDENTIFICACION', 'RUC', 'RUC', 3, true),
        (default_empresa_id, 'TIPO_ACCESO', 'Demo', 'Demo', 1, true),
        (default_empresa_id, 'TIPO_ACCESO', 'Alquiler', 'Alquiler', 2, true),
        (default_empresa_id, 'ROL_USUARIO', 'Administrador', 'Administrador', 1, true),
        (default_empresa_id, 'ROL_USUARIO', 'Supervisor', 'Supervisor', 2, true),
        (default_empresa_id, 'ROL_USUARIO', 'Asesor', 'Asesor', 3, true)
    ON CONFLICT (empresa_id, grupo, codigo) DO NOTHING;
END
$$;
