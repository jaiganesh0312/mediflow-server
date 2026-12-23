import { defineConfig } from 'prisma/config';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Explicitly load .env from project root
dotenv.config({ path: path.resolve(__dirname, './.env') });

export default defineConfig({
    schema: path.resolve(__dirname, './prisma/schema.prisma'),
    migrations: {
        path: path.resolve(__dirname, './prisma/migrations'),
    },
    datasource: {
        url: process.env.DATABASE_URL!,
    },
});