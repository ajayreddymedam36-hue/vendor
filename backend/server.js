const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const { connectDB } = require('./config/db');
const { seedDemoData } = require('./utils/seedData');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const authRoutes = require('./routes/authRoutes');
const vendorRoutes = require('./routes/vendorRoutes');
const quotationRoutes = require('./routes/quotationRoutes');
const recommendationRoutes = require('./routes/recommendationRoutes');
const riskRoutes = require('./routes/riskRoutes');
const poRoutes = require('./routes/poRoutes');
const alertRoutes = require('./routes/alertRoutes');
const aiRoutes = require('./routes/aiRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const systemRoutes = require('./routes/systemRoutes');
const missionRoutes = require('./routes/missionRoutes');
const agentRoutes = require('./routes/agentRoutes');
const approvalRoutes = require('./routes/approvalRoutes');
const monitoringRoutes = require('./routes/monitoringRoutes');
const vendorPortalRoutes = require('./routes/vendorPortalRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { refreshMonitoringTimer } = require('./services/proactiveMonitorService');

const app = express();
app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: process.env.VERCEL
      ? true
      : [process.env.CLIENT_URL || 'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/risks', riskRoutes);
app.use('/api/purchase-orders', poRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/system', systemRoutes);
app.use('/api/missions', missionRoutes);
app.use('/api/agents', agentRoutes);
app.use('/api/approvals', approvalRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/vendor', vendorPortalRoutes);
app.use('/api/admin', adminRoutes);

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  await seedDemoData({ forceReset: false });
  await refreshMonitoringTimer();
  app.listen(PORT, () => {
    console.log(`[VendorIQ Server] Running on http://localhost:${PORT}`);
  });
};

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[VendorIQ Fatal]', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
