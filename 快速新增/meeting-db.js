(() => {

    "use strict";

    /* =================================
       01 資料庫設定
    ================================= */

    const DB = "supervision-meetings-v1";
    const STORE = "meetings";

    const meetingPage =
        !!document.getElementById("panel-title");

    const $ = id => document.getElementById(id);

    function make(tag, text) {

        const element = document.createElement(tag);

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;

    }

    function today() {

        const d = new Date();

        return [
            d.getFullYear(),
            String(d.getMonth() + 1).padStart(2, "0"),
            String(d.getDate()).padStart(2, "0")
        ].join("-");

    }

    function roc(date) {

        const [y, m, d] = date.split("-");

        return (Number(y) - 1911) + "/" + m + "/" + d;

    }

    function esc(value) {

        return String(value ?? "")
            .replace(/[&<>"']/g, c => ({

                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"

            })[c])
            .split(String.fromCharCode(10))
            .join("<br>");

    }


    /* =================================
       02 IndexedDB
    ================================= */

    function database() {

        return new Promise((resolve, reject) => {

            const request = indexedDB.open(DB, 1);

            request.onupgradeneeded = () => {

                if (!request.result.objectStoreNames.contains(STORE)) {

                    request.result.createObjectStore(
                        STORE,
                        { keyPath: "id" }
                    );

                }

            };

            request.onsuccess = () => {
                resolve(request.result);
            };

            request.onerror = () => {
                reject(request.error);
            };

        });

    }

    async function readRecords() {

        const db = await database();

        try {

            return await new Promise((resolve, reject) => {

                const request = db.transaction(
                    STORE, "readonly"
                ).objectStore(STORE).getAll();

                request.onsuccess = () => {
                    resolve(request.result);
                };

                request.onerror = () => {
                    reject(request.error);
                };

            });

        } finally {

            db.close();

        }

    }

    async function saveRecord(record) {

        const db = await database();

        try {

            await new Promise((resolve, reject) => {

                const tx = db.transaction(
                    STORE, "readwrite"
                );

                tx.objectStore(STORE).put(record);

                tx.oncomplete = resolve;

                tx.onerror = tx.onabort = () => {
                    reject(tx.error);
                };

            });

        } finally {

            db.close();

        }

    }


    /* =================================
       03 彈出視窗樣式
    ================================= */

    const style = document.createElement("style");

    style.textContent = `

        #quickMeetingDialog {
            border: none;
            border-radius: 12px;
            padding: 0;
            width: min(760px, 94vw);
            max-height: 90vh;
            color: #203247;
            background: white;
            font-family: "Microsoft JhengHei", sans-serif;
            box-shadow: 0 18px 45px rgba(0,0,0,.2);
        }

        #quickMeetingDialog * {
            box-sizing: border-box;
        }

        #quickMeetingDialog::backdrop {
            background: rgba(24,46,67,.72);
        }

        #quickMeetingDialog h2 {
            margin: 0;
            background: #173453;
            color: white;
            padding: 18px 22px;
            font-size: 20px;
        }

        #quickMeetingDialog form {
            display: block;
            padding: 20px;
            margin: 0;
        }

        #quickMeetingDialog label {
            display: block;
            font-size: 13px;
            font-weight: 600;
            color: #203247;
        }

        #quickMeetingDialog input,
        #quickMeetingDialog select,
        #quickMeetingDialog textarea {
            width: 100%;
            display: block;
            padding: 10px;
            margin: 5px 0 12px;
            border: 1px solid #cbd5e0;
            border-radius: 6px;
            background: white;
            color: #203247;
            font-family: inherit;
            font-size: 14px;
        }

        #quickMeetingDialog textarea {
            resize: vertical;
        }

        #quickMeetingDialog .qm-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 0 12px;
        }

        #quickMeetingDialog .qm-row {
            background: #f1f5f9;
            padding: 12px;
            border-radius: 8px;
            margin: 10px 0;
        }

        #quickMeetingDialog .qm-footer {
            display: flex;
            justify-content: flex-end;
            gap: 8px;
            margin-top: 20px;
        }

        #quickMeetingDialog button,
        .qm-open,
        .qm-edit,
        .qm-download {
            border: none;
            border-radius: 6px;
            background: #285c85;
            color: white;
            padding: 9px 14px;
            font-family: inherit;
            font-size: 13px;
            cursor: pointer;
        }

        #quickMeetingDialog .qm-save,
        .qm-open {
            background: #15805d;
        }

        #quickMeetingDialog .qm-remove {
            background: #b54747;
        }

        #quickMeetingDialog button:disabled {
            opacity: .5;
            cursor: wait;
        }

        #quickMeetingDialog .qm-message {
            color: #c53030;
            font-size: 13px;
        }

        .qm-extra {
            background: white;
            padding: 18px;
            border-radius: 8px;
            overflow-wrap: anywhere;
        }

        .qm-extra p {
            margin: 8px 0;
            white-space: pre-wrap;
        }

        .qm-download {
            margin: 5px 5px 5px 0;
        }

        @media(max-width:600px) {

            #quickMeetingDialog .qm-grid {
                grid-template-columns: 1fr;
            }

        }

    `;

    document.head.appendChild(style);


    /* =================================
       04 建立新增會議視窗
    ================================= */

    const dialog = document.createElement("dialog");

    dialog.id = "quickMeetingDialog";

    dialog.innerHTML = `

        <h2>新增會議記錄</h2>

        <form>

            <div class="qm-grid">

                <label>
                    會議期別

                    <input
                        name="number"
                        placeholder="例：77"
                        maxlength="30"
                        required
                    >
                </label>

                <label>
                    會議日期

                    <input
                        name="date"
                        type="date"
                        required
                    >
                </label>

                <label>
                    會議類型

                    <select name="type">
                        <option>工務會議</option>
                        <option>工程施工協調</option>
                        <option>設計檢討會議</option>
                        <option>職安衛會議</option>
                        <option>其他會議</option>
                    </select>

                </label>

                <label>
                    會議地點

                    <input
                        name="location"
                        value="工地會議室"
                        required
                    >

                </label>

                <label>
                    營建進度

                    <input
                        name="progress"
                        placeholder="例：當月常態檢討"
                    >

                </label>

                <label>
                    合約竣工里程碑

                    <input
                        name="milestone"
                        value="117/08/16 (修訂後基準)"
                    >

                </label>

            </div>

            <label>
                出席人員

                <input
                    name="people"
                    placeholder="業主、監造、營造廠"
                >

            </label>

            <label>
                當期會議重點摘要

                <textarea
                    name="highlights"
                    rows="3"
                    placeholder="每行輸入一項會議重點"
                ></textarea>

            </label>

            <strong>核心討論事項與決議</strong>

            <div class="qm-rows"></div>

            <button type="button" class="qm-add">

                ＋ 新增討論項目

            </button>

            <label style="margin-top:15px;">

                會議附件（PDF、Word、照片）

                <input
                    name="files"
                    type="file"
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                    multiple
                >

            </label>

            <p class="qm-existing"
                style="font-size:12px;color:#718096;">
            </p>

            <p class="qm-message" role="status"></p>

            <div class="qm-footer">

                <button type="button" class="qm-cancel">
                    取消
                </button>

                <button type="submit" class="qm-save">
                    儲存會議記錄
                </button>

            </div>

        </form>

    `;

    document.body.appendChild(dialog);


    /* =================================
       05 表單設定
    ================================= */

    const form = dialog.querySelector("form");

    const field = name => form.elements.namedItem(name);

    const rows = dialog.querySelector(".qm-rows");

    const message = dialog.querySelector(".qm-message");

    const submit = dialog.querySelector(".qm-save");

    let editing = null;

    let busy = false;


    /* =================================
       06 新增討論項目
    ================================= */

    function addRow(data = {}) {

        const row = document.createElement("div");

        row.className = "qm-row";

        row.innerHTML = `

            <label>
                討論項目

                <input
                    class="qm-item"
                    placeholder="例：建築設計核備"
                >

            </label>

            <label>
                決議內文與追蹤

                <textarea
                    class="qm-content"
                    rows="2"
                    placeholder="填寫會議決議內容"
                ></textarea>

            </label>

            <div class="qm-grid">

                <label>
                    狀態

                    <select class="qm-status">

                        <option>追蹤中</option>

                        <option>已辦結</option>

                    </select>

                </label>

                <div style="align-self:center;text-align:right;">

                    <button type="button" class="qm-remove">

                        移除此項

                    </button>

                </div>

            </div>

        `;

        row.querySelector(".qm-item").value =
            data.item || "";

        row.querySelector(".qm-content").value =
            data.content || "";

        row.querySelector(".qm-status").value =
            data.status || "追蹤中";

        row.querySelector(".qm-remove").onclick = () => {

            row.remove();

        };

        rows.appendChild(row);

    }


    /* =================================
       07 開啟新增或編輯視窗
    ================================= */

    function openEditor(record = null) {

        editing = record;

        form.reset();

        rows.replaceChildren();

        dialog.querySelector("h2").textContent =

            record ? "編輯會議記錄" : "新增會議記錄";

        field("date").value = record?.date || today();

        if (record) {

            [
                "number",
                "type",
                "location",
                "progress",
                "milestone",
                "people"
            ].forEach(key => {

                field(key).value = record[key] || "";

            });

        }

        field("highlights").value =

            record?.highlights?.join(
                String.fromCharCode(10)
            ) || "";

        if (record?.rows?.length) {

            record.rows.forEach(addRow);

        } else {

            addRow();

        }

        dialog.querySelector(".qm-existing").textContent =

            record?.files?.length

                ? "已保留原有附件 " +
                  record.files.length +
                  " 個，新附件將追加儲存。"

                : "最多5個附件，每個20MB。";

        message.textContent = "";

        dialog.showModal();

    }

    dialog.querySelector(".qm-add").onclick = () => {

        addRow();

    };

    dialog.querySelector(".qm-cancel").onclick = () => {

        if (!busy && confirm("確定關閉？未儲存內容將取消。")) {

            dialog.close();

        }

    };

    dialog.addEventListener("cancel", event => {

        event.preventDefault();

        if (!busy && confirm("確定關閉？未儲存內容將取消。")) {

            dialog.close();

        }

    });


    /* =================================
       08 儲存會議資料
    ================================= */

    form.onsubmit = async event => {

        event.preventDefault();

        if (busy) return;

        const number = field("number").value.trim();

        if (!number || !field("location").value.trim()) {

            message.textContent = "請填寫會議期別及會議地點。";

            return;

        }

        const files = [

            ...(editing?.files || []),

            ...Array.from(field("files").files)

        ];

        if (
            files.length > 5 ||
            files.some(file => file.size > 20 * 1024 * 1024)
        ) {

            message.textContent =
                "附件最多5個，每個不得超過20MB。";

            return;

        }

        const items = [...rows.children].map((row, index) => ({

            id: String(index + 1).padStart(2, "0"),

            item: row.querySelector(".qm-item")
                .value.trim(),

            content: row.querySelector(".qm-content")
                .value.trim(),

            status: row.querySelector(".qm-status")
                .value

        })).filter(row => row.item || row.content);

        if (items.some(row => !row.item)) {

            message.textContent = "請填寫討論項目名稱。";

            return;

        }

        busy = true;

        submit.disabled = true;

        message.textContent = "";

        try {

            const record = {

                id: editing?.id ||
                    (
                        "qm-" +
                        Date.now() +
                        "-" +
                        Math.random().toString(36).slice(2)
                    ),

                number: number,

                date: field("date").value,

                type: field("type").value,

                location: field("location").value.trim(),

                progress: field("progress").value.trim(),

                milestone: field("milestone").value.trim(),

                people: field("people").value.trim(),

                highlights: field("highlights")
                    .value.split(String.fromCharCode(10))
                    .map(value => value.trim())
                    .filter(Boolean),

                rows: items,

                files: files,

                updated: Date.now()

            };

            const existing = await readRecords();

            if (existing.some(r =>

                r.id !== record.id &&
                r.number === record.number &&
                r.type === record.type

            )) {

                message.textContent =
                    "已有相同期別與會議類型，請編輯原紀錄。";

                return;

            }

            await saveRecord(record);

            dialog.close();

            if (meetingPage) {

                await refreshMeetings(record.id);

            } else {

                if (confirm("已儲存會議！是否立即查看？")) {

                    location.href =

                        "meet.html#" +

                        encodeURIComponent(record.id);

                }

            }

        } catch (error) {

            message.textContent =
                "儲存失敗，請確認瀏覽器儲存空間。";

            console.error(error);

        } finally {

            busy = false;

            submit.disabled = false;

        }

    };


    /* =================================
       09 連動首頁快速操作
    ================================= */

    const quickButton = [

        ...document.querySelectorAll(
            ".quick-actions button"
        )

    ].find(button =>

        button.textContent.trim() === "新增會議"

    );

    if (quickButton) {

        quickButton.removeAttribute("onclick");

        quickButton.onclick = () => {

            openEditor();

        };

    }


    /* =================================
       10 確認是否為會議記錄頁面
    ================================= */

    if (!meetingPage) return;

    const sidebar = document.querySelector(".sidebar");

    const addButton = make("button", "＋ 新增會議");

    addButton.className = "qm-open";

    addButton.type = "button";

    addButton.onclick = () => openEditor();

    sidebar.querySelector(".sidebar-title")
        .after(addButton);

    const meetingList = document.createElement("div");

    meetingList.style.cssText = `
        display: grid;
        gap: 12px;
    `;

    addButton.after(meetingList);

    const feedback = make("p", "");

    feedback.style.cssText = `
        font-size: 12px;
        color: #718096;
    `;

    meetingList.before(feedback);

    const extra = document.createElement("div");

    extra.className = "qm-extra";

    extra.hidden = true;

    document.querySelector(".content-panel")
        .appendChild(extra);

    let records = [];

    let active = null;

    let refreshToken = 0;

    const originalSwitch = window.switchMeeting;


    /* =================================
       11 顯示會議詳細內容
    ================================= */

    function selectMeeting(record) {

        meetingData[record.id] = {

            title:

                roc(record.date) +

                " 第" +

                record.number +

                "次" +

                record.type,

            date: roc(record.date),

            location: record.location,

            progress: esc(record.progress || "未填寫"),

            milestone: record.milestone || "未填寫",

            highlights: record.highlights.map(esc),

            rows: record.rows.map(row => ({

                id: esc(row.id),

                item: esc(row.item),

                content: esc(row.content),

                status: row.status === "已辦結"

                    ? "已辦結"

                    : "追蹤中"

            }))

        };

        originalSwitch(record.id);

        active = record.id;

        $("panel-badge").textContent =

            record.rows.length &&
            record.rows.every(row => row.status === "已辦結")

                ? "已辦結"

                : "會議記錄";

        extra.hidden = false;

        extra.replaceChildren();

        const editButton = make(
            "button", "編輯此會議"
        );

        editButton.type = "button";

        editButton.className = "qm-edit";

        editButton.onclick = () => {

            openEditor(record);

        };

        extra.appendChild(editButton);

        extra.appendChild(

            make(

                "p",

                "出席人員：" +

                (record.people || "未填寫")

            )

        );

        extra.appendChild(

            make("strong", "會議附件")

        );

        if (!record.files?.length) {

            extra.appendChild(make("p", "無附件"));

        }


        /* 附件下載 */

        for (const file of record.files || []) {

            const button = make(

                "button",

                "下載 " + file.name

            );

            button.className = "qm-download";

            button.type = "button";

            button.onclick = () => {

                const url = URL.createObjectURL(file);

                const link = document.createElement("a");

                link.href = url;

                link.download = file.name;

                document.body.appendChild(link);

                link.click();

                link.remove();

                setTimeout(() => {

                    URL.revokeObjectURL(url);

                }, 60000);

            };

            extra.appendChild(button);

        }

    }


    /* =================================
       12 保留原本歷史會議切換功能
    ================================= */

    window.switchMeeting = function(id) {

        const found = records.find(

            record => record.id === id

        );

        if (found) {

            selectMeeting(found);

            return;

        }

        active = null;

        extra.hidden = true;

        $("panel-badge").textContent = "常態追蹤中";

        originalSwitch(id);

    };


    /* =================================
       13 自動更新歷史會議清單
    ================================= */

    async function refreshMeetings(preferredId) {

        const token = ++refreshToken;

        try {

            const result = await readRecords();

            if (token !== refreshToken) return;

            records = result.sort((a, b) =>

                b.date.localeCompare(a.date) ||

                b.updated - a.updated

            );

            meetingList.replaceChildren();

            for (const record of records) {

                const tab = document.createElement("div");

                tab.className = "menu-item";

                tab.id = "tab-" + record.id;

                const title = make(

                    "div",

                    "第 " +

                    record.number +

                    " 次 " +

                    record.type

                );

                title.className = "menu-title";

                const date = make(

                    "div",

                    "日期：" +

                    roc(record.date) +

                    "｜快速新增"

                );

                date.className = "menu-date";

                tab.append(title, date);

                tab.onclick = () => {

                    selectMeeting(record);

                };

                tab.tabIndex = 0;

                tab.setAttribute("role", "button");

                tab.onkeydown = event => {

                    if (event.key === "Enter" || event.key === " ") {

                        event.preventDefault();

                        selectMeeting(record);

                    }

                };

                meetingList.appendChild(tab);

            }

            feedback.textContent =

                records.length

                    ? "快速新增會議：" + records.length + " 筆"

                    : "尚無快速新增會議";

            const selected = records.find(

                record => record.id === (preferredId || active)

            );

            if (selected) {

                selectMeeting(selected);

            } else if (

                !document.querySelector(
                    ".menu-item[style*='background-color']"
                ) && records.length

            ) {

                selectMeeting(records[0]);

            }

        } catch (error) {

            feedback.textContent =

                "會議資料讀取失敗，原有歷史會議仍保留。";

            console.error(error);

        }

    }


    /* =================================
       14 啟動自動更新
    ================================= */

    let initial = null;

    try {

        initial = decodeURIComponent(

            location.hash.slice(1)

        );

    } catch {}

    active = initial;

    refreshMeetings(initial);

    window.addEventListener("focus", () => {

        refreshMeetings();

    });

    window.addEventListener("pageshow", () => {

        refreshMeetings();

    });

})();
