# Non-transferable recognition experiment

This is an offline simulation. There is no official public contract address. Do not send funds to a test address. No app integration, real identities, keys, RPC, exchange, distribution or listing. The simulator uses a temporary EVM with chain ID 31337. The constructor rejects other chain IDs. A chain ID alone does not establish authenticity.

Run from this folder with Node 24 and a new temporary dependency directory, outside the website build.

```sh
lab=$(mktemp -d)
npm install --ignore-scripts --no-audit --no-fund --prefix "$lab" solc@0.8.30 @ethereumjs/common@10.1.3 @ethereumjs/util@10.1.1 @ethereumjs/vm@10.1.1 ethers@6.16.0
NODE_PATH="$lab/node_modules" node check.cjs
```

Check that the network restriction, duplicate, self-award, authority and total tests pass. The temporary address is deliberately omitted from test output. Anyone reproducing the fixture can generate the same address. No public explorer can identify an official token from this output.

## Recommended first product

Use account-bound recognition points in a private database. No sale, cash conversion, transfer or implied future token allocation. Keep creator attribution and licence separate from engagement. Record opaque engagement IDs, distinct author and contributor, content lineage, consent and award reason. Enforce one award per validated event in a transaction. Withhold for review of duplicate accounts, coordinated rings, automation, abusive reposts or self-referrals. Keep an append-only reversal trail, moderation and appeal path. Do not put personal or engagement data on a public chain.

The local limit of 100 per event and 10,000 overall is a test invariant only. The synthetic proposer supplies the author and event ID. The experiment cannot verify real authorship or prevent dishonest reviewers generating new IDs. No human appeal process, key recovery, live fraud scoring or independent audit is implemented. Any future monetary programme needs a separately approved cap based on settled receipts after refunds, rights costs, taxes, fraud reserves, infrastructure and support. Keep the cash pool at zero until approved.

## Two-person review and correction

A proposer supplies an opaque event ID, author, member and score. A distinct reviewer accepts or rejects the exact stored proposal. A rejected or reversed ID cannot be reused. Neither role can participate as a creator or recipient. Pending proposals do not grant points. The approval transaction checks remaining capacity even when other proposals were pending at submission.

Only the proposer may flag a previously approved event for review with a nonzero reason digest. A separate reviewer must confirm that digest to uphold or reverse the award. The immutable event history records the transition and the lifetime gross counter never falls. In the fixture, reversing 100 of 10,000 gross points leaves 9,900 outstanding and zero capacity.

Both roles are simulated. Distinct addresses alone cannot prevent common control, coerced approval, collusion or fabricated source events. Before any real pilot, require different authenticated staff accounts, independent assignment, an authoritative event source, uniqueness across accounts, complaint access and a documented recovery process. Do not store identifiable people, text complaints or unprotected identifiers on a blockchain.

## Accounting review

The local harness decodes successful contract logs and checks that rejected calls leave no logs. A separate JavaScript replay routine reads the ordered events and rebuilds gross awards, outstanding points and each member balance without calling contract getters. The harness compares those results against contract state at checkpoints and tests incomplete, missing and duplicated events. Reproduce with the commands above. Passing these tests cannot establish completeness of an arbitrary log stream, independent approval or real-world identity.

For external review, use an independent party who did not author the code. Verify the archive checksums against a separately obtained source revision, rebuild in isolation, record tool and compiler versions and reproduce the deterministic checks. Test adversarial ordering, replay, colluding operators, revocation and key-loss scenarios. Document exceptions with severity, corrective action and a witnessed retest. Never provide a wallet, signing keys, customer records or an RPC credential for this local exercise. The lab has no route to live rewards or release approval.
