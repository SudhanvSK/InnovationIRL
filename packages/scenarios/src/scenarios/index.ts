// Registered scenarios, sorted by id. A6 added S05 and S07 (the golden examples); Track D adds the rest (D11):
// import the new file's export and put it in the array in id order.
import type { Scenario } from '../harness/types';
import { s01 } from './s01-customer-edit';
import { s02 } from './s02-void-vs-correct';
import { s03 } from './s03-oversell';
import { s04 } from './s04-duplicate-payment';
import { s05 } from './s05-stale-adjustment';
import { s06 } from './s06-clock-skew';
import { s07 } from './s07-lost-ack';
import { s08 } from './s08-partial-batch';
import { s09 } from './s09-duplicate-customer';
import { s10 } from './s10-network-flap';

export const scenarios: Scenario[] = [s01, s02, s03, s04, s05, s06, s07, s08, s09, s10];
