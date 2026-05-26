// app/server.js
const express = require('express');
const winston = require('winston');
const { v4: uuidv4 } = require('uuid');
 
const logger = winston.createLogger({
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'application.log' })
  ]
});
 
const app = express();
app.use(express.json());
 
app.get('/', (req, res) => {
  const correlationId = req.headers['x-correlation-id'] || uuidv4();
  
  logger.info('request_received', {
    correlation_id: correlationId,
    path: '/',
    method: req.method,
    ip: req.ip
  });
  
  res.json({ message: 'Hello World', correlation_id: correlationId });
});
 
app.get('/health', (req, res) => {
  logger.info('health_check', { status: 'healthy' });
  res.json({ status: 'healthy' });
});
 
app.post('/order', (req, res) => {
  const correlationId = uuidv4();
  
  logger.info('order_created', {
    correlation_id: correlationId,
    order_id: `ord-${uuidv4().substring(0, 8)}`,
    amount: req.body.amount || 0,
    items: req.body.items || 0,
    user_id: req.body.user_id
  });
  
  res.json({ status: 'created', correlation_id: correlationId });
});
 
const PORT = 5000;
app.listen(PORT, () => {
  logger.info('application_started', { port: PORT });
  console.log(`Server running on port ${PORT}`);
});