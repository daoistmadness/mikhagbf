# Production Smoke Test Checklist

Use this repeatable checklist to verify roster manager health, feature correctness, and domain canonicalization before and after production releases.

---

## 1. Landing & Onboarding (Anonymous Session)

- [ ] **Home/Landing Page Loads**: Navigate to `https://gbfroster.mikuy.my.id/landing`.
  - Confirm page loads instantly without console errors.
  - Verify styling (DaisyUI themes and grid diagram overlay) is correct.
- [ ] **Canonical URL Check**: Inspect the HTML source for `/landing`.
  - Confirm `<link rel="canonical" href="https://gbfroster.mikuy.my.id/landing"/>` exists.
- [ ] **Registration Flow (No Email)**: Click **Create Free Account** (`/welcome`).
  - Click **Create new account** to issue a unique 20-digit token.
  - Check the box **I have saved my token**, type matching PINs (e.g. `1234`), and click **Set PIN and continue**.
  - Confirm redirect to `/` (dashboard) occurs successfully.

---

## 2. Authentication & Session

- [ ] **Logout Flow**: On the profile page or header, trigger logout.
  - Confirm redirect back to `/landing` (or `/login`).
  - Try visiting `/` directly; verify it redirects to `/landing` or `/login?expired=1`.
- [ ] **Login Flow**: Navigate to `/login`.
  - Input your 20-digit recovery token and PIN.
  - Confirm login completes and redirects to `/`.

---

## 3. Roster & Progression Planning (Authenticated Session)

Navigate to `/profile` (the primary progression page) and perform the following updates:

- [ ] **Eternals Read & Update**:
  - Verify that the 10 Eternals are listed (Rank 10 badge shows).
  - Toggle the **Obtained** checkbox for an Eternal. Verify a status toast or saving indicator completes.
  - Check/uncheck **Revenant Wpn** and **Revenant FLB** switches. Refresh the page to verify state persists.
  - Select a transcendence level (e.g. `110 (515)`). Verify it stays selected on reload.
- [ ] **Evokers Read & Update**:
  - Verify that the 10 Evokers are listed (obtained count badge shows).
  - Toggle **Obtained**, check/uncheck **Sephira Domain**, and set **NWF Weapon** stage (0-3).
  - Refresh page to verify values remain.
- [ ] **Sandbox Zones**:
  - Expand Replicard Sandbox Zones details.
  - Toggle **Unlocked**, **Boss Cleared**, and **Host Mats** for elements. Verify updates save.
- [ ] **Proud Quests**:
  - Toggle cleared status for islands. Confirm save.

---

## 4. Import & Export Verification

- [ ] **Roster Export Schema**: Navigate to the Export page or run:
  - `GET https://gbfroster.mikuy.my.id/api/export/roster?scope=full`
  - Confirm output is a valid JSON payload.
  - Verify the schema version field is `"2.1.0"`.
  - Verify the output includes both renamed columns (`revenant_weapon`, `sephira_domain`, etc.) and their compatibility aliases (`domain_weapon`, `domain_summon`, etc.).
- [ ] **Backup Export Version**: Navigate to `/backup` and export a full database backup.
  - Verify the exported JSON file has `meta.schema_version` equal to `8`.
- [ ] **Backward-Compatible Import**: Locate or create a backup payload matching the old `schema_version` `7` (containing `domain_weapon`, `providence_key_stage`, etc.).
  - Upload it using the import interface on `/backup`.
  - Confirm the restore completes successfully.
  - Verify `/profile` loads and displays the restored values correctly on the new columns.

---

## 5. Share Links & Hostnames

- [ ] **Generate Public Roster**: On the `/profile` page under optional sharing settings, toggle public sharing **ON**.
  - Click **Copy Share Link**.
  - Confirm the URL is canonical and starts with:
    `https://gbfroster.mikuy.my.id/share/<slug>`
- [ ] **Access Public Share Link**: Open the copied link in an incognito window.
  - Confirm the page renders without requiring credentials.
  - Verify that progression indicators (Eternals/Evokers uncap numbers, etc.) load correctly.
