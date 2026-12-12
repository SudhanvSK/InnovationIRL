# Credits and Attributions

## Libraries

Versions and licenses below come directly from the pinned `package.json` files and installed `node_modules` packages (covering every library in `plan.md` section 3).

| Package | Version | License | Purpose |
|---|---|---|---|
| `@expo/vector-icons` | 15.1.1 | MIT | Material Community Icons for the mobile UI |
| `@noble/hashes` | 1.8.2 | MIT | Pure JS SHA-256 and PBKDF2 hashing in `@khata/core` |
| `@types/express` | 5.0.6 | MIT | TypeScript definitions for Express 5 |
| `@types/node` | 22.20.8 | MIT | TypeScript definitions for Node.js 22 APIs |
| `@types/react` | 19.3.3 | MIT | TypeScript definitions for React 19 |
| `eslint` | 9.39.5 | MIT | JavaScript and TypeScript linting |
| `eslint-config-expo` | 58.0.4 | MIT | Expo flat ESLint configuration |
| `expo` | 58.1.3 | MIT | Expo SDK 58 runtime and tooling |
| `expo-build-properties` | 58.0.12 | MIT | Native Android release build settings (`usesCleartextTraffic`) |
| `expo-clipboard` | 58.0.4 | MIT | Copying reminder messages to the clipboard |
| `expo-constants` | 58.0.16 | MIT | Reading Expo runtime constants |
| `expo-crypto` | 58.0.9 | MIT | Cryptographic random bytes for UUIDv7 IDs and keys |
| `expo-haptics` | 58.0.8 | MIT | Tactile feedback on button presses and wrong PINs |
| `expo-linking` | 58.0.17 | MIT | Deep-link support for Expo Router |
| `expo-local-authentication` | 58.0.3 | MIT | Fingerprint and biometric unlock |
| `expo-network` | 58.0.6 | MIT | Network connectivity status and change listener |
| `expo-router` | 58.1.0 | MIT | File-based navigation and tab layouts |
| `expo-secure-store` | 58.0.4 | MIT | Android Keystore storage for PIN hash, DB key, and device token |
| `expo-sqlite` | 58.0.19 | MIT | Synchronous on-device SQLite and SQLCipher database |
| `expo-status-bar` | 58.0.6 | MIT | Status bar styling in the mobile app |
| `express` | 5.3.0 | MIT | HTTP API and SSE server |
| `react` | 19.3.0 | MIT | React UI library |
| `react-native` | 0.88.2 | MIT | Core native Android UI primitives |
| `react-native-safe-area-context` | 5.11.1 | MIT | Safe-area insets for screen layouts |
| `react-native-screens` | 4.31.0 | MIT | Native navigation screen containers |
| `tsx` | 4.23.15 | MIT | TypeScript execution for server, CLI tools, and scripts |
| `typescript` | 6.0.3 | Apache-2.0 | Strict static typechecking across all workspaces |
| `vitest` | 4.1.12 | MIT | Unit, property, and integration test runner |
| `zod` | 4.6.7 | MIT | Runtime validation and shared op/API schemas |
| `zustand` | 5.1.0 | MIT | Lightweight UI, lock, and language state stores |

Runtime and CLI tooling from `plan.md` section 3: **Node.js 22 LTS** (built-in `node:sqlite` for server storage and Node tests), **npm workspaces** (`npm 10.9.x`), and **EAS CLI** (`28.3.0`) for Android APK builds.

## Services

- **Expo EAS Build:** Cloud Android APK builds (`in.khatasetu.app`).
- **Railway:** Persistent Docker hosting for the Express sync server and live console (`https://innovationirl-production.up.railway.app`).
- **Cloudflare quick tunnel:** HTTPS fallback tunnel (`cloudflared`) during demos on restricted Wi-Fi.
- **GitHub Actions:** Automated CI running typecheck, lint, test, and ownership checks.

## Icons

- Material Design Icons, bundled through `@expo/vector-icons`.

## Data

All seed data (25 customers, 40 products, 1,976 60-day operations, and fake `9000000001` to `9000000099` phone numbers) is completely synthetic and was made by the team (`packages/seed`). No real merchant or customer data is stored or committed anywhere.

## References

- HackIgnite 1.0 Problem Statement **PS05**: Offline-First Merchant Credit Ledger and Inventory App.
- Sandeep S. Kulkarni, Murat Demirbas, Deepak Madappa, Bharadwaj Avva, and Marcelo Leone, **"Logical Physical Clocks and Consistent Snapshots in Globally Distributed Databases"** (2014), for Hybrid Logical Clocks (HLC).

## AI Tools Disclosure

- **Claude Code (Anthropic):** Used on Track A (architecture, planning documents, core sync engine, conflict resolution, data integrity, and integration).
- **Google Antigravity:** Used on Tracks B, C, and D (backend endpoints, live console, mobile screens, UI kit, reports, seed data, scenario tests, i18n, and documentation), with free models through FreeLLMAPI and OmniRoute proxies used as backup quota.

All AI output was reviewed and tested by the team, and every team member can explain the code and architecture. Agent boundaries and commit rules are documented in [AGENTS.md](AGENTS.md).
