BRICS Health Digital Twin (MVN-Core)

A full-stack, real-time healthcare operations, emergency dispatch, and cross-border identity verification platform built with Node.js, Express, Socket.IO, and Tailwind CSS. Designed to monitor regional health centre capacity, clinical triage metrics, ambulance dispatches, and multi-language emergency communications across BRICS nations.

Dashboard & Frontend Features

• Real-Time Operations Dashboard (Overview): Live monitoring of regional health centres, bed/medicine capacity statuses, and one-click emergency ambulance dispatch requests via WebSockets (Socket.IO).
• Clinical & Triage Monitoring: Summary cards for patient vitals, ICU/ward occupancy gauges, and triage status indicators (Critical, Stable, Recovering).# BRICS Health Digital Twin (`MVN-Core`)

A full-stack, real-time healthcare operations, emergency dispatch, and cross-border identity verification platform built with **Node.js**, **Express**, **Socket.IO**, and **Tailwind CSS**. Designed to monitor regional health centre capacity, clinical triage metrics, ambulance dispatches, and multi-language emergency communications across BRICS nations.

---

## Dashboard & Frontend Features

- **Real-Time Operations Dashboard (Overview):** Live monitoring of regional health centres, bed/medicine capacity statuses, and one-click emergency ambulance dispatch requests via WebSockets (**Socket.IO**).
- **Clinical & Triage Monitoring:** Summary cards for patient vitals, ICU/ward occupancy gauges, and triage status indicators (`Critical`, `Stable`, `Recovering`).
- **Regional Health Analytics (Reports):** Structured views for regional capacity reviews, ambulance response metrics, and population health snapshots.
- **Live System & Dispatch Logs:** Searchable activity feed tracking facility telemetry updates, ambulance assignments, and capacity alerts.
- **Emergency Call & Consultation Transcripts:** Interactive transcript viewer with speaker tags, call filters, and multi-language consultation records.
- **Multi-Language Support (i18n):** Dynamic client-side localization (`public/locales/` & `public/config/languages.json`) supporting **English**, **Hindi**, **Telugu**, and additional BRICS/regional locales.

---

## Tech Stack

- **Frontend:** HTML5, Tailwind CSS, Vanilla JavaScript, Lucide Icons
- **Backend & Real-Time Engine:** Node.js, Express.js, Socket.IO
- **Verification & Security:** Standalone Mock Verifier (`mock_verifier.js`), JWT authentication, and HMAC-SHA256 request signing

---

## Getting Started (Run Locally)

### 1. Clone & Install
```bash
git clone https://github.com
cd MVN-Core
npm install
```

### 2. Run End-to-End Demo with Mock Verifier
1. **Start the mock verifier (opens port 4000):**
   ```bash
   npm run start:mock-verifier
   ```
2. **Start the main server in a second terminal:**
   ```bash
   npm start
   ```
3. **Open the dashboard:** Visit `http://localhost:3000` in your browser. Use the Admin UI to log in and test the end-to-end verification flow (`http://localhost:4000` defaults to issuing demo tokens and JWTs).

---

## Backend Architecture & Notes

- **Real-Time & In-Memory State:** Creates an Express + Socket.IO backend serving the multi-view single-page frontend in `public/` with endpoints for listing health centres, requesting ambulances, and pushing live telemetry updates.
- **Internationalization (`i18n`):** Translations live in `public/locales/` and supported language configurations are listed in `public/config/languages.json`.
- **Supplier Order Webhooks:** The server attempts to `POST` order payloads to supplier webhooks configured in `data/suppliers.json` and records supplier responses in `data/db.json` under `orders.supplierResults`.
- **National ID Verification:** Mock per-country connectors live under `data/connectors/` for development and testing.

---

## National ID Verification Integration Guidance

- **India:** Use UIDAI Aadhaar authentication APIs or approved authentication service providers. Implement server-side secure channels; do not send raw Aadhaar numbers to clients. Use OTP or e-KYC flows where allowed and comply with local privacy laws.
- **Brazil:** Integrate with CPF validation services or government registries where available; use secure service accounts and signed requests.
- **China:** Integrate with local identity verification providers and follow national regulations on identity data.
- **Russia & South Africa:** Use their respective government or approved commercial identity verification APIs.

### Security & Compliance Rules (All Countries)
- Keep verification strictly server-side and never expose raw national ID APIs to end-users.
- Enforce HTTPS, mutual TLS, or OAuth where supported.
- Store only hashed or tokenized identifiers whenever possible; prefer short-lived verification tokens.
- Log verification attempts for auditability while redacting personal identifiers in logs.
- Store API keys (`JWT_SECRET`, supplier secrets, connector credentials) in a secrets manager or environment variables—never commit secrets to the repository.

---

## Connector Template & Usage

A reusable connector template is included at `data/connectors/template.js` alongside an HTTP helper at `data/connectors/httpClient.js` providing:
- `postJson(url, payload, {hmacSecret, bearerToken})` — posts JSON with optional HMAC signature and bearer token.
- `fetchWithRetries` — retry/backoff wrapper for external API resilience.
- `signHmac(body, secret)` — generates an HMAC-SHA256 signature for the `x-signature` header.

