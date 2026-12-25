import mysql, { type Pool } from "mysql2/promise";

const globalForMySQL = globalThis as unknown as {
  mysqlPool?: Pool;
};

function createPool(): Pool {
  const requiredEnv = [
    "DB_HOST",
    "DB_PORT",
    "DB_NAME",
    "DB_USER",
  ];

  for (const key of requiredEnv) {
    if (process.env[key] === undefined) {
      throw new Error(`Environment variable ${key} belum diatur.`);
    }
  }

  const port = Number(process.env.DB_PORT);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DB_PORT tidak valid.");
  }

  console.log("Database connection config:", {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
  });

  return mysql.createPool({
    host: process.env.DB_HOST,
    port,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    connectTimeout: 10000,

    allowPublicKeyRetrieval: true,
  });
}

export function getPool(): Pool {
  if (!globalForMySQL.mysqlPool) {
    globalForMySQL.mysqlPool = createPool();
  }

  return globalForMySQL.mysqlPool;
}
