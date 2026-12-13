import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from './db.js';

export const getJwtSecret = () => {
    const secret = String(process.env.JWT_SECRET || '').trim();
    if (!secret) {
        throw new Error('JWT_SECRET es obligatorio y no está configurado');
    }
    return secret;
};

const getDemoAccessStatus = () => {
    const enabled = String(process.env.DEMO_MODE_ENABLED || '').trim().toLowerCase() === 'true';
    const expiresAtRaw = String(process.env.DEMO_MODE_EXPIRES_AT || '').trim();

    if (!enabled || !expiresAtRaw) {
        return { enabled, expired: false, expiresAtRaw };
    }

    const expiresAt = new Date(expiresAtRaw);
    if (Number.isNaN(expiresAt.getTime())) {
        return { enabled, expired: false, expiresAtRaw, invalidDate: true };
    }

    return {
        enabled,
        expired: Date.now() > expiresAt.getTime(),
        expiresAt,
        expiresAtRaw,
    };
};

const ensureDemoAccess = () => {
    const demoStatus = getDemoAccessStatus();

    if (demoStatus.enabled && demoStatus.expired) {
        const expiresLabel = demoStatus.expiresAtRaw || 'la fecha configurada';
        const error = new Error(`El acceso demo vencio el ${expiresLabel}`);
        error.code = 'DEMO_ACCESS_EXPIRED';
        throw error;
    }

    return demoStatus;
};

const getSuperAdminUsername = () =>
    String(process.env.SUPER_ADMIN_USERNAME || process.env.ADMIN_INITIAL_USERNAME || 'admin').trim().toLowerCase();

export const isSuperAdminIdentity = (username, email) => {
    const expected = getSuperAdminUsername();
    const usernameValue = String(username || '').trim().toLowerCase();
    const emailValue = String(email || '').trim().toLowerCase();
    const emailUsername = emailValue.includes('@') ? emailValue.split('@')[0] : emailValue;

    return usernameValue === expected || emailUsername === expected;
};

export const resolveAuthSource = async () => {
    const sourceCheck = await query(`
        SELECT
            to_regclass('us.usuarios') IS NOT NULL AS has_usuarios,
            to_regclass('public.users') IS NOT NULL AS has_users
    `);

    const { has_usuarios, has_users } = sourceCheck.rows[0] || {};

    if (has_usuarios) return 'us.usuarios';
    if (has_users) return 'public.users';
    throw new Error('No existe tabla de autenticacion (us.usuarios ni public.users)');
};

export const normalizeRoleForClient = (role) => {
    const normalized = String(role || '').trim().toLowerCase();

    if (normalized === 'admin' || normalized === 'administrador') {
        return 'Administrador';
    }

    if (normalized === 'supervisor') {
        return 'Supervisor';
    }

    return 'Asesor';
};

export const normalizeRoleForStorage = (role, authSource) => {
    const normalized = String(role || '').trim().toLowerCase();
    const isUsuariosTable = authSource === 'us.usuarios';

    if (normalized === 'admin' || normalized === 'administrador') {
        return isUsuariosTable ? 'Administrador' : 'admin';
    }

    if (normalized === 'supervisor') {
        return isUsuariosTable ? 'Supervisor' : 'supervisor';
    }

    return isUsuariosTable ? 'Asesor' : 'asesor';
};

export const isAdminRole = (role) => normalizeRoleForClient(role) === 'Administrador';
export const requireAdmin = (req, res, next) => {
    if (!isAdminRole(req.userRole)) {
        return res.status(403).json({ message: 'Acceso denegado: se requiere rol Administrador' });
    }
    next();
};
export const canAuthorizeLoans = (role) => {
    const normalized = normalizeRoleForClient(role);
    return normalized === 'Administrador' || normalized === 'Supervisor';
};

const getDefaultCompany = async () => {
    try {
        const result = await query(
            `SELECT id, codigo, nombre, moneda_codigo, moneda_locale, tipo_cambio
             FROM pa.empresas
             WHERE activo = true
             ORDER BY CASE WHEN UPPER(codigo) = 'CREDIA' THEN 0 ELSE 1 END, id ASC
             LIMIT 1`
        );
        return result.rows[0] || null;
    } catch {
        return null;
    }
};

const getCompanyById = async (empresaId) => {
    if (!empresaId) return null;
    try {
        const result = await query(
            `SELECT id, codigo, nombre, moneda_codigo, moneda_locale, tipo_cambio, activo
             FROM pa.empresas
             WHERE id = $1
             LIMIT 1`,
            [empresaId]
        );
        return result.rows[0] || null;
    } catch {
        return null;
    }
};

const buildUserResponse = (user = {}, company = null) => {
    const firstName = user.first_name || '';
    const lastName = user.last_name || '';
    const fullName = `${firstName} ${lastName}`.trim();
    const empresaId = user.empresa_id ?? company?.id ?? null;

    return {
        id: user.id,
        email: user.email,
        username: user.username || user.email?.split('@')[0] || '',
        first_name: firstName,
        last_name: lastName,
        role: normalizeRoleForClient(user.role),
        full_name: fullName,
        empresa_id: empresaId,
        empresa_nombre: user.empresa_nombre || company?.nombre || '',
        empresa_codigo: user.empresa_codigo || company?.codigo || '',
        is_super_admin: isSuperAdminIdentity(user.username, user.email),
        is_active: user.is_active,
        created_at: user.created_at,
    };
};

