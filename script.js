// 自動取得並顯示今天的日期（格式化為民國或西元年皆可）
function showTodayDate() {
    const today = new Date();
    
    // 如果您希望顯示西元年 (例如: 2026/10/16)
    const dateString = today.getFullYear() + '/' + (today.getMonth() + 1) + '/' + today.getDate();
    
    // 如果您希望轉換成民國年 (例如: 115/10/16)
    // const rocYear = today.getFullYear() - 1911;
    // const dateString = rocYear + '/' + (today.getMonth() + 1) + '/' + today.getDate();

    // 將日期填入剛剛設定的 id 中
    const dateElement = document.getElementById('current-date');
    if (dateElement) {
        dateElement.innerText = '今天日期：' + dateString;
    }
}

// 網頁載入完成後執行
window.onload = function() {
    showTodayDate();
};

function updateProjectInfo() {
    // 1. 自動顯示今天日期 (民國年格式)
    const today = new Date();
    const rocYear = today.getFullYear() - 1911;
    const month = today.getMonth() + 1;
    const day = today.getDate();
    
    const dateElement = document.getElementById('current-date');
    if (dateElement) {
        dateElement.innerText = `今天日期：${rocYear}/${month}/${day}`;
    }

    // 2. 自動計算距離竣工日 (假設竣工日是 2028-08-16)
    const targetDate = new Date('2028-08-16'); 
    const timeDiff = targetDate - today;
    const daysLeft = Math.ceil(timeDiff / (1000 * 60 * 60 * 24)); // 計算剩餘天數

    const countdownElement = document.getElementById('countdown-days');
    if (countdownElement) {
        countdownElement.innerText = `距離竣工日期：還剩 ${daysLeft} 天`;
    }

    // 3. 自動帶入工程進度狀態
    const progressElement = document.getElementById('project-progress');
    if (progressElement) {
        progressElement.innerText = '工程預定進度：48.72%';
    }
}

// 當網頁載入時自動執行計算
window.onload = function() {
    updateProjectInfo();
};

// 會議資料庫（包含所有欄位與各次會議詳細資訊）
const meetingData = {

    '68': {
        title: '115/10/02 第68次工務會議',
        date: '115/10/02',
        location: '工地會議室',
        progress: '進度正常 配合機電作業',
        milestone: '117/08/16 (修訂後基準)',
        highlights: ['確認機電穿孔複核無誤。', '地下室防水層施工品質加強。'],
        rows: [
            { id: 1, item: '機電穿孔複核', content: '各樓層機電穿孔位置已複核完畢，請依圖說確實施作。', status: '已辦結' },
            { id: 2, item: '地下室防水檢討', content: '地下室外牆防水層施作完畢，待進行蓄水試驗。', status: '追蹤中' }
        ]
    },
    '67': {
        title: '115/09/18 第67次工程施工協調',
        date: '115/09/18',
        location: '工務所會議室',
        progress: '進度穩定',
        milestone: '117/08/16 (修訂後基準)',
        highlights: ['完成消防與弱電管線二階段協調。'],
        rows: [
            { id: 1, item: '消防變更/弱電', content: '消防管線與弱電配置圖說已完成第二次協調修正。', status: '已辦結' }
        ]
    },
    '66': {
        title: '115/09/11 第66次工程施工協調',
        date: '115/09/11',
        location: '工務所會議室',
        progress: '進度順利',
        milestone: '117/08/16 (修訂後基準)',
        highlights: ['審查陽台變更落地門之結構安全。'],
        rows: [
            { id: 1, item: '陽台改落地門', content: '住戶變更陽台為落地門之結構安全性評估已核准。', status: '已辦結' }
        ]
    },
    '65': {
        title: '115/09/04 第65次工程施工協調',
        date: '115/09/04',
        location: '工務所會議室',
        progress: '初期作業',
        milestone: '117/08/16 (修訂後基準)',
        highlights: ['收集住戶變更需求與相關切結書。'],
        rows: [
            { id: 1, item: '陽台改落地門', content: '初步收集住戶變更需求與切結書。', status: '已辦結' }
        ]
    }
};

// 切換會議內容的總函式
function switchMeeting(id) {
    const data = meetingData[id];
    if (!data) return;

    // 1. 更新上方大標題
    const titleEl = document.getElementById('panel-title');
    if (titleEl) titleEl.innerText = data.title;

    // 2. 更新上方 4 個資訊卡片（日期、地點、進度、里程碑）
    const dateEl = document.getElementById('panel-date');
    if (dateEl) dateEl.innerText = data.date;

    const locEl = document.getElementById('panel-location');
    if (locEl) locEl.innerText = data.location;

    const progEl = document.getElementById('panel-progress');
    if (progEl) progEl.innerText = data.progress;

    const milesEl = document.getElementById('panel-milestone');
    if (milesEl) milesEl.innerText = data.milestone;

    // 3. 更新右側的「當期會議重點摘要」
    const highlightsEl = document.getElementById('panel-highlights');
    if (highlightsEl) {
        highlightsEl.innerHTML = data.highlights.map(h => `<li style="margin-bottom: 6px;">${h}</li>`).join('');
    }

    // 4. 動態更新中間的決議表格內容
    const tbody = document.getElementById('panel-table-body');
    if (tbody) {
        tbody.innerHTML = data.rows.map(row => `
            <tr style="border-bottom: 1px solid #edf2f7;">
                <td style="padding: 14px 10px; color: #718096;">${row.id}</td>
                <td style="padding: 14px 10px; font-weight: bold; color: #2d3748;">${row.item}</td>
                <td style="padding: 14px 10px; line-height: 1.6; color: #4a5568;">${row.content}</td>
                <td style="padding: 14px 10px; text-align: center;">
                    <span style="padding: 2px 8px; border-radius: 4px; font-size: 12px; background: #feebc8; color: #c05621;">${row.status}</span>
                </td>
            </tr>
        `).join('');
    }

    // 5. 切換左側選單的高亮樣式（點到的變成藍色，其他變回白色）
    document.querySelectorAll('[id^="tab-"]').forEach(el => {
        el.style.backgroundColor = '#ffffff';
        el.style.color = '#2d3748';
        el.style.borderColor = '#cbd5e0';
    });
    
    const activeTab = document.getElementById('tab-' + id);
    if (activeTab) {
        activeTab.style.backgroundColor = '#3182ce';
        activeTab.style.color = '#ffffff';
        activeTab.style.borderColor = '#3182ce';
    }
}