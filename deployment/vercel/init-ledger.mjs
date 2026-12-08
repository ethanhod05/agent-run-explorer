import {ledgerKey, storage} from './storage.mjs';

if (await storage.read(ledgerKey)) {
  console.log('Admission ledger already exists.');
} else {
  await storage.create(ledgerKey, {version: 1, day: '', rows: [], active: null});
  console.log('Created private admission ledger.');
}