// Registrar usuario
export const register = async (req, res) => {
    try {
        const { username, email, password, first_name, last_name, role = 'asesor' } = req.body;
        const authSource = await resolveAuthSource();
        const storageRole = normalizeRoleForStorage(role, authSource);

        if (!email || !password) {
            return res.status(400).json({ message: 'Email y clave son requeridos' });
        }

        const normalizedUsername = (username || email.split('@')[0] || '').trim();
        
        // Verificar si el usuario ya existe
        const userCheck = authSource === 'us.usuarios'
            ? await query('SELECT id FROM us.usuarios WHERE LOWER(usuario) = LOWER($1) OR LOWER(email) = LOWER($2) LIMIT 1', [normalizedUsername, email])
            : await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1', [email]);
        
        if (userCheck.rows.length > 0) {
            return res.status(400).json({ message: 'El usuario ya existe' });
        }
        
        // Encriptar contraseña
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        const defaultCompany = await getDefaultCompany();
        const targetCompanyId = Number(req.body.empresa_id || req.empresaId || defaultCompany?.id || 0) || null;

        // Insertar usuario
        const result = authSource === 'us.usuarios'
            ? await query(
                `INSERT INTO us.usuarios (empresa_id, usuario, email, password_hash, rol, nombres, apellidos, activo, creado_en, actualizado_en)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, true, NOW(), NOW())
                 RETURNING id, empresa_id, usuario AS username, email, nombres AS first_name, apellidos AS last_name, rol AS role, activo AS is_active, creado_en AS created_at`,
                [targetCompanyId, normalizedUsername, email, hashedPassword, storageRole, first_name || '', last_name || '']
            )
            : await query(
                `INSERT INTO users (email, password_hash, first_name, last_name, role, created_at)
                 VALUES ($1, $2, $3, $4, $5, NOW())
                 RETURNING id, split_part(email, '@', 1) AS username, email, first_name, last_name, role, is_active, created_at`,
                [email, hashedPassword, first_name || '', last_name || '', storageRole]
            );
        
        const assignedCompany = await getCompanyById(result.rows[0]?.empresa_id || targetCompanyId);
        const newUser = buildUserResponse(result.rows[0], assignedCompany);
        
        res.status(201).json({ 
            message: 'Usuario registrado exitosamente',
            user: newUser
        });
    } catch (error) {
        console.error('Error en registro:', error);
        res.status(500).json({ message: 'Error en el servidor' });
    }
};

// Login
export const login = async (req, res) => {
    try {
        ensureDemoAccess();

        const { username, email, password } = req.body;
        const identifier = (username || email || '').trim().toLowerCase();
        const authSource = await resolveAuthSource();

        if (!identifier || !password) {
            return res.status(400).json({ message: 'Usuario y clave son requeridos' });
        }
        
        // Buscar usuario por username con compatibilidad por email
        const result = authSource === 'us.usuarios'
            ? await query(
                `SELECT u.id, u.empresa_id, u.usuario AS username, u.email, u.password_hash,
                        u.rol AS role, u.nombres AS first_name, u.apellidos AS last_name, u.activo AS is_active,
                        e.nombre AS empresa_nombre, e.codigo AS empresa_codigo
                 FROM us.usuarios u
                 LEFT JOIN pa.empresas e ON e.id = u.empresa_id
                 WHERE u.activo = true
                   AND (LOWER(u.usuario) = $1 OR LOWER(u.email) = $1)
                 LIMIT 1`,
                [identifier]
            )
            : await query(
                `SELECT id, split_part(email, '@', 1) AS username, email, password_hash, role, first_name, last_name, is_active
                 FROM users
                 WHERE is_active = true
                   AND (
                     LOWER(split_part(email, '@', 1)) = $1
                     OR LOWER(email) = $1
                   )
                 LIMIT 1`,
                [identifier]
            );
        
        if (result.rows.length === 0) {
            return res.status(400).json({ message: 'Credenciales inválidas' });
        }
        
        const user = result.rows[0];
        
        // Verificar contraseña
        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return res.status(400).json({ message: 'Credenciales inválidas' });
        }
        
        const userCompany = user.empresa_id
            ? await getCompanyById(user.empresa_id)
            : await getDefaultCompany();
        const effectiveCompanyId = userCompany?.id ?? null;

        // Generar token JWT
        const normalizedUser = buildUserResponse(user, userCompany);
        const token = jwt.sign(
            {
                userId: user.id,
                empresaId: effectiveCompanyId,
                email: normalizedUser.email,
                username: normalizedUser.username,
                role: normalizedUser.role,
            },
            getJwtSecret(),
            { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
        );
        
        res.json({ 
            message: 'Login exitoso',
            token,
            user: normalizedUser
        });
    } catch (error) {
        if (error?.code === 'DEMO_ACCESS_EXPIRED') {
            return res.status(403).json({ message: error.message, code: error.code });
        }
        console.error('Error en login:', error);
        res.status(500).json({ message: 'Error en el servidor' });
    }
};

