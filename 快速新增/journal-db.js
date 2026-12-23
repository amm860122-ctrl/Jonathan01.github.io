(() => {

    "use strict";

    const DB_NAME = "supervision-journal-v1";
    const STORE = "logs";

    let dbPromise;

    function database() {

        if (!dbPromise) {
            dbPromise = new Promise((resolve, reject) => {

                const req = indexedDB.open(DB_NAME, 1);

                req.onupgradeneeded = () => {
                    if (!req.result.objectStoreNames.contains(STORE)) {
                        req.result.createObjectStore(STORE, {
                            keyPath: "journalId"
                        });
                    }
                };

                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);

            }).catch(error => {
                dbPromise = null;
                throw error;
            });
        }

        return dbPromise;
    }


    async function readAll() {

        const db = await database();

        return new Promise((resolve, reject) => {

            const req = db.transaction(STORE)
                .objectStore(STORE).getAll();

            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);

        });
    }


    async function write(list, removeId) {

        const db = await database();

        return new Promise((resolve, reject) => {

            const tx = db.transaction(STORE, "readwrite");
            const store = tx.objectStore(STORE);

            list.forEach(record => store.put(record));

            if (removeId) store.delete(removeId);

            tx.oncomplete = resolve;
            tx.onerror = tx.onabort = () => reject(tx.error);

        });
    }


    window.readTeamJournals = readAll;

    function today() {

        const d = new Date();

        return [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, "0"),
            String(d.getDate()).padStart(2, "0")
        ].join("-");
    }


    function toROC(date) {

        const [y, m, d] = date.split("-");

        return (Number(y) - 1911) + "/" + m + "/" + d;
    }


    function toISO(date) {

        const [y, m, d] = date.split("/");

        return (Number(y) + 1911) + "-" +
            m.padStart(2, "0") + "-" +
            d.padStart(2, "0");
    }


    /* 照片壓縮 */

    function compress(file) {

        return new Promise((resolve, reject) => {

            const url = URL.createObjectURL(file);
            const img = new Image();

            img.onload = () => {

                try {

                    const scale = Math.min(
                        1, 1600 / Math.max(img.width, img.height)
                    );

                    const canvas = document.createElement("canvas");

                    canvas.width = Math.max(
                        1, Math.round(img.width * scale)
                    );

                    canvas.height = Math.max(
                        1, Math.round(img.height * scale)
                    );

                    const ctx = canvas.getContext("2d");

                    ctx.fillStyle = "#ffffff";

                    ctx.fillRect(
                        0, 0, canvas.width, canvas.height
                    );

                    ctx.drawImage(
                        img, 0, 0, canvas.width, canvas.height
                    );

                    resolve(canvas.toDataURL("image/jpeg", 0.86));

                } catch (error) {

                    reject(error);

                } finally {

                    URL.revokeObjectURL(url);

                }
            };

            img.onerror = () => {

                URL.revokeObjectURL(url);

                reject(new Error("無法讀取：" + file.name));
            };

            img.src = url;

        });
    }


    const diaryPage =
        document.getElementById("logList") !== null;


    /* 新增視窗 CSS */

    const css = document.createElement("style");

    css.textContent = `

        #journalDialog {
            width: min(660px, 94vw);
            max-height: 92vh;
            overflow: auto;
            padding: 0;
            border: none;
            border-radius: 12px;
            background: white;
            color: #24394c;
            box-shadow: 0 12px 45px #0004;
        }

        #journalDialog::backdrop {
            background: #102538b5;
        }

        #journalDialog * {
            box-sizing: border-box;
            font-family: "Microsoft JhengHei", sans-serif;
        }

        #journalDialog h2 {
            background: #15314f;
            color: white;
            margin: 0;
            padding: 16px 22px;
            font-size: 20px;
        }

        #journalDialog form {
            padding: 20px;
            margin: 0;
            display: grid;
            gap: 12px;
        }

        #journalDialog label {
            display: grid;
            gap: 6px;
            font-weight: bold;
        }

        #journalDialog input,
        #journalDialog textarea {
            width: 100%;
            padding: 10px;
            border: 1px solid #cbd5e1;
            border-radius: 6px;
            background: white;
            color: #24394c;
            font-size: 15px;
        }

        #journalDialog textarea {
            resize: vertical;
        }

        #journalDialog .journal-fields {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
        }

        #journalDialog .journal-photos {
            display: grid;
            grid-template-columns:
                repeat(auto-fill, minmax(110px, 1fr));
            gap: 10px;
        }

        #journalDialog .journal-photos img {
            display: block;
            width: 100%;
            height: 95px;
            object-fit: contain;
            background: #f1f5f9;
        }

        #journalDialog button,
        .journal-actions button,
        .journal-tools button {
            padding: 8px 13px;
            border: none;
            border-radius: 6px;
            background: #245c8b;
            color: white;
            cursor: pointer;
            font-size: 14px;
        }

        #journalDialog button:disabled {
            opacity: 0.55;
            cursor: wait;
        }

        #journalDialog .journal-remove {
            width: 100%;
            background: #a63f3f;
        }

        #journalDialog .journal-footer,
        .journal-tools,
        .journal-actions {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
            align-items: center;
        }

        #journalDialog .journal-footer {
            justify-content: flex-end;
        }

        #journalDialog .journal-save {
            background: #16835a;
        }

        #journalDialog .journal-message {
            font-size: 13px;
            color: #934318;
            white-space: pre-wrap;
        }

        .journal-tools {
            margin: 12px 0;
        }

        .journal-actions {
            padding: 8px 0;
        }

        @media(max-width: 520px) {

            #journalDialog .journal-fields {
                grid-template-columns: 1fr;
            }

        }

        @media print {

            #journalDialog,
            .journal-tools,
            .journal-actions {
                display: none !important;
            }

        }

    `;

    document.head.append(css);


    /* 建立新增工程日誌視窗 */

    const dialog = document.createElement("dialog");

    dialog.id = "journalDialog";

    dialog.innerHTML = `

        <h2>新增工程日誌</h2>

        <form>

            <div class="journal-fields">

                <label>
                    施工項目
                    <input name="item"
                           placeholder="例：鋼筋工程"
                           required>
                </label>

                <label>
                    施工日期
                    <input name="date"
                           type="date"
                           required>
                </label>

            </div>

            <label>
                施工位置
                <input name="location"
                       placeholder="例：B2F 大樑 B9"
                       required>
            </label>

            <label>
                施工說明
                <textarea name="note"
                          rows="4"
                          placeholder="填寫施工內容及查驗說明">
                </textarea>
            </label>

            <label>
                施工照片（可選擇多張）
                <input name="files"
                       type="file"
                       accept="image/*"
                       multiple>
            </label>

            <div class="journal-photos"></div>

            <div class="journal-message"
                 role="status"></div>

            <div class="journal-footer">

                <button type="button"
                        class="journal-cancel">
                    取消
                </button>

                <button type="submit"
                        class="journal-save">
                    儲存工程日誌
                </button>

            </div>

        </form>

    `;

    document.body.append(dialog);

    const form = dialog.querySelector("form");

    const field = name =>
        form.elements.namedItem(name);

    const photoBox =
        dialog.querySelector(".journal-photos");

    const message =
        dialog.querySelector(".journal-message");

    const saveBtn =
        dialog.querySelector(".journal-save");

    let edited = null;
    let photos = [];
    let busy = false;
    let revision = 0;


    /* 顯示照片縮圖 */

    function showPhotos() {

        photoBox.replaceChildren();

        photos.forEach((src, index) => {

            const box = document.createElement("div");

            const img = document.createElement("img");

            img.src = src;
            img.alt = "施工照片";

            const del = document.createElement("button");

            del.type = "button";
            del.className = "journal-remove";
            del.textContent = "移除";

            del.onclick = () => {

                if (!busy) {

                    photos.splice(index, 1);
                    showPhotos();

                }
            };

            box.append(img, del);
            photoBox.append(box);

        });
    }


    /* 開啟新增或編輯視窗 */

    function openEditor(record = null) {

        edited = record;

        photos = [...(record?.photos || [])];

        revision++;

        busy = false;
        saveBtn.disabled = false;

        form.reset();

        dialog.querySelector("h2").textContent =
            record ? "編輯工程日誌" : "新增工程日誌";

        field("item").value =
            record?.item || "";

        field("date").value =
            record ? toISO(record.date) : today();

        field("location").value =
            record?.location || "";

        field("note").value =
            record?.note || "";

        message.textContent = "";

        showPhotos();

        dialog.showModal();
    }


    /* 一次上傳多張照片 */

    field("files").addEventListener("change", async () => {

        if (busy) return;

        const files = [...field("files").files];

        field("files").value = "";

        if (!files.length) return;

        busy = true;
        saveBtn.disabled = true;
        field("files").disabled = true;

        const token = revision;

        message.textContent = "處理照片中……";

        const results = await Promise.allSettled(
            files.map(compress)
        );

        if (token !== revision) return;

        photos.push(
            ...results
                .filter(r => r.status === "fulfilled")
                .map(r => r.value)
        );

        const failed = results.filter(
            r => r.status === "rejected"
        ).length;

        message.textContent = failed
            ? failed + " 張照片無法讀取，請重新選擇。"
            : "已加入 " + photos.length + " 張照片。";

        busy = false;
        saveBtn.disabled = false;
        field("files").disabled = false;

        showPhotos();

    });


    /* 關閉視窗 */

    dialog.querySelector(".journal-cancel").onclick = () => {

        if (!busy && confirm(
            "確定關閉？尚未儲存的內容會取消。"
        )) {
            dialog.close();
        }

    };

    dialog.addEventListener("cancel", event => {

        event.preventDefault();

        if (!busy && confirm(
            "確定關閉？尚未儲存的內容會取消。"
        )) {
            dialog.close();
        }

    });


    /* 儲存工程日誌 */

    form.onsubmit = async event => {

        event.preventDefault();

        if (busy || !form.reportValidity()) return;

        if (!field("item").value.trim() ||
            !field("location").value.trim()) {

            message.textContent =
                "請填寫施工項目及位置。";

            return;
        }

        busy = true;

        saveBtn.disabled = true;
        field("files").disabled = true;

        const record = {

            journalId: edited?.journalId ||
                (Date.now() + "-" +
                 Math.random().toString(36).slice(2)),

            date: toROC(field("date").value),

            item: field("item").value.trim(),

            location: field("location").value.trim(),

            note: field("note").value.trim(),

            photos: [...photos],

            updated: Date.now()

        };

        try {

            await write([record]);

            dialog.close();

            if (window.teamJournal?.connected()) {
                await window.teamJournal.upload(record);
                return;
            }

            if (diaryPage) {

                await refresh();

            } else if (confirm(
                "已儲存工程日誌！是否立即查看？"
            )) {

                location.href = "施工日誌/log_old.html";

            }

        } catch (error) {

            message.textContent =
                "操作失敗：" +
                (error?.message || error) +
                "。請先保留填寫內容。";

        } finally {

            busy = false;
            saveBtn.disabled = false;
            field("files").disabled = false;

        }

    };


    /* 連接首頁快速操作按鈕 */

    const quick = Array.from(
        document.querySelectorAll(".quick-actions button")
    ).find(button =>
        button.textContent.trim() === "新增工程日誌"
    );

    if (quick) {

        quick.removeAttribute("onclick");

        quick.onclick = () => openEditor();

    }


    /* 工程日誌與本機資料庫整合 */

    let originalLogs;
    let originalRender;
    let refreshVersion = 0;

    async function refresh() {

        if (!diaryPage) return;

        const version = ++refreshVersion;

        try {

            const added = await readAll();

            if (version !== refreshVersion) return;

            logs.splice(
                0,
                logs.length,
                ...originalLogs,
                ...added
            );

            renderYears();
            renderMonths();
            renderLogs();

            document.getElementById("journalState")
                .textContent =
                "首頁新增紀錄：" + added.length + " 筆";

        } catch (error) {

            document.getElementById("journalState")
                .textContent =
                "本機新增紀錄讀取失敗；原始日誌保留。" +
                (error.message || error);

        }
    }


    if (diaryPage) {

        originalLogs = [...logs];

        originalRender = renderLogs;

        renderLogs = function() {

            originalRender();

            const keyword =
                document.getElementById("searchInput")
                    .value.trim().toLowerCase();

            const visible = logs.filter(record =>

                (!selectedYear ||
                    getYear(record) === selectedYear) &&

                (!selectedMonth ||
                    getMonth(record) === selectedMonth) &&

                [
                    record.date,
                    record.item,
                    record.location,
                    record.note
                ].join(" ").toLowerCase().includes(keyword)

            ).sort((a, b) =>

                b.date.localeCompare(
                    a.date,
                    undefined,
                    { numeric: true }
                )
            );

            document.querySelectorAll(
                "#logList > section"
            ).forEach((section, index) => {

                const record = visible[index];

                if (!record?.journalId) return;

                const actions =
                    document.createElement("div");

                actions.className = "journal-actions";

                const edit =
                    document.createElement("button");

                edit.textContent = "編輯";

                edit.onclick = () =>
                    openEditor(record);

                const del =
                    document.createElement("button");

                del.textContent = "刪除";
                del.style.background = "#a63f3f";

                del.onclick = async () => {

                    if (!confirm(
                        "確定刪除此筆新增日誌？"
                    )) return;

                    try {

                        await write([], record.journalId);

                        await refresh();

                    } catch (error) {

                        alert("刪除失敗：" + error.message);

                    }

                };

                actions.append(edit, del);

                section.append(actions);

            });

            document.querySelectorAll("#logList img")
                .forEach(img => img.loading = "eager");

        };


        document.getElementById("searchInput")
            .addEventListener("input", renderLogs);


        /* 工程日誌管理按鈕 */

        const tools = document.createElement("div");

        tools.className = "journal-tools";

        tools.innerHTML = `

            <button type="button">更新紀錄</button>

            <button type="button">備份新增日誌</button>

            <span id="journalState" role="status"></span>

        `;

        document.querySelector(".toolbar").after(tools);

        tools.children[0].onclick = refresh;


        /* 匯出新增日誌備份 */

        tools.children[1].onclick = async () => {

            try {

                const data = await readAll();

                const blob = new Blob(
                    [JSON.stringify({
                        type: "journal",
                        records: data
                    }, null, 2)],
                    { type: "application/json" }
                );

                const url = URL.createObjectURL(blob);

                const a = document.createElement("a");

                a.href = url;

                a.download =
                    "工程日誌備份-" + today() + ".json";

                a.click();

                setTimeout(
                    () => URL.revokeObjectURL(url),
                    1000
                );

            } catch (error) {

                alert("備份失敗：" + error.message);

            }

        };


        /* 等待照片載入後再列印 */

        const printButton =
            document.querySelector(".print-button");

        if (printButton) {

            printButton.removeAttribute("onclick");

            printButton.onclick = async () => {

                await Promise.allSettled(

                    Array.from(
                        document.querySelectorAll("#logList img")
                    ).map(img => img.decode())

                );

                window.print();

            };

        }

        refresh();

        window.addEventListener("focus", refresh);

        window.addEventListener("pageshow", refresh);

    }

})();