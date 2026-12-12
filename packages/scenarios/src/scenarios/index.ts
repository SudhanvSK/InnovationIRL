// Registered scenarios, sorted by id. A6 added S05 and S07 (the golden examples); Track D adds the rest (D11):
// import the new file's export and put it in the array in id order.
import type { Scenario } from '../harness/types';
import { s05 } from './s05-stale-adjustment';
import { s07 } from './s07-lost-ack';

export const scenarios: Scenario[] = [s05, s07];
