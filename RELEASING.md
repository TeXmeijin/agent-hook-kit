# Releasing

[English](./RELEASING.md) | [日本語](./RELEASING.ja.md)

Releases use Release Please, npm Trusted Publishing, and npm staged
publishing. The repository does not store an npm publish token.

## Release flow

1. Conventional commits merged into `main` update the Release Please pull
   request.
2. Merging that pull request updates the package version and changelog, then
   creates the Git tag and GitHub Release.
3. The same workflow checks out the released commit and runs
   `npm stage publish --tag alpha` with a short-lived GitHub Actions OIDC
   credential.
4. A maintainer reviews the staged package on npmjs.com and approves it with
   two-factor authentication.

The package is not publicly available until the final npm approval.

## Commit types

- `fix:` produces a patch-level change.
- `feat:` produces a minor-level change.
- `feat!:` or a `BREAKING CHANGE` footer produces a breaking change.
- `docs:`, `test:`, `ci:`, and `chore:` do not request a release by
  themselves.

## Alpha period

`release-please-config.json` currently enables `alpha` prereleases, and the
workflow stages them with the npm `alpha` dist-tag. Moving to stable releases
requires a deliberate change to both the Release Please prerelease settings
and the workflow's npm tag.

## Required repository settings

The npm package must trust `.github/workflows/release.yml` for
`npm stage publish`. The npm account must have two-factor authentication
enabled, and token-based publishing should be disabled after the first OIDC
staging run succeeds.

GitHub Actions must be allowed to create pull requests with `GITHUB_TOKEN` so
Release Please can maintain its release pull request.