// Obtener perfil de usuario
export const getProfile = async (req, res) => {
    try {
        const authSource = await resolveAuthSource();
        const result = authSource === 'us.usuarios'
            ? await query(
                `SELECT u.id, u.empresa_id, u.usuario AS username, u.email, u.nombres AS first_name,
                        u.apellidos AS last_name, u.rol AS role, u.activo AS is_active, u.creado_en AS created_at,
                        e.nombre AS empresa_nombre, e.codigo AS empresa_codigo
                 FROM us.usuarios u
                 LEFT JOIN pa.empresas e ON e.id = u.empresa_id
                 WHERE u.id = $1`,
                [req.userId]
            )
            : await query(
                "SELECT id, email, split_part(email, '@', 1) AS username, first_name, last_name, role, is_active, created_at FROM users WHERE id = $1",
                [req.userId]
            );
        
        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Usuario no encontrado' });
        }
        
        const row = result.rows[0];
        const company = row.empresa_id
            ? await getCompanyById(row.empresa_id)
            : await getDefaultCompany();
        res.json({ user: buildUserResponse(row, company) });
    } catch (error) {
        res.status(500).json({ message: 'Error en el servidor' });
    }
};

export const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const authSource = await resolveAuthSource();

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ message: 'La clave actual y la nueva clave son requeridas' });
        }

        if (String(newPassword).length < 6) {
            return res.status(400).json({ message: 'La nueva clave debe tener al menos 6 caracteres' });
        }

        const result = authSource === 'us.usuarios'
            ? await query(
                `SELECT id, password_hash
                 FROM us.usuarios
                 WHERE id = $1
                   AND activo = true
                 LIMIT 1`,
                [req.userId]
            )
            : await query(
                `SELECT id, password_hash
                 FROM users
                 WHERE id = $1
                   AND is_active = true
                 LIMIT 1`,
                [req.userId]
            );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Usuario no encontrado' });
        }

        const user = result.rows[0];
        const validPassword = await bcrypt.compare(currentPassword, user.password_hash);

        if (!validPassword) {
            return res.status(400).json({ message: 'La clave actual no coincide' });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        if (authSource === 'us.usuarios') {
            await query(
                `UPDATE us.usuarios
                 SET password_hash = $1,
                     actualizado_en = NOW()
                 WHERE id = $2`,
                [hashedPassword, req.userId]
            );
        } else {
            await query(
                `UPDATE users
                 SET password_hash = $1,
                     updated_at = NOW()
                 WHERE id = $2`,
                [hashedPassword, req.userId]
            );
        }

        res.json({ message: 'Clave actualizada correctamente' });
    } catch (error) {
        console.error('Error cambiando clave:', error);
        res.status(500).json({ message: 'Error en el servidor' });
    }
};

// Middleware para verificar token
export const verifyToken = async (req, res, next) => {
    try {
        ensureDemoAccess();

        const authHeader = req.headers.authorization;
        
        if (!authHeader) {
            return res.status(401).json({ message: 'Acceso denegado - No se proporcionó token' });
        }
        
        const token = authHeader.split(' ')[1];
        
        if (!token) {
            return res.status(401).json({ message: 'Acceso denegado - Token no válido' });
        }
        
        const decoded = jwt.verify(token, getJwtSecret());
        req.userId = decoded.userId;
        req.userEmail = decoded.email;
        req.userUsername = decoded.username || decoded.email?.split('@')[0];
        req.userRole = normalizeRoleForClient(decoded.role);
        req.isSuperAdmin = isSuperAdminIdentity(req.userUsername, req.userEmail);

        let resolvedEmpresaId = Number(decoded.empresaId || 0) || null;

        if (!resolvedEmpresaId) {
            const defaultCompany = await getDefaultCompany();
            resolvedEmpresaId = defaultCompany?.id ?? null;
        }

        const requestedCompanyHeader = req.headers['x-company-id'];
        if (req.isSuperAdmin && requestedCompanyHeader) {
            const headerCompanyId = parseInt(String(requestedCompanyHeader), 10);
            if (Number.isInteger(headerCompanyId) && headerCompanyId > 0) {
                const company = await getCompanyById(headerCompanyId);
                if (company && company.activo !== false) {
                    resolvedEmpresaId = company.id;
                }
            }
        }

        req.empresaId = resolvedEmpresaId;
        next();
    } catch (error) {
        if (error?.code === 'DEMO_ACCESS_EXPIRED') {
            return res.status(401).json({ message: error.message, code: error.code });
        }
        console.error('Error verificando token:', error);
        res.status(401).json({ message: 'Token inválido o expirado' });
    }
};

// NO exportes default, solo exporta las funciones individualmente
// NO incluyas router ni export default router
