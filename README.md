# DukaanLedger

**Offline-First Merchant Credit Ledger & Inventory App**  
HackIgnite 1.0 · Problem Statement PS05 · Mobile Application

> **Project status: Initial development / implementation in progress**

DukaanLedger is a planned Android-first mobile application for neighborhood retailers and small merchants. It aims to bring customer credit tracking (digital *khata*), sales, payments and inventory management into one application that continues to work when internet connectivity is unavailable.

The central design principle is **offline first**: essential merchant operations are saved locally on the device. When connectivity returns, queued changes are synchronized with the backend using unique transaction identifiers and server-side duplicate protection.

---

## The problem

Small merchants may rely on paper notebooks to track customer credit and daily stock changes. Paper records can be difficult to maintain, while applications that depend on a continuous internet connection may not be useful in areas with unreliable connectivity.

DukaanLedger is being developed to address this by providing:

- A digital customer credit ledger.
- Sales, cash-payment and partial-payment recording.
- Inventory-linked billing and low-stock alerts.
- Editable customer payment reminders.
- Daily and monthly financial summaries.
- Local-first operation with synchronization when connectivity returns.

## Planned technology stack

| Layer | Technology | Purpose |
|---|---|---|
| Mobile application | React Native, Expo, TypeScript | Android-first mobile interface |
| Navigation | Expo Router | Screen navigation |
| Local database | SQLite through `expo-sqlite` | Persistent offline data |
| State management | Zustand | Shared application state |
| Network detection | React Native NetInfo | Detect connectivity changes |
| API client | Axios | Backend communication |
| Form handling | React Hook Form, Zod | Forms and validation |
| Backend | Python, FastAPI | REST API and synchronization logic |
| ORM and migrations | SQLAlchemy, Alembic | Backend data model and schema migrations |
| Server database | PostgreSQL | Centralized synchronized records |
| Testing | Jest, React Native Testing Library, Pytest, HTTPX | Frontend and backend testing |

The exact package versions and Expo SDK compatibility will be selected during implementation.

## Planned architecture

```mermaid
flowchart TD
    A[React Native + Expo App] --> B[SQLite Local Database]
    B --> C[Local Outbox / Pending Changes]
    C -->|When online| D[FastAPI Backend]
    D --> E[Idempotency Checks and Conflict Handling]
    E --> F[PostgreSQL]
    F -->|Acknowledgements and Updates| B
```

The mobile application is intended to read and write essential business data locally. A persistent outbox will retain unsynchronized changes. When the device reconnects, the app will push pending changes and pull relevant server-side updates.

## Planned core features

The following items describe the project scope. They are **not claims of completion**; check them off as they are implemented and tested.

### 1. Offline local persistence

- [ ] Store customer profiles locally.
- [ ] Record credit sales, cash sales and payments offline.
- [ ] Maintain customer ledger balances.
- [ ] Store products, stock levels and inventory movements.
- [ ] Preserve records after the app is closed and restarted.

### 2. Synchronization, idempotency and conflict handling

- [ ] Queue local changes in a persistent outbox.
- [ ] Assign unique IDs and timestamps to mutations.
- [ ] Synchronize pending changes when connectivity returns.
- [ ] Prevent duplicate processing when a request is retried.
- [ ] Pull relevant server-side changes to the device.
- [ ] Detect and record conflicting edits.
- [ ] Provide a review and resolution workflow for conflicts.

### 3. Inventory-linked billing

- [ ] Create bills with one or more products.
- [ ] Support fully paid, credit and partially paid sales.
- [ ] Deduct sold quantities from stock as part of the sale transaction.
- [ ] Support manual stock adjustments with a movement history.
- [ ] Configure minimum stock thresholds and show low-stock alerts.

### 4. Payment reminders and financial summaries

- [ ] Generate editable, itemized customer payment reminders.
- [ ] Allow reminder messages to be copied or shared.
- [ ] Show daily sales, cash received, credit sales and collections.
- [ ] Show monthly financial summaries and outstanding credit.

### 5. Activity history and audit trail

- [ ] Record sales, payments and stock changes.
- [ ] Record edits, synchronization events and conflict resolutions.
- [ ] Store timestamps and relevant before-and-after values.
- [ ] Make activity history available offline and after synchronization.

## Planned enhancements

These are optional extensions to be considered after the mandatory features are working reliably:

- Kannada or Hindi voice-assisted transaction entry, with user confirmation before saving.
- An outstanding-payment dashboard grouped by age of debt.
- Barcode scanning for product lookup during billing.
- Simulated UPI payment request links in customer reminders.
- Suggested stock-replenishment lists.
- Shareable customer statements and digital receipts.

Any payment flow in the hackathon demonstration will be simulated; the project does not require a live payment gateway.

## Data integrity principles

Financial and inventory correctness are core requirements of this project. The implementation is intended to follow these principles:

- Save essential transactions locally before attempting network communication.
- Use database transactions for operations that update a sale, payment, ledger and inventory together.
- Represent money as integer paise rather than floating-point values.
- Treat financial ledger entries as immutable; use adjustment or reversal entries for corrections.
- Use unique mutation IDs and server-side uniqueness constraints to protect against duplicate processing.
- Record stock changes as inventory movements rather than silently replacing stock values.
- Keep an audit trail for important business and synchronization operations.

## Development setup

The intended development environment is Windows 11 with the project workspace on a local development drive. The repository itself should remain portable so other contributors can clone it to their own machines.

### Prerequisites

The following tools are expected to be needed during development:

- Node.js and npm.
- Python.
- Android SDK / Android tooling, or a compatible Expo development environment.
- PostgreSQL.
- Git.

Exact installation steps, environment variables, database configuration and run commands will be documented after the initial application and backend scaffolds are created and verified.

### Repository layout (planned)

```text
DukaanLedger/
├── mobile-app/       # React Native + Expo application
├── backend/          # FastAPI application
├── database/         # Database scripts and related assets
├── documentation/    # Architecture, setup and implementation notes
├── tests/            # Integration and synchronization test resources
├── sample-data/      # Fictional seed data for demonstrations
├── scripts/          # Development and setup scripts
├── .gitignore
└── README.md
```

The repository structure may evolve as implementation progresses.

## Validation and demonstration plan

The application will be tested against scenarios such as:

1. Enable airplane mode and add a customer, record a sale and record a payment.
2. Close and reopen the app while still offline; verify that the data remains available.
3. Record a sale and verify that the customer's balance and product stock are updated correctly.
4. Restore connectivity and verify that pending transactions synchronize.
5. Replay the same mutation and verify that the backend does not create a duplicate.
6. Introduce competing edits and verify that conflicts are detected and can be reviewed.
7. Verify that the activity history records business operations and synchronization events.
8. Verify daily and monthly summaries against the underlying transactions.

Test results will be documented only after the corresponding tests have actually been run.

## Security and privacy

- Use fictional data in screenshots, demos and seed records.
- Do not commit `.env` files, credentials, tokens, private keys or real customer information.
- Keep secrets in local environment configuration and provide safe example configuration files where needed.
- Enforce store-level data separation in backend access rules.
- Protect locally stored authentication credentials using platform-appropriate secure storage.

## Current status

This repository README records the proposed scope and architecture at the start of implementation. The feature checklist, setup instructions, screenshots and test results will be updated as the application is built and verified.

## Acknowledgement

Developed for **HackIgnite 1.0 – PS05: Offline-First Merchant Credit Ledger & Inventory App**.
