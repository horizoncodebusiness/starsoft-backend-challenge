import { WinstonModuleOptions } from 'nest-winston';
import * as winston from 'winston';

export const createLogger = (): WinstonModuleOptions => {
  const isDevelopment =
    process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

  const filterDatabaseErrors = winston.format((info) => {
    if (
      info.code === '42P01' &&
      (info.context === 'Scheduler' ||
        (typeof info.message === 'string' && info.message.includes('does not exist')))
    ) {
      return false;
    }
    return info;
  });

  const logFormat = winston.format.printf(({ level, message, context, timestamp, ...meta }) => {
    const contextStr = context ? `[${context}]` : '';
    const timestampStr = timestamp || new Date().toISOString();
    
    const filteredMeta = { ...meta };
    delete filteredMeta.service;
    delete filteredMeta.stack;
    delete filteredMeta.driverError;
    delete filteredMeta.error;
    delete filteredMeta.query;
    delete filteredMeta.parameters;
    delete filteredMeta.routine;
    delete filteredMeta.file;
    delete filteredMeta.line;
    delete filteredMeta.position;
    delete filteredMeta.length;
    delete filteredMeta.severity;
    
    const metaStr = Object.keys(filteredMeta).length > 0 
      ? ` ${JSON.stringify(filteredMeta)}` 
      : '';
    
    return `${timestampStr} ${level} ${contextStr} ${message}${metaStr}`;
  });

  const consoleTransport = new winston.transports.Console({
    handleExceptions: true,
    handleRejections: true,
    format: isDevelopment
      ? winston.format.combine(
          filterDatabaseErrors(),
          winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
          winston.format.errors({ stack: false }),
          winston.format.colorize({ all: true }),
          logFormat,
        )
      : winston.format.combine(
          filterDatabaseErrors(),
          winston.format.timestamp(),
          winston.format.json(),
        ),
  });

  return {
    level: isDevelopment ? 'debug' : 'info',
    defaultMeta: { service: 'cinema-api' },
    transports: [consoleTransport],
  };
};
