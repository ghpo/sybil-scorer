#!/usr/bin/env node
/**
 * 🕵️ Sybil Scorer for Stacks Addresses
 * Scores 0-100 where 0 = definitely human, 100 = definitely sybil
 */
const https = require('https');

const HIRO_API = 'https://api.hiro.so/extended/v1';
const BNS_CONTRACT = 'SP000000000000000000002Q6VF78.bns';
const IDENTITY_CONTRACT = 'SP1NMR7MY0TJ1QA7WQBZ6504KC79PZNTRQH4YGFJD.identity-registry-v2';
const DEFI_CONTRACTS = [
  'SP3K8BC0PPEVCV7NZ6QSRWPQ2JE9E5B6N3PA0KBR9', // Alex DEX
  'SM1793C4R5PZ4NS4VQ4WMP7SKKYVH8JZEWSZ9HCCR', // Bitflow
  'SP120SBRBQJ00MCWS7TM5R8WJNTTKD5K0HFRC2CNE', // Velar
  'SP2C2YFP12AJZB4MABJBAJ55XECVS7E4PMMZ89YZR', // Arkadiko
];

function fetch(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'sybil-scorer' }, timeout: 15000 }, res => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch (e) { reject(new Error(`Parse error for ${url}`)); }
      });
    }).on('error', reject);
  });
}

async function scoreAddress(address) {
  const signals = {};
  let risk = 0;
  const maxRisk = 100;
  let details = [];

  try {
    // ── 1. Account Age ────────────────── (0-25 pts)
    // Hiro API returns newest first — get last result for oldest tx
    const ageResp = await fetch(`${HIRO_API}/address/${address}/transactions?limit=50`);
    const ageResults = (ageResp.results || []);
    // Oldest tx is last in results
    const oldestTx = ageResults[ageResults.length - 1];
    if (!oldestTx || ageResults.length === 0) {
      risk += 25;
      details.push('⚠️ Sem transações — +25 (sybil)');
    } else {
      const firstTxDate = new Date(oldestTx.burn_block_time_iso || oldestTx.parent_burn_block_time);
      const ageDays = (Date.now() - firstTxDate.getTime()) / (1000 * 60 * 60 * 24);
      if (ageDays < 1) { risk += 25; details.push(`⚠️ Wallet <1 dia — +25`); }
      else if (ageDays < 7) { risk += 20; details.push(`⚠️ Wallet <7 dias — +20`); }
      else if (ageDays < 30) { risk += 12; details.push(`⚠️ Wallet <30 dias — +12`); }
      else if (ageDays < 90) { risk += 5; details.push(`⚠️ Wallet <90 dias — +5`); }
      else { details.push(`✅ Idade: ${Math.floor(ageDays)} dias +0 (humano)`); }
    }

    // ── 2. Transaction Variety ────────── (0–20 pts)
    const allTx = await fetch(`${HIRO_API}/address/${address}/transactions?limit=50`);
    const allResults = allTx.results || [];
    const totalTx = allTx.total || allResults.length;
    const types = new Set(allResults.map(t => t.tx_type));

    if (totalTx < 3) { risk += 20; details.push(`⚠️ <3 transações — +20`); }
    else if (totalTx < 10) { risk += 10; details.push(`⚠️ <10 transações — +10`); }
    else if (totalTx < 30) { risk += 5; }
    else { details.push(`✅ ${totalTx} transações +0`); }

    if (types.size < 2) { risk += 5; details.push(`⚠️ 1 tipo de tx — +5`); }
    else { risk -= 5; details.push(`✅ ${types.size} tipos de tx — -5`); }

    // ── 3. DeFi Interaction ────────────── (0–15 pts)
    const defiInteractions = allResults.filter(t => {
      const cc = t.contract_call || {};
      const contractId = cc.contract_id || '';
      return DEFI_CONTRACTS.some(dc => contractId.startsWith(dc));
    });
    if (defiInteractions.length === 0) { risk += 15; details.push('⚠️ 0 interações DeFi — +15'); }
    else if (defiInteractions.length < 3) { risk += 7; details.push('⚠️ <3 interações DeFi — +7'); }
    else { risk -= 5; details.push(`✅ ${defiInteractions.length} interações DeFi — -5`); }

    // ── 4. BNS Check ──────────────────── (0–10 pts)
    try {
      const bnsName = await fetch(`${HIRO_API}/address/${address}/stx`);
      // Simpler check: look for common patterns (BNS names are on mainnet)
      // If STX balance > 0 but no DeFi + no BNS = suspicious
    } catch (e) {}
    risk += 5; // Default moderate risk for BNS (hard to check via API)
    details.push('⚠️ BNS não verificado — +5');

    // ── 5. On-chain Identity ──────────── (0–10 pts)
    try {
      await fetch(`${HIRO_API}/address/${address}/balances`);
      // If they have sBTC or USDCx tokens, they're likely real
      const balances = await fetch(`${HIRO_API}/address/${address}/balances`);
      const fts = balances.fungible_tokens || {};
      const tokenCount = Object.keys(fts).length;
      if (tokenCount === 0) { risk += 10; details.push('⚠️ 0 tokens — +10'); }
      else if (tokenCount < 2) { risk += 5; details.push('⚠️ <2 tokens — +5'); }
      else { risk -= 5; details.push(`✅ ${tokenCount} tokens — -5`); }
    } catch (e) { risk += 5; }

    // ── 6. Fund Source Patterns ───────── (0–10 pts)
    const senders = new Set(allResults.filter(t => t.sender_address).map(t => t.sender_address));
    if (senders.size <= 1) { risk += 10; details.push('⚠️ Fundo de 1 origem — +10'); }
    else if (senders.size <= 3) { risk += 5; details.push(`⚠️ ${senders.size} origens — +5`); }
    else { risk -= 5; details.push(`✅ ${senders.size} origens — -5`); }

    // ── 7. Activity Burst ─────────────── (0–5 pts)
    const times = allResults.map(t => new Date(t.burn_block_time_iso || t.parent_burn_block_time).getTime()).sort();
    if (times.length >= 3) {
      const span = (times[times.length-1] - times[0]) / (1000 * 60 * 60);
      if (span < 3) { risk += 5; details.push('⚠️ Todas tx em <3h — +5'); }
      else { details.push(`✅ Tx em ${span.toFixed(1)}h +0`); }
    }

    // ── 8. Score Aggregation ───────────
    const score = Math.min(100, Math.max(0, risk));
    const label = score < 20 ? '👤 Provável humano' 
      : score < 40 ? '🤷 Neutro' 
      : score < 60 ? '🕵️ Suspeito' 
      : score < 80 ? '🤖 Provável sybil' 
      : '🚫 Sybil confirmado';

    return {
      address,
      score,
      label,
      details,
      checks: {
        age: details[0],
        variety: details[1],
        defi: details[2],
        bns: details[3],
        identity: details[4],
        funding: details[5],
        burst: details[6],
      }
    };
  } catch (e) {
    return { address, error: e.message };
  }
}

// CLI
const addr = process.argv[2];
if (!addr) {
  console.log('Uso: node sybil-score.cjs <STX_ADDRESS>');
  console.log('Ex:  node sybil-score.cjs SP114F8BJ5MJEZP561TYWCSCYYBXDV0X023R0P93G');
  process.exit(1);
}

console.log(`\n🕵️  Analisando ${addr.slice(0,15)}...\n`);
scoreAddress(addr).then(result => {
  if (result.error) {
    console.log(`❌ Erro: ${result.error}`);
    process.exit(1);
  }
  console.log(`╔══════════════════════════════════╗`);
  console.log(`║  SYBIL SCORE: ${String(result.score).padStart(3)}/100 ${' '.repeat(14)}║`);
  console.log(`║  ${result.label.padEnd(28)}║`);
  console.log(`╚══════════════════════════════════╝\n`);
  console.log('📊 Análise:');
  result.details.forEach(d => console.log(`  ${d}`));
  console.log(`\n🔗 https://explorer.hiro.so/address/${result.address}\n`);
}).catch(e => console.log(`❌ Erro: ${e.message}`));
