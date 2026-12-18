# G0.5 `/api/browse` Security Implementation Plan

> **For agentic workers:** Use the executing-plans workflow and complete each checkbox in order.

**Goal:** Restrict `/api/browse` to authenticated admins and configured filesystem roots without using GUI dialogs.

**Architecture:** Keep endpoint behavior in the legacy server and isolate safe root/path handling in the folder browsing helper. Resolve both configured roots and requested paths before access, rejecting traversal and any resolved path outside the selected root.

**Tech Stack:** Existing Python server, pytest, standard-library filesystem/path APIs.

**Spec:** `docs/ROADMAP.md` — Bước 0.5; `docs/PLATFORM_REQUIREMENTS.md:45-47`.

## Global Constraints

- Preserve Track A behavior except the explicitly scoped `/api/browse` security and headless fix.
- Require authenticated admin access; do not weaken checks to satisfy tests.
- Configure allowed roots through `BRYCEN_BPO3D_BROWSE_ROOTS`; empty/unset configuration fails closed.
- Do not write secrets, commit, remove source data, or run destructive commands.
- Record the security rationale in `docs/NOTES.md` and concise verification in `docs/PROGRESS.md`.

## Review Focus

- Authentication/authorization: anonymous and non-admin callers must not browse; only admin succeeds.
- Traversal: reject `..` segments even if normalization could appear to land inside root.
- Symlink: reject symlinks resolving outside the configured root.
- Cross-platform input: reject Windows absolute/drive paths on Linux unless they resolve as an allowed in-root path.
- Malformed/oversized path: reject unusual characters and very long names safely without traceback.

---

### Task 1: Test browse authorization and path boundaries

**Files:**
- Create: `tests/test_g0_5_browse.py`
- Test fixture: `tests/fixtures/server.py`

- [ ] Add authenticated admin/non-admin request helpers using existing fixture patterns.
- [ ] Assert anonymous and non-admin requests are rejected and admin can browse an allowed root.
- [ ] Add traversal (`../`), outside absolute path, Linux-hosted Windows path and very long path cases.
- [ ] Add symlink escape test, skipping only when the platform cannot create symlinks.
- [ ] Run focused tests and confirm failures against current behavior.

### Task 2: Implement confined directory browsing

**Files:**
- Modify: `app/folder_picker.py`
- Modify: `app/server.py`
- Modify: `.env.example` and `docker-compose.yml` only if required to document/pass through the new variable.

- [ ] Parse `BRYCEN_BPO3D_BROWSE_ROOTS` as platform path-separator-delimited roots; resolve and validate roots once for each browse request.
- [ ] Validate input type, non-empty path rules, maximum reasonable path length, and disallowed control/invalid characters.
- [ ] Reject explicit parent traversal and Windows drive/UNC absolute forms on non-Windows hosts.
- [ ] Resolve the candidate and verify containment under an allowed resolved root before listing; handle resolution/permission errors as safe API errors.
- [ ] Require `require_auth` and admin identity (`is_superuser` or global role `admin`) before either browse method performs filesystem access.
- [ ] Remove `/api/browse` dependence on `choose_folder()`; preserve the intended browser-path entry/listing flow.
- [ ] Re-run focused tests and the existing public-route tests.

### Task 3: Record rationale and verify requested gates

**Files:**
- Modify: `docs/NOTES.md`
- Modify: `docs/PROGRESS.md`

- [ ] Document the security rationale and changed code/test references as `file:line`, without secrets.
- [ ] Update progress briefly with implementation, test results, UI gate status, and remaining blockers.
- [ ] Run `pytest tests/ -q`.
- [ ] Run the UI gate; report any authentication/environment blocker without changing security checks.
- [ ] Print `git diff --stat`; do not commit.