**To add a country connector:** Copy `data/connectors/template.js` to `data/connectors/<country>.js` and implement `obtainToken()` and `verify()` for that country's official API using the HTTP helper.

---

## Roadmap & Upcoming Improvements

- [ ] Integrate **Nebius AI** for automated emergency call summarization and real-time symptom translation.
- [ ] Integrate **Tavily Search API** to pull live regional public health alerts and clinical guidelines.
- [ ] Connect frontend dispatch and clinical forms to persistent database updates.
- [ ] Deploy live demo instance on Render or Railway.

---

## Author

**Neha** — 1st-Year B.Tech IT Student, IGDTUW  
[GitHub Profile](https://github.com)

• Regional Health Analytics (Reports): Structured views for regional capacity reviews, ambulance response metrics, and population health snapshots.
• Live System & Dispatch Logs: Searchable activity feed tracking facility telemetry updates, ambulance assignments, and capacity alerts.
• Emergency Call & Consultation Transcripts: Interactive transcript viewer with speaker tags, call filters, and multi-language consultation records.
• Multi-Language Support (i18n): Dynamic client-side localization (public/locales/ & public/config/languages.json) supporting English, Hindi, Telugu, and additional BRICS/regional locales.

Tech Stack

• Frontend: HTML5, Tailwind CSS, Vanilla JavaScript, Lucide Icons
• Backend & Real-Time Engine: Node.js, Express.js, Socket.IO
• Verification & Security: Standalone Mock Verifier (mock_verifier.js), JWT authentication, and HMAC-SHA256 request signing

Getting Started (Run Locally)


1. Clone & Install

bash
git clone https://github.com/nehachhoker0001/MVN-Core.git
cd MVN-Core
npm install
Use code with caution.

2. Run End-to-End Demo with Mock Verifier

1. Start the mock verifier (opens port 4000):bash
npm run start:mock-verifier
Use code with caution.
2. Start the main server in a second terminal:bash
npm start
Use code with caution.
3. Open the dashboard: Visit http://localhost:3000 in your browser. Use the Admin UI to log in and test the end-to-end verification flow (http://localhost:4000 defaults to issuing demo tokens and JWTs).

Backend Architecture & Notes

• Real-Time & In-Memory State: Creates an Express + Socket.IO backend serving the multi-view single-page frontend in public/ with endpoints for listing health centres, requesting ambulances, and pushing live telemetry updates. (Intended to be backed by a persistent database and live national-ID/license validation for production.)
• Internationalization (i18n): Translations live in public/locales/ and supported language configurations are listed in public/config/languages.json.
• Supplier Order Webhooks: The server attempts to POST order payloads to supplier webhooks configured in data/suppliers.json (currently placeholder URLs) and records supplier responses in data/db.json under orders[].supplierResults.
• National ID Verification: Mock per-country connectors live under data/connectors/ for development and testing.

National ID Verification Integration Guidance

• India: Use UIDAI Aadhaar authentication APIs or approved authentication service providers. Implement server-side secure channels; do not send raw Aadhaar numbers to clients. Use OTP or e-KYC flows where allowed and comply with local privacy laws.
• Brazil: Integrate with CPF validation services or government registries where available; use secure service accounts and signed requests.
• China: Integrate with local identity verification providers and follow national regulations on identity data.
• Russia & South Africa: Use their respective government or approved commercial identity verification APIs.

Security & Compliance Rules (All Countries)

• Keep verification strictly server-side and never expose raw national ID APIs to end-users.
• Enforce HTTPS, mutual TLS, or OAuth where supported.
• Store only hashed or tokenized identifiers whenever possible; prefer short-lived verification tokens.
• Log verification attempts for auditability while redacting personal identifiers in logs.
• Store API keys (JWT_SECRET, supplier secrets, connector credentials) in a secrets manager or environment variables—never commit secrets to the repository.

Connector Template & Usage

A reusable connector template is included at data/connectors/template.js alongside an HTTP helper at data/connectors/httpClient.js providing:
• postJson(url, payload, {hmacSecret, bearerToken}) — posts JSON with optional HMAC signature and bearer token.
• fetchWithRetries — retry/backoff wrapper for external API resilience.
• signHmac(body, secret) — generates an HMAC-SHA256 signature for the x-signature header.
To add a country connector: Copy data/connectors/template.js to data/connectors/<country>.js and implement obtainToken() and verify() for that country's official API using the HTTP helper.

Roadmap & Upcoming Improvements

• [ ] Integrate Nebius AI for automated emergency call summarization and real-time symptom translation.
• [ ] Integrate Tavily Search API to pull live regional public health alerts and clinical guidelines.
• [ ] Connect frontend dispatch and clinical forms to persistent database updates.
• [ ] Deploy live demo instance on Render or Railway.

Author

Neha — 1st-Year B.Tech IT Student, IGDTUW
GitHub Profile
