# dsh-ghq

ghq で管理しているリポジトリを DSH のワークスペース作成フローから扱うためのプラグインです。

## 使い方

1. サイドバーまたは新規セッションのワークスペース選択で **「ワークスペースを追加…」**（英語 UI では **Add workspace…**）を選びます。
2. 表示される **ghq リポジトリ** ダイアログで、`ghq list --full-path` が返すローカルリポジトリを検索・選択して **開く** を押します。選んだリポジトリは DSH のワークスペースとして登録されます。
3. 同じダイアログの **リポジトリをクローン** 欄に `owner/repo` や Git URL を入力し、**ghq でクローン** を押すと `ghq get` を実行します。クローン先を特定できた場合は、そのままワークスペースとして開きます。クローン中に **キャンセル** または Esc を押すと中断できます。
4. **フォルダーを参照…** から、従来のディレクトリ参照ダイアログも利用できます。

`ghq` は Host の PATH から解決され、操作は Host 上で実行されます。リポジトリの一覧とクローンは同じ処理をエージェントツール `ghq`（`action: "list" | "clone"`）からも利用できます。

## Nix

このリポジトリは flake で、`packages.<system>.default` が DSH のプラグインバンドルをビルドします。

```nix
inputs.dsh-ghq.url = "github:yqYo1/dsh-ghq";

programs.dsh.templates.web.extraPlugins = [
  inputs.dsh-ghq.packages.${pkgs.stdenv.hostPlatform.system}.default
];
```

`nix flake check` でパッケージとテストを検証できます。

## 開発

プラグインのソースは `src/` の TypeScript にあり、`lib/` へビルドして DSH に読み込ませます。

```sh
npm install
npm run build
npm test
nix flake check
```

## 制限

- `ghq` が Host にインストールされ、PATH から解決できる必要があります。
- クローンは一度に 1 件だけ実行できます。
- 対話的な認証が必要なプライベートリポジトリのクローンは失敗する場合があります（Host の stderr をエラーとして表示します）。
- ghq のルート設定は Host 環境の `ghq` に従います。
