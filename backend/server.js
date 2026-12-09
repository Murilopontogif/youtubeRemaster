import express from 'express';
import {fileURLToPath} from 'node:url';
import api from './routes/api.js';
import {uploadDirectory} from './uploads.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({limit:'24kb'}));
app.use('/api',api);
app.use('/uploads',express.static(uploadDirectory,{setHeaders: res => res.setHeader('X-Content-Type-Options','nosniff')}));
app.use(express.static(fileURLToPath(new URL('../frontend/', import.meta.url))));
app.use((err,req,res,next)=>{const status=err.status||500;if(status===500)console.error(err);res.status(status).json({error:status===500?'Falha interna. Tente novamente.':err.message});});
const host = '127.0.0.1';
const configuredPort = process.env.PORT;

function listen(port) {
  const server = app.listen(port, host, error => {
    if (error?.code === 'EADDRINUSE' && !configuredPort && port === 3000) {
      console.warn('Porta 3000 ocupada. Escolhendo outra porta livre.');
      listen(0);
    } else if (error) {
      console.error(`Falha ao abrir ${host}:${port} (${error.code || error.message}).`);
      process.exitCode = 1;
    } else {
      console.log(`YouTubeRemaster em http://${host}:${server.address().port}`);
    }
  });
}

listen(Number(configuredPort || 3000));

