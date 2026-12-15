# Non-transferable recognition experiment

This is an offline simulation. There is no official public contract address. Do not send funds to a test address. No app integration, real identities, keys, RPC, exchange, distribution or listing. The simulator uses a temporary EVM with chain ID 31337. The constructor rejects other chain IDs. A chain ID alone does not establish authenticity.

Run from this folder with Node 24 and a new temporary dependency directory, outside the website build.

```sh
lab=$(mktemp -d)
npm install --ignore-scripts --no-audit --no-fund --prefix "$lab" solc@0.8.30 @ethereumjs/common@10.1.3 @ethereumjs/util@10.1.1 @ethereumjs/vm@10.1.1 ethers@6.16.0
NODE_PATH="$lab/node_modules" node check.cjs
```

Check that the network restriction, duplicate, self-award, authority and total tests pass. The reported address is ephemeral. Anyone reproducing the fixture can generate the same address. No public explorer can identify an official token from this output.

## Recommended first product

Use account-bound recognition points in a private database. No sale, cash conversion, transfer or implied future token allocation. Keep creator attribution and licence separate from engagement. Record opaque engagement IDs, distinct author and contributor, content lineage, consent and award reason. Enforce one award per validated event in a transaction. Withhold for review of duplicate accounts, coordinated rings, automation, abusive reposts or self-referrals. Keep an append-only reversal trail, moderation and appeal path. Do not put personal or engagement data on a public chain.

The local limit of 100 per event and 10,000 overall is a test invariant only. The synthetic reviewer supplies the author and event ID. The experiment cannot verify real authorship or prevent dishonest reviewers generating new IDs. No key recovery, dispute resolution, live fraud scoring or independent audit is implemented. Any future monetary programme needs a separately approved cap based on settled receipts after refunds, rights costs, taxes, fraud reserves, infrastructure and support. Keep the cash pool at zero until approved.
