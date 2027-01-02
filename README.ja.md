# uxml-preview

*[English](https://github.com/ReuHomi/uxml-preview/blob/main/README.md) · [한국어](https://github.com/ReuHomi/uxml-preview/blob/main/README.ko.md) · 日本語 · [简体中文](https://github.com/ReuHomi/uxml-preview/blob/main/README.zh-CN.md)*

**Unity UI Toolkit の UXML/USS を、Unity エディタなしでブラウザ上に描画します。レイアウトには
UI Toolkit 自身が使用する Yoga エンジンを採用し、描画結果は実際の Unity と突き合わせて検証しています。**

![uxml-preview 0.9.0：左に UXML・USS で書いた設定画面、右にブラウザで描画した結果](https://raw.githubusercontent.com/ReuHomi/uxml-preview/main/docs/media/promo-0.9.0.gif)

[![プレイグラウンド画面：上部にプレビュー画面、下部に各警告の理由と Unity 側の実際の挙動を表示](https://raw.githubusercontent.com/ReuHomi/uxml-preview/main/docs/media/playground.png)](https://reuhomi.github.io/uxml-preview/)

### ▶ [プレイグラウンドを開く](https://reuhomi.github.io/uxml-preview/)

手元の `.uxml` と `.uss` を貼り付けるか、サンプルを開いて試せます。ファイルはどこにも
アップロードされず、すべてページ内で動作します。

[![CI](https://github.com/ReuHomi/uxml-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/ReuHomi/uxml-preview/actions/workflows/ci.yml)
[![Pages](https://github.com/ReuHomi/uxml-preview/actions/workflows/pages.yml/badge.svg)](https://github.com/ReuHomi/uxml-preview/actions/workflows/pages.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/ReuHomi/uxml-preview/blob/main/LICENSE)

**0.9.0 の新機能：** 基準バージョンが Unity 6.7 になりました。`gap`、`linear-gradient()`、`radial-gradient()`、`box-shadow`、`z-index` を Unity 6000.7.0f1 で測定したとおりに描画し、テンプレートのスロットと `content-container` を Unity と同じ位置に配置します。オプションのエントリ `uxml-preview/svg` は、静的 SVG を画像として使う前に検査します。[変更履歴 →](https://github.com/ReuHomi/uxml-preview/blob/main/CHANGELOG.md)

## 検証方法

- **座標・ランタイムテーマ（既定）：** 完成画面3件を含む42個のレイアウトケースにおいて、要素の座標値 1121 / 1148 が実際の Unity 6.7 ランタイムパネル（6000.7.0f1、PanelSettings + UIDocument、Play モード）と 0.5px 以内で一致しています。残る27個はすべて名前を付けて記録しています。Unity 6.3 は別の回帰検査として扱い、合算しません。[測定方法 →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#unity-67-runtime-panel-090)
- **座標・エディターテーマ：** 完成画面3件（インベントリ、描画する15種のコントロールをすべて使った設定画面の英語版・韓国語版）を含む42個のレイアウトケースにおいて、要素の座標値 1122 / 1148 が Unity 6000.0.40f1 と一致しています。[すべての差異とその内訳 →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md) 同じケースを Unity 6.3（6000.3.25f1）で再ダンプしたところ、同日に取得した 6000.0.40f1 のダンプとすべての配置が一致しました。[6.3 での再測定 →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#unity-63-lts-re-measurement-2026-10-15)
- **テキスト、ランタイムテーマ（既定）：** 実際のブラウザで描画し、実際の Unity ランタイムパネル（6000.0.40f1 と 6000.3.25f1、プローブごとに別の Unity プロセス）と Label 単位で比較しました。行数 92 / 92、高さ 84 / 92、幅 92 / 92（誤差 1px または 1% 以内）、ボックス境界での改行ケース 159 / 159。高さが異なるケースはすべて、ハングルを含まない欧文フォント Inter で韓国語、または韓国語と欧文が混在するテキストを指定したものです。Unity はこれをフォールバックフォントで描画しますが、本プレビューではまさにその状況を警告として通知します。[ランタイムのテキストセット →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#runtime-panel-separate-set-measured-2026-10-19--item-t) これらのテキストの数値は、6.7 が基準になる前に測定したものです。6.7 のランタイムでは既定のテキストが Advanced と Arial になります。この既定値は 6000.7.0f1 のダンプに基づいていますが、テキストセット全体はまだ 6.7 で再測定していません。
- **テキスト、エディターテーマ：** 同じ 92 個の Label を Unity 6000.3.25f1 のエディターと比較 — 92 / 92、84 / 92、92 / 92、改行ケース 157 / 159（残る 2 件：中国語 1 ケースでのエディターの禁則処理と、ボックス境界での 1px の自然幅の差）。[テキスト検証セット →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#text-cohort-separate-set-measured-2026-10-16)
- **測定条件：** 座標の数値は、テキストサイズを与えたときのレイアウトを測っています（ハーネスはテキストを固定関数で測り、テキスト計測はテキストの数値が別に測ります）。テキストの数値は Unity と同じフォントファイルを渡した条件での値です。フォントを渡さない場合はブラウザーの既定フォントで測るため、文字幅が数 px 異なり、複数行のテキストでは行数が変わることがあります。[条件 →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md)
- **Unity バージョン：** 基準は Unity 6.7（6000.7.0f1）です。USS プロパティかどうかは Unity 6.7 公式のプロパティ一覧（127 個）で判定し、各プロパティに導入されたバージョンを付けています。Unity 6.3 LTS は別の回帰検査として残しています。[サポート範囲 →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/supported.en.md)
- **一致しない箇所は見過ごさず、警告として報告します。** 未サポートのコントロール・プロパティ・値は、その理由とともに（測定済みの場合は Unity 側が代わりにどう振る舞うかも含めて）警告として返されます。[警告について →](https://github.com/ReuHomi/uxml-preview/blob/main/docs/api.en.md#warnings)

## 3つの使い方

| 用途 | 推奨ツール |
|---|---|
| **画面をデザインする** | ブラウザ上の[プレイグラウンド](https://reuhomi.github.io/uxml-preview/)、[UXML Preview for VS Code](https://github.com/ReuHomi/vscode-uxml-preview)、または [UXML Preview for DSH](https://github.com/ReuHomi/dsh-uxml-preview) |
| **AI エージェントに UI を書かせる** | [uxml-author](https://github.com/ReuHomi/uxml-author) — UXML/USS を記述し、本ライブラリで描画・結果確認まで行ってから出力するスキル |
| **ツールを開発する** | 本ライブラリ：`npm install uxml-preview`、詳細は [API ドキュメント](https://github.com/ReuHomi/uxml-preview/blob/main/docs/api.en.md) |

## インストール

```bash
npm install uxml-preview
```

ツール類には Node 22 以降が必要です。描画には DOM 環境（ブラウザ、またはテスト環境では
happy-dom / jsdom）が必要です。

```ts
import { loadLayoutEngine, parse, render, serialize } from 'uxml-preview';

await loadLayoutEngine();                 // Yoga は WebAssembly のため、最初に1回読み込む

const doc = parse(uxmlText, ussText);     // テキスト → モデル
const view = render(doc, container, {     // モデル → 画面
  size: { width: 1280, height: 720 },     // ウィンドウではなくパネルのサイズ
  resolveAsset: (path, form) => myAssetUrl(path, form),  // project://… → URL（なければ null）
});

for (const w of view.warnings) console.log(w.reason ?? w.kind, w.message);

view.dispose();                           // Yoga ノードはガベージコレクションされないため明示的に解放
const { uxml, uss } = serialize(doc);     // 未編集なら入力とバイト単位で一致
```

Node では `uxml-preview/unity-project` エントリが Unity のファイルを読み取ります。Text Core のフォントアセットから
そのフォントの FaceInfo、つまり Unity の行の高さが得られます（0.8.0）。

```ts
import { readFile } from 'node:fs/promises';
import { readFontAsset } from 'uxml-preview/unity-project';

const asset = readFontAsset(await readFile('Assets/Fonts/Inter-Regular SDF.asset', 'utf8'));
// { format, sourceFontGuid, faceInfo } または { unrecognized, seen } — 例外は投げない
const font = 'faceInfo' in asset ? { family: 'Inter', faceInfo: asset.faceInfo } : null;
render(doc, container, { size, resolveFont: () => font });
```

## ドキュメント

- [USS は CSS ではない](https://github.com/ReuHomi/uxml-preview/blob/main/docs/uss-vs-css.md)（英語） — CSS から移植したスタイルシートが意図通りにならない違いを実例付きで解説
- [サポート範囲](https://github.com/ReuHomi/uxml-preview/blob/main/docs/supported.en.md)（英語） — コントロール、プロパティ、ステート、バージョン、およびそれぞれの検証範囲
- [精度](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md)（英語） — すべての数値、測定方法、既知の差異一覧
- [API](https://github.com/ReuHomi/uxml-preview/blob/main/docs/api.en.md)（英語） — `parse`、`render`、`serialize`、各種フック、警告、`classifyVisibility`、Unity フォントアセットを読む `readFontAsset`、静的 SVG 画像を検査する `prepareSvg`
- [アーキテクチャ](https://github.com/ReuHomi/uxml-preview/blob/main/docs/architecture.md)（韓国語） — モジュール境界・エントリポイント・描画パイプライン
- [ドキュメント索引](https://github.com/ReuHomi/uxml-preview/blob/main/docs/README.md)（韓国語） — 最新ガイド・設計文書・過去記録の一覧
- [変更履歴](https://github.com/ReuHomi/uxml-preview/blob/main/CHANGELOG.md)（英語）
- [目視比較](https://github.com/ReuHomi/uxml-preview/blob/main/docs/visual-check.md)（韓国語） — 色や質感を Unity と並べて比較した単発の検証記録（2026-08）

## 開発

```bash
pnpm install
pnpm dev            # プレイグラウンドを起動
pnpm test           # ブラウザや Unity なしで動作する全テスト
pnpm test:text      # テキスト検証セット（実際の Chromium 上で実行、docs/accuracy.en.md 参照）
pnpm build
```

Unity 側のリファレンス値を再生成するには Unity のインストールが必要です。手順は
[精度ドキュメント](https://github.com/ReuHomi/uxml-preview/blob/main/docs/accuracy.en.md#producing-the-ground-truth)にあります。

## ライセンス

Apache-2.0
