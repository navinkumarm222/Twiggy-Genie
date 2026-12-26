import {Pool} from "pg";
import dotenv from "dotenv"

dotenv.config();

const pool = new Pool({
       host: process.env.DB_HOST,
       port: Number(process.env.DB_PORT || 5432),
       user: process.env.DB_USER,
       database: process.env.DB_NAME,
       password: process.env.DB_PASSWORD,

       max: 10,

       idleTimeoutMillis: 20000,
       connectionTimeoutMillis: 3000,
       maxLifetimeSeconds: 60
})

export default pool;