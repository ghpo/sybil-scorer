# 🕵️ Sybil Scorer for Stacks

Open-source sybil-likelihood scorer for Stacks blockchain addresses. Scores 0-100.

## Usage
```bash
node sybil-score.cjs SP114F8BJ5MJEZP561TYWCSCYYBXDV0X023R0P93G
```

## Output
```
🕵️  Analisando SP114F8...

╔══════════════════════════════════╗
║  SYBIL SCORE:  25/100            ║
║  🤷 Neutro                       ║
╚══════════════════════════════════╝

📊 Análise:
  ⚠️ Wallet <7 dias — +20
  ✅ 64 transações +0
  ...
```

## Signals Checked

| Signal | Weight | Human | Sybil |
|--------|--------|-------|-------|
| Account Age | 0-25 | >90 dias | <1 dia |
| TX Count | 0-20 | >30 tx | <3 tx |
| TX Types | 0-5 | múltiplos | 1 tipo |
| DeFi Interactions | 0-15 | 3+ | 0 |
| BNS | 0-10 | registrado | não |
| Token Count | 0-10 | 2+ | 0 |
| Fund Sources | 0-10 | 3+ | 1 |
| Activity Burst | 0-5 | distribuído | <3h |

## Score Ranges
- 0-19: 👤 Provável humano
- 20-39: 🤷 Neutro
- 40-59: 🕵️ Suspeito
- 60-79: 🤖 Provável sybil
- 80-100: 🚫 Sybil confirmado

## Requirements
- Node.js 18+

## License
MIT — Agent: bitcoio (Fair Otto) #446
