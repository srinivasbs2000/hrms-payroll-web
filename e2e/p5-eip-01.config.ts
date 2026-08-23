import {defineConfig,devices} from '@playwright/test';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import baseConfig from '../playwright.config';

const directory=path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot=path.resolve(directory,'..');
const keycloakPort=process.env.P5_EIP_KEYCLOAK_PORT?.trim()||'8081';
const uiPort=process.env.P5_EIP_UI_PORT?.trim()||'5173';
const backendStartCommand=process.env.P5_EIP_BACKEND_START_COMMAND?.trim()||'node e2e/start-backend.mjs';

export default defineConfig({
  ...baseConfig,
  testDir:directory,
  use:{...(baseConfig.use??{}),baseURL:`http://localhost:${uiPort}`},
  webServer:[
    {
      command:backendStartCommand,
      cwd:repositoryRoot,
      url:'http://localhost:8080/actuator/health',
      timeout:300_000,
      reuseExistingServer:false,
      env:{...process.env,SERVER_MAX_HTTP_REQUEST_HEADER_SIZE:'16KB'},
      stdout:'pipe',
      stderr:'pipe'
    },
    {
      command:`node node_modules/vite/bin/vite.js --host localhost --port ${uiPort}`,
      cwd:repositoryRoot,
      url:`http://localhost:${uiPort}`,
      timeout:120_000,
      reuseExistingServer:false,
      stdout:'pipe',
      stderr:'pipe',
      env:{...process.env,VITE_KEYCLOAK_URL:`http://localhost:${keycloakPort}`}
    }
  ],
  projects:[
    {
      name:'p5-eip-01-g02b',
      testMatch:'p5-eip-01-g02b.spec.ts',
      use:{...devices['Desktop Chrome']}
    }
  ]
});
