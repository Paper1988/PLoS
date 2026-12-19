# PLōS

**Paper Learning Operating System · Learning in balance.**

PLōS 是一套以本機儲存為主的個人學習系統。從今天要讀的科目開始，安排專注與休息、複習記憶卡，再回顧一週的學習紀錄。使用時不需要帳號。

[下載已發布版本](https://github.com/Paper1988/PLoS/releases/latest) · [查看所有版本](https://github.com/Paper1988/PLoS/releases)

## 安裝與版本

在 Apple Silicon Mac 下載對應的 `.dmg`，開啟後把 PLOS 拖到「應用程式」。請先閱讀該版本的簽章與公證說明。若有附上 `SHA256SUMS.txt`，可將它與安裝檔放在同一目錄，執行 `shasum -a 256 -c SHA256SUMS.txt` 核對檔案。

**v0.3.0** 改用 SQLite 儲存桌面資料。從舊版升級前，建議先匯出一份 `.plos` 備份，再從選單列選擇 **Quit PLōS** 完整退出舊版。

### 桌面版更新

v0.2.1 及更早版本需要先手動安裝一次含更新器的版本。從 v0.3.0 起，Apple Silicon Mac 預設在啟動後和每隔六小時向 GitHub Releases 檢查更新。可到 **Settings → Updates** 手動檢查，或分別關閉自動檢查、背景下載和退出時安裝。檢查更新不會上傳學習資料。沒有網路時仍可照常學習。

側邊欄顯示 **Update ready** 後，可選 **Restart to update**，或在下次完整退出時安裝。關閉主視窗只會隱藏程式。專注或休息正在倒數或暫停時，更新器都不會安裝或重啟。若此時自行退出，程式會正常儲存並退出，略過這次安裝。暫存下載檔只供當次執行使用。

安裝前會等待寫入完成，驗證更新簽章與版本，並在資料夾中建立及檢查 `pre-update-原版本.db`。若備份失敗，安裝會停止。這是未加密的 SQLite 快照，無法用 Local backup 直接匯入。若更新後無法開啟資料，先完整退出並複製整個資料夾留存。使用相容的原版本時，將現有 `plos.db` 和同名的 journal、wal、shm 附檔移到別處，再複製快照為 `plos.db` 後開啟。快照不包含更新之後的變更。

## 第一次使用

1. 在 **Subjects** 新增科目，設定每日目標分鐘數，也可以加入複習卡。
2. 在 **Planner** 選擇日期、時間和總長度，依需要採用建議的專注與休息分段。
3. 在 **Today** 從排程開始專注，或在 **Focus** 選擇科目直接開始。完成整個排程後，Today 會自動標示完成。
4. 預設一輪有四段 50 分鐘專注，中間穿插三段 10 分鐘休息。預設每段結束後手動繼續。從 v0.2.1 起，在 **Settings → Automatically start the next session** 勾選並儲存，即可讓專注與休息自動接續，整輪完成後停止。可在 **Settings** 調整下一輪的時長、次數及提示音。
5. 回到 **Today** 複習到期卡片，依記憶程度安排下次複習。在 **Insights** 比較 7 天或 30 天的專注時間，點選日期查看科目分布。

## 複習卡

在 **Reviews** 或 **Subjects** 按 **Add card**，選科目並輸入題目和答案。點選卡片可翻到背面查看答案，再點一次即可翻回。瀏覽卡片不會改變複習排程。編輯只會改變題目與答案，保留下次複習日期與間隔，刪除前會再次確認。

**Reviews** 可依科目、題目或答案搜尋。All、Due 和 Upcoming 用來篩選下方清單。上方七日圖表依照科目和搜尋條件統計，逾期卡片併入今天。

在 **Today** 或 **Reviews** 按 **Start review**，從最早到期的卡片開始。按空白鍵顯示答案，再按 1（Forgot）、2（Remembered）或 3（Easy）評分。每次評分會立即儲存並安排下次複習。按 Esc 可提前結束，尚未評分的卡片會保留在待複習清單。

### 從 CSV 建立卡片

在 **Reviews** 或 **Subjects** 選 **Import CSV**，選擇要加入的科目和 UTF-8 CSV 檔案（上限 2 MB）。可參考 [CSV 範本](./review-cards.csv)。

第一欄為題目、第二欄為答案，標題列可省略。也支援 `question,answer`、`front,back` 和 `題目,答案` 等標題。含有逗號或換行的內容請用雙引號包住，欄位內的雙引號要寫兩次。

匯入前會預覽前 20 張新卡。缺漏資料、欄數不符或同科目內題目與答案都相同的卡片會略過。確認後，新卡會在今天到期，既有卡片與複習進度保持不變。

## 桌面計時器

| 操作 | 使用方式 |
| --- | --- |
| 選單列 | 點選 macOS 選單列的「ō」圖示可查看計時狀態與剩餘時間、開啟主視窗、開始、暫停、繼續或確認下一階段。 |
| 浮動視窗 | 在 Focus 按 **Floating timer**，或從選單列選 **Show floating timer**。拖曳時間調整位置，箭頭返回主視窗，× 關閉浮窗並釋放資源。 |
| 背景執行 | 關閉視窗會隱藏它，倒數繼續。從選單列選 **Quit PLōS** 才會退出。退出後不會發送通知，下次啟動會依儲存的截止時間恢復。 |
| 通知 | 在 **Settings → Desktop notifications** 分別設定階段結束、排程前 5 分鐘、每日早上 9 點起的到期複習提醒。請在 macOS「系統設定 → 通知」允許 PLōS 發送通知。 |

階段結束通知預設開啟，排程與複習提醒預設關閉。提醒使用電腦的本地時間，需保持應用程式執行。休眠期間可能延遲或錯過提醒。瀏覽器版使用頁面內的計時器。

## 資料與備份

桌面版使用本機 SQLite，網頁版使用目前瀏覽器的 Local Storage。不同瀏覽器、裝置、桌面開發版與正式版各自儲存。需要搬移資料時，請使用 `.plos` 匯出和還原。

### 從舊版升級

第一次在同一個使用者帳號與桌面環境啟動時，PLōS 會驗證舊資料、自動遷移並逐筆比對。正在倒數的計時器沿用原截止時間。成功後只讀寫 SQLite，即使刪光科目也不會再次匯入。舊版 Local Storage 會原樣保留，降版後所做的變更不會同步到 SQLite。

macOS 正式版資料夾為 `~/Library/Application Support/plos.com.tauri.dev/`，開發版使用其中的 `dev/`。其他平台使用 Tauri 的 AppData 路徑。

- `plos.db` 是目前的資料庫。若舊版有資料，遷移前會另存 `pre-sqlite-v1.json`，用於復原原始紀錄。請妥善保管，這份未加密的快照無法直接在 Settings 匯入。
- 無法讀取或驗證工作區時，程式會停止載入以保護資料。請保留原始檔案，確認磁碟空間、寫入權限及其他 PLōS 視窗後重試。
- 寫入失敗時請保持程式開啟，先到 Settings 匯出備份，再按 **Retry save**。重新載入會放棄尚未寫入的變更。正常退出會等待待寫資料儲存完畢。

### 手動備份

- **Settings → Local backup → Export backup** 會產生未加密的 `.plos` 檔案。正在倒數的階段會在備份中暫停，現有倒數繼續執行。
- **Import backup** 會先驗證檔案並顯示預覽。按 **Replace data and restore** 後會取代目前工作區的資料。請先關閉其他 PLōS 分頁並另存現有資料。

## 本機開發

使用 Node.js 22.12+ 或 24、package.json 指定的 pnpm 版本。桌面版另需 Rust stable（至少 1.92）及 [Tauri 2 平台開發工具](https://v2.tauri.app/start/prerequisites/)。macOS 需安裝 Xcode Command Line Tools。

```sh
git clone https://github.com/Paper1988/PLoS.git
cd PLoS
pnpm install --frozen-lockfile
pnpm dev
```

網頁版預設在 http://localhost:3000 。開發桌面版時，先停掉單獨啟動的網頁伺服器，再執行 `pnpm tauri dev`，由 Tauri 啟動 Next.js。

### 測試與建置

```sh
pnpm test
pnpm exec tsc --noEmit
pnpm exec eslint .
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib
pnpm tauri build --bundles app,dmg
```

最後一行適用於 macOS，會自動執行 `pnpm build:desktop` 並將安裝檔放在 `src-tauri/target/release/bundle/`。只有網頁版使用一般的 Next.js production build。

### 準備 macOS 更新

正式版使用 `src-tauri/tauri.macos.conf.json` 中的公鑰與 GitHub 最新正式版的 `latest.json`。請離線備份配對私鑰，勿放進儲存庫。更新簽章和 Apple Developer ID 簽章、公證分開處理。

在 Apple Silicon Mac 上，可指定本機金鑰路徑執行以下命令。若使用有密碼的金鑰，需另提供 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。

```sh
TAURI_SIGNING_PRIVATE_KEY="$HOME/.tauri/plos-updater.key" TAURI_SIGNING_PRIVATE_KEY_PASSWORD="" \
  pnpm tauri build --bundles app,dmg --config '{"bundle":{"createUpdaterArtifacts":true}}'
node scripts/update-manifest.mjs
```

腳本會核對公鑰、更新包簽章與版本，產出 `latest.json` 和 `SHA256SUMS.txt`。可透過 `RELEASE_NOTES` 加入純文字更新說明。將兩個檔案、DMG、`PLOS.app.tar.gz` 及 `PLOS.app.tar.gz.sig` 一起放到對應的 GitHub Release。

若使用 GitHub Actions，需先安全設定 `TAURI_SIGNING_PRIVATE_KEY` 儲存庫密鑰（私鑰內容）及適用的密碼，並將儲存庫變數 `MACOS_RELEASE_DRAFT` 設為 `true`。推送版本標籤後，macOS 工作流程會測試、建置並建立草稿。核對附件與安裝結果後再公開為最新正式版。

## 程式結構

- `app/(workspace)` 包含主工作區頁面，`app/floating` 是獨立的浮動視窗。
- `features/focus/engine` 負責時間與階段轉換，`features/focus/store` 負責本機儲存、歷史紀錄及 React 訂閱。
- `features/desktop` 連接計時器、排程及提醒。原生選單列依相同截止時間顯示倒數，浮動視窗透過事件操作主工作區。
- `lib/storage.ts` 提供共用儲存介面。`features/desktop` 在工作區掛載前載入快照，將同一輪操作的變更合併提交。`src-tauri/src/storage.rs` 用 SQLite 交易與版本檢查防止舊視窗覆寫較新的資料。
- `src-tauri/src` 包含 Rust 桌面程式、視窗生命週期與原生備份對話框。
