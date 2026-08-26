/**
 * Zeyad For Business — Phase 10D: Najm Runtime Diagnostic Tool
 * Strictly Read-Only & Non-Destructive
 */

const path = require('path');
require('../backend/node_modules/dotenv').config({ path: path.resolve(__dirname, '..', 'backend', '.env') });
const { getRepositories, getActiveAdapterType } = require('../backend/repositories');
const { getNajmSettings, getNajmInstructions } = require('../backend/services/ai/najm-settings-store');
const { createProvider } = require('../backend/services/ai/providers');
const { runNajmAgent } = require('../backend/services/ai/agent');

async function runDiagnostic() {
  console.log('\n================================================================');
  console.log('   NAJM PRODUCTION RUNTIME DIAGNOSTIC & TRACE');
  console.log('================================================================\n');

  const repos = getRepositories('postgres');

  // 1. Database & Settings Diagnostic via Repository Layer
  console.log('--- 1. Database / Settings Diagnostic (via Repositories) ---');
  console.log('Active Adapter:', getActiveAdapterType());
  
  const rawDbSettingsPromise = repos.ai.getNajmSettings();
  const isPromise = rawDbSettingsPromise instanceof Promise;
  console.log('repos.ai.getNajmSettings() returns Promise:', isPromise);
  
  const rawDbSettings = await rawDbSettingsPromise;
  console.log('Raw DB Settings from PostgreSQL:');
  console.log('  - Provider in DB:       ', rawDbSettings?.provider || 'NULL');
  console.log('  - Model in DB:          ', rawDbSettings?.model || 'NULL');
  console.log('  - API Base URL in DB:   ', rawDbSettings?.api_base_url || 'Default');
  console.log('  - Encrypted Token in DB:', rawDbSettings?.encrypted_api_token ? 'PRESENT (Encrypted)' : 'MISSING');
  console.log('  - Token Hint in DB:     ', rawDbSettings?.token_hint ? 'PRESENT (' + rawDbSettings.token_hint + ')' : 'MISSING');
  console.log('  - Is Active in DB:      ', rawDbSettings?.is_active);

  // 2. Settings Store Diagnostic (getNajmSettings)
  console.log('\n--- 2. Najm Settings Store Layer Diagnostic ---');
  const syncStoreResult = getNajmSettings(true);
  console.log('getNajmSettings(true) output (called synchronously):');
  console.log('  - Is return value a Promise? :', syncStoreResult instanceof Promise);
  console.log('  - Provider:   ', syncStoreResult.provider);
  console.log('  - Model:      ', syncStoreResult.model);
  console.log('  - Token State:', syncStoreResult.apiToken ? 'PRESENT' : 'MISSING (Empty String)');
  console.log('  - Is Active:  ', syncStoreResult.isActive);

  // 3. Environment Variables Diagnostic
  console.log('\n--- 3. Production Environment Diagnostic ---');
  const envVars = [
    'DATABASE_TYPE',
    'OPENROUTER_API_KEY',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'AWS_REGION',
    'SESSION_SECRET'
  ];

  for (const v of envVars) {
    const val = process.env[v];
    let status = 'MISSING';
    if (val) {
      status = val.trim().length > 0 ? 'SET' : 'INVALID';
    }
    console.log(`  - ${v.padEnd(24)}: ${status}`);
  }

  // 4. Instructions Diagnostic
  console.log('\n--- 4. Najm System Instructions Diagnostic ---');
  const instructions = await repos.ai.getActiveNajmInstructions();
  console.log('Active Instructions Version:', instructions?.version || 'Default');
  console.log('Instructions Prompt Length:', (instructions?.full_prompt || '').length, 'chars');

  // 5. Decrypted Secret Resolution & Provider Test
  console.log('\n--- 5. Provider Initialization & Connectivity Test ---');
  const { decryptSecret } = require('../backend/services/ai/crypto');
  let realDecryptedToken = '';
  if (rawDbSettings?.encrypted_api_token) {
    try {
      realDecryptedToken = decryptSecret(rawDbSettings.encrypted_api_token);
    } catch (e) {
      console.error('Failed to decrypt token:', e.message);
    }
  }

  console.log('Token Decryption Status:', realDecryptedToken ? 'PRESENT (Successfully Decrypted)' : 'MISSING / DECRYPTION FAILED');

  const activeProviderName = rawDbSettings?.provider || 'openrouter';
  const activeModelName = rawDbSettings?.model || 'anthropic/claude-3.5-sonnet';

  const testConfig = {
    provider: activeProviderName,
    model: activeModelName,
    apiBaseUrl: rawDbSettings?.api_base_url || '',
    apiToken: realDecryptedToken,
    temperature: 0.1,
    maxTokens: 50,
    requestTimeout: 15
  };

  console.log(`Testing Connectivity to Provider: ${activeProviderName} | Model: ${activeModelName}...`);
  let providerConnectOk = false;
  let providerResponseText = '';
  let providerHttpStatus = 'N/A';
  let providerError = null;

  try {
    const providerInstance = createProvider(testConfig);
    const sTime = Date.now();
    const resp = await providerInstance.complete({
      system: 'You are a test assistant.',
      messages: [{ role: 'user', content: 'Reply with exactly: NAJM_OK' }]
    });
    const durationMs = Date.now() - sTime;
    providerResponseText = resp.text || '';
    providerConnectOk = true;
    console.log(`  ✔ Provider Connectivity SUCCESS in ${durationMs}ms: "${providerResponseText.trim()}"`);
  } catch (err) {
    providerError = err.message;
    providerHttpStatus = err.status || err.statusCode || 'ERR';
    console.error(`  ✖ Provider Connectivity FAILED (${providerHttpStatus}):`, err.message);
  }

  // 6. End-to-End Route / Service Simulation
  console.log('\n--- 6. End-to-End Chat Pipeline Simulation ---');
  console.log('Simulating POST /api/ai/customer-chat with message: "مرحبا"...');
  
  try {
    const conv = await repos.ai.getOrCreateCustomerConversation('test-diag-sess-' + Date.now(), 'guest_diag_1', null);
    console.log('  - Conversation ID created/retrieved:', conv?.id);
    
    // Simulate runNajmAgent
    const agentResult = await runNajmAgent({
      message: 'مرحبا',
      sessionId: 'test-diag-sess-1',
      guestId: 'guest_diag_1',
      userId: null,
      history: [],
      state: {}
    });

    console.log('  - Agent Success:', Boolean(agentResult?.answer));
    console.log('  - Provider Used in Agent:', agentResult?.providerUsed);
    console.log('  - Agent Answer Preview:', (agentResult?.answer || '').slice(0, 100) + '...');
  } catch (err) {
    console.error('  ✖ Agent Pipeline Exception:', err);
  }

  console.log('\n================================================================\n');
}

runDiagnostic().then(() => process.exit(0)).catch(e => {
  console.error('Diagnostic error:', e);
  process.exit(1);
});
