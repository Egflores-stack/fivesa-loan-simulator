import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, query, testConnection } from './db.js';
import { changePassword, getJwtSecret, getProfile, login, register, requireAdmin, verifyToken } from './auth.js';
import {
    createUser,
    deleteUser,
    fetchParameters,
    fetchUsers,
    updateParameters,
    updateUser,
} from './controllers/configController.js';

// Importar nuevos controladores
import { 
    registerClient, 
    getAllClients, 
    getClientById, 
    updateClient,
    checkClientExists,
} from './controllers/clientController.js';

import { 
    calculateLoan, 
    createLoan, 
    approveLoan, 
    rejectLoan,
    getAllLoans, 
    getLoanDetails,
    registerInstallmentPayment,
} from './controllers/loanController.js';

import {
    createCompany,
    deleteCatalogItem,
    deleteCompany,
    getActiveParameters,
    getCatalogs,
    getCurrentCompany,
    getPublicBranding,
    listCompanies,
    updateCompany,
    upsertCatalogItem,
} from './controllers/companyController.js';
import { getDashboardStats } from './controllers/dashboardController.js';

import {
    uploadDocumentMetadata,
    getClientDocuments,
    deleteDocument
} from './controllers/documentController.js';

import { getRiskMetrics } from './controllers/riskController.js';

dotenv.config();

try {
    getJwtSecret();
} catch (error) {
    console.error(`❌ Error fatal de configuración: ${error.message}`);
    process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
const allowedOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin) return callback(null, true);
            if (allowedOrigins.includes(origin)) return callback(null, true);
            return callback(null, false);
        },
        credentials: true,
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Company-Id'],
    })
);
app.use(express.json());

// Probar conexión a la base de datos
testConnection();

// ===== RUTAS PÚBLICAS =====
app.post('/api/auth/register', verifyToken, requireAdmin, register);
app.get('/api/health', async (req, res) => {
    try {
        await query('SELECT 1');
        res.json({ status: 'ok', database: 'connected' });
    } catch (error) {
        console.error('Error en healthcheck:', error);
        res.status(503).json({ status: 'error', database: 'disconnected' });
    }
});
app.get('/api/public/branding', getPublicBranding);
app.post('/api/auth/login', login);

// Empresas, catalogos y parametros activos (multiempresa)
app.get('/api/companies/current', verifyToken, getCurrentCompany);
app.get('/api/companies', verifyToken, listCompanies);
app.post('/api/companies', verifyToken, createCompany);
app.put('/api/companies/:id', verifyToken, updateCompany);
app.delete('/api/companies/:id', verifyToken, deleteCompany);
app.get('/api/catalogs', verifyToken, getCatalogs);
app.post('/api/catalogs', verifyToken, upsertCatalogItem);
app.delete('/api/catalogs/:id', verifyToken, deleteCatalogItem);
app.get('/api/parameters/active', verifyToken, getActiveParameters);

// ===== RUTAS PROTEGIDAS (requieren token) =====

// Dashboard
app.get('/api/dashboard/stats', verifyToken, getDashboardStats);
app.get('/api/dashboard/risk', verifyToken, getRiskMetrics);

// Clientes
app.post('/api/clients', verifyToken, registerClient);
app.get('/api/clients', verifyToken, getAllClients);
app.get('/api/clients/exists', verifyToken, checkClientExists);
app.get('/api/clients/:id', verifyToken, getClientById);
app.put('/api/clients/:id', verifyToken, updateClient);
app.get('/api/clients/:cliente_id/documents', verifyToken, getClientDocuments);
app.post('/api/documents', verifyToken, uploadDocumentMetadata);
app.delete('/api/documents/:id', verifyToken, deleteDocument);

// Préstamos
app.post('/api/loans/calculate', verifyToken, calculateLoan);
app.post('/api/loans', verifyToken, createLoan);
app.put('/api/loans/:id/approve', verifyToken, approveLoan);
app.put('/api/loans/:id/reject', verifyToken, rejectLoan);
app.get('/api/loans', verifyToken, getAllLoans);
app.get('/api/loans/:id', verifyToken, getLoanDetails);
app.put('/api/loans/:id/installments/:installmentNumber/pay', verifyToken, registerInstallmentPayment);

// Perfil de usuario
app.get('/api/auth/profile', verifyToken, getProfile);
app.post('/api/auth/change-password', verifyToken, changePassword);

// Configuracion
app.get('/api/config/users', verifyToken, fetchUsers);
app.post('/api/config/users', verifyToken, createUser);
app.patch('/api/config/users/:id', verifyToken, updateUser);
app.delete('/api/config/users/:id', verifyToken, deleteUser);
app.get('/api/config/parameters', verifyToken, fetchParameters);
app.put('/api/config/parameters', verifyToken, updateParameters);

app.use('/api', (req, res) => {
    res.status(404).json({ message: 'Ruta no encontrada' });
});

// ===== SERVIR FRONTEND ESTÁTICO Y FALLBACK SPA =====
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistPath = process.env.FRONTEND_DIST_PATH
    ? path.resolve(process.env.FRONTEND_DIST_PATH)
    : path.resolve(__dirname, '../frontend/dist');
const frontendIndexPath = path.join(frontendDistPath, 'index.html');

if (fs.existsSync(frontendIndexPath)) {
    app.use(express.static(frontendDistPath));
    app.get(/^\/(?!api(\/|$)).*/, (req, res, next) => {
        res.sendFile(frontendIndexPath, (err) => {
            if (err) next(err);
        });
    });
} else {
    app.get('/', (req, res) => {
        res.json({
            message: 'CREDIA - Sistema de Gestión de Préstamos',
            version: '1.0.0',
            status: 'online',
        });
    });
}

// ===== INICIAR SERVIDOR =====
const server = app.listen(PORT, () => {
    console.log(`🚀 Servidor CREDIA corriendo en http://localhost:${PORT}`);
    console.log(`📊 Sistema de Gestión de Préstamos`);
    console.log(`👉 Prueba el login: POST http://localhost:${PORT}/api/auth/login`);
});


const gracefulShutdown = (signal) => {
    console.log(`🛑 Señal ${signal} recibida. Cerrando servidor y pool de PostgreSQL...`);
    server.close(async () => {
        try {
            await pool.end();
            console.log('✅ Pool de PostgreSQL cerrado correctamente.');
            process.exit(0);
        } catch (error) {
            console.error('❌ Error cerrando pool de PostgreSQL:', error);
            process.exit(1);
        }
    });
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
