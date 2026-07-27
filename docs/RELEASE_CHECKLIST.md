# Release checklist

This checklist applies to `v0.1.0` and later releases. A release must not be tagged while a required
item is failing.

## Identity and scope

- [ ] Confirm the intended repository is `KanadeK/dependency-weather-map`.
- [ ] Confirm the default branch is `main`.
- [ ] Confirm `git status --short` is empty.
- [ ] Confirm no unrelated local repository was modified.
- [ ] Confirm every commit author and committer is the authenticated GitHub user.
- [ ] Confirm no commit contains a `Co-authored-by` trailer.

Commands:

```bash
git status --short
git log --format="%h %an <%ae> | %cn <%ce> | %s"
git log --format="%an <%ae>" | sort -u
git log --format="%B" | grep -i "Co-authored-by"
```

## Version and documentation

- [ ] `package.json` is `0.1.0`.
- [ ] `src/core/version.ts` is `0.1.0`.
- [ ] CycloneDX tool metadata is `0.1.0`.
- [ ] `CHANGELOG.md` contains a dated `0.1.0` section.
- [ ] English and Chinese README files describe the same released capability.
- [ ] README commands work from a clean checkout.
- [ ] Screenshots were regenerated from the current application.
- [ ] `docs/BENCHMARK.md` identifies its machine and measured graph sizes.
- [ ] Known limits and privacy boundaries are explicit.

## Quality gates

- [ ] Clean install succeeds.
- [ ] Formatting succeeds.
- [ ] Lint succeeds with zero warnings.
- [ ] Type checking succeeds in strict mode.
- [ ] Unit and integration tests succeed.
- [ ] Coverage thresholds succeed.
- [ ] Chromium E2E succeeds.
- [ ] Production build succeeds.
- [ ] Demo generation succeeds.
- [ ] Performance probes complete without page errors.

Commands:

```bash
npm ci
npm run format
npm run lint
npm run typecheck
npm run test:coverage
npm run test:e2e
npm run build
npm run demo:capture
npm run benchmark
npm run benchmark:web
```

Required coverage:

- core line coverage at least 80%;
- critical domain modules near or above 90%;
- current v0.1.0 target: 95.77% core line coverage.

## Security and privacy

- [ ] `npm run audit:dependencies` succeeds against the npm security endpoint.
- [ ] Secret scanning succeeds.
- [ ] No `.env`, token, cookie, private key, or real personal data is tracked.
- [ ] Browser E2E confirms no external request during local analysis.
- [ ] Online adapter tests use the deterministic loopback fixture server.
- [ ] Token-retention and URL-sanitization tests succeed.
- [ ] HTML report input remains escaped.
- [ ] Pages contains synthetic fixtures only.
- [ ] GitHub Actions use minimum permissions.

Search:

```bash
npm run scan:release
```

The scanner checks tracked and unignored files for credential shapes, private-key headers, committed
environment files, and unfinished markers without printing possible secret values.

## Packaging

- [ ] Web static archive exists in `dist-release/`.
- [ ] Node CLI npm tarball exists in `dist-release/`.
- [ ] Artifact names include project slug and version.
- [ ] `SHA256SUMS.txt` includes every release asset except itself.
- [ ] Web archive extracts in a clean temporary directory.
- [ ] Extracted Web archive serves and passes a runtime smoke check.
- [ ] CLI tarball installs in a clean temporary project.
- [ ] Installed CLI prints `0.1.0`.
- [ ] Installed CLI analyzes a committed sample and writes all four outputs.
- [ ] No archive contains `.env`, caches, coverage, test results, or user data.

Commands:

```bash
npm run package
npm run package:verify
```

## Local release gate

- [ ] `make verify` succeeds, or its documented npm equivalent succeeds when Make is unavailable.
- [ ] `make demo` creates a human-reviewable real report from committed fixtures.
- [ ] `make package` creates and verifies release artifacts.
- [ ] `make release-check` validates cleanliness, versions, changelog, artifacts, tests, secrets,
      empty markers, and authors.

Windows environments without Make must run the matching npm scripts directly. The release report
must state that Make was unavailable and provide the npm evidence.

## GitHub pre-tag

- [ ] Public repository exists and points to the intended local repository.
- [ ] Repository description and topics are correct.
- [ ] `main` is pushed.
- [ ] CI workflow is green.
- [ ] Security workflow is green.
- [ ] Pages workflow is green.
- [ ] Pages URL loads and the synthetic Version storm scenario shows risk 54.8.
- [ ] Remote author and contributor views contain only the expected user.

Commands:

```bash
gh run list --branch main --limit 10
gh api repos/KanadeK/dependency-weather-map/contributors
git ls-remote origin refs/heads/main
```

## Tag and release

- [ ] Create an annotated `v0.1.0` tag only after every pre-tag gate is green.
- [ ] Push the tag.
- [ ] Wait for the tag-triggered release workflow.
- [ ] Publish a non-draft, non-prerelease GitHub Release.
- [ ] Upload every file from `dist-release/`.
- [ ] Verify Release asset sizes and SHA-256 hashes after download.
- [ ] Confirm `main` and `v0.1.0` point to the expected commits.

Commands:

```bash
git tag -a v0.1.0 -m "Release v0.1.0"
git push origin v0.1.0
gh release view v0.1.0 --json tagName,isDraft,isPrerelease,url,assets
git ls-remote origin refs/heads/main refs/tags/v0.1.0 refs/tags/v0.1.0^{}
```

## Final delivery evidence

Record:

1. repository URL;
2. Pages URL;
3. Release URL;
4. main SHA;
5. annotated tag object and peeled commit SHA;
6. implemented capabilities;
7. test counts, coverage, and full acceptance results;
8. CI and security run URLs;
9. asset names, sizes, and SHA-256 hashes;
10. author and committer audit;
11. differentiation summary; and
12. known limits and next milestone.
