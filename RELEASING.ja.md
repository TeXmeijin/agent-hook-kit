# リリース

[English](./RELEASING.md) | [日本語](./RELEASING.ja.md)

Release Please、npm Trusted Publishing、npm staged publishingを使います。npmのpublish tokenはrepositoryへ保存しません。

## リリースの流れ

1. Conventional Commits形式のcommitが`main`へ入ると、Release PleaseがRelease PRを更新します。
2. Release PRをmergeすると、package versionとchangelogが更新され、Git tagとGitHub Releaseが作成されます。
3. 同じworkflowがrelease対象commitをcheckoutし、GitHub Actionsの短時間だけ有効なOIDC credentialで`npm stage publish --tag alpha`を実行します。
4. Maintainerがnpmjs.comでstageされたpackageを確認し、2要素認証でApproveします。

最後のnpm承認が終わるまで、packageは公開されません。

## Commit type

- `fix:`はpatch相当の変更です。
- `feat:`はminor相当の変更です。
- `feat!:`または`BREAKING CHANGE` footerは破壊的変更です。
- `docs:`、`test:`、`ci:`、`chore:`だけではreleaseを要求しません。

## Alpha期間

現在の`release-please-config.json`は`alpha` prereleaseを有効にし、workflowもnpmの`alpha` dist-tagでstageします。Stable版へ移行するときは、Release Pleaseのprerelease設定とworkflowのnpm tagを明示的に変更します。

## 必要なrepository設定

npm packageから`.github/workflows/release.yml`へ、`npm stage publish`だけを許可するTrusted Publisher設定が必要です。npm accountでは2要素認証を有効にし、最初のOIDC staging成功後にtoken経由のpublishを無効化します。

Release PleaseがRelease PRを維持できるよう、GitHub Actionsの`GITHUB_TOKEN`によるPR作成も許可してください。
