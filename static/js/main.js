let tabIdCounter = 0;
function createTab() {
    return { id: ++tabIdCounter, title: '我的电脑', currentPath: '', history: [''], historyIdx: 0, items: [], is_permission_denied: false };
}

const state = { tabs: [createTab()], activeTabId: 1, viewMode: 'grid', clipboard: null };

const $app = document.getElementById('app');
$app.innerHTML = `
    <div class="top-bar">
        <div class="top-left-area">
            <div class="window-controls"><div class="dot red"></div><div class="dot yellow"></div><div class="dot green"></div></div>
            <div class="mac-menu-bar" id="macMenuBar">
                <div class="mac-menu-item" data-menu="file"><span class="menu-title">文件</span>
                    <div class="dropdown">
                        <div class="dropdown-item" data-action="newfolder">新建文件夹</div>
                        <div class="dropdown-item" data-action="newtext">文本文档</div>
                        <div class="dropdown-divider"></div>
                        <div class="dropdown-item" data-action="close">关闭窗口</div>
                    </div>
                </div>
                <div class="mac-menu-item" data-menu="edit"><span class="menu-title">编辑</span>
                    <div class="dropdown">
                        <div class="dropdown-item" data-action="copy">复制</div>
                        <div class="dropdown-item" data-action="paste">粘贴</div>
                    </div>
                </div>
                <div class="mac-menu-item" data-menu="view"><span class="menu-title">查看</span>
                    <div class="dropdown">
                        <div class="dropdown-item" data-action="grid">图标视图</div>
                        <div class="dropdown-item" data-action="list">列表视图</div>
                    </div>
                </div>
                <div class="mac-menu-item" data-menu="go"><span class="menu-title">前往</span>
                    <div class="dropdown">
                        <div class="dropdown-item" data-action="desktop">桌面</div>
                        <div class="dropdown-item" data-action="downloads">下载</div>
                        <div class="dropdown-item" data-action="documents">文档</div>
                    </div>
                </div>
                <div class="mac-menu-item" data-menu="help"><span class="menu-title">帮助</span>
                    <div class="dropdown">
                        <div class="dropdown-item" data-action="about">关于本应用</div>
                    </div>
                </div>
            </div>
            <div class="win-nav-buttons">
                <button class="win-nav-btn" id="nav-back" onclick="goBack()" disabled>←</button>
                <button class="win-nav-btn" id="nav-forward" onclick="goForward()" disabled>→</button>
                <button class="win-nav-btn" id="nav-dropdown" onclick="toggleHistoryDropdown(event)">▼</button>
                <button class="win-nav-btn" id="nav-up" onclick="goUp()">↑</button>
            </div>
        </div>
        <div class="top-center-area"></div>
        <div class="top-right-area">
            <div class="breadcrumb-bar" id="breadcrumb"></div>
            <div class="view-toggle" id="viewToggle"><button data-view="grid" class="active">图标</button><button data-view="list">列表</button></div>
        </div>
    </div>
    <div id="tabs-bar"></div>
    <div class="content-area" id="contentArea">
        <div class="main-search-wrapper"><input type="text" class="main-search-box" id="mainSearchBox" placeholder="在此文件夹中搜索 (回车跨盘符全局搜索)"></div>
        <div class="file-container" id="fileContainer"></div>
    </div>
    <div id="context-menu"></div>
    <div id="history-menu"></div>
    <div id="modal-overlay"><div id="modal-box"><div id="modal-title">提示</div><div id="modal-content">内容</div><div id="modal-actions"><button id="modal-confirm-btn">确定</button><button id="modal-cancel-btn">取消</button></div></div></div>
`;

document.addEventListener('keydown', (e) => {
    if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && e.key === 'I')) e.preventDefault();
});
document.addEventListener('contextmenu', (e) => e.preventDefault());

function getActiveTab() {
    return state.tabs.find(t => t.id === state.activeTabId);
}

// Mac 菜单交互
document.querySelectorAll('.mac-menu-item').forEach(item => {
    item.onclick = (e) => {
        e.stopPropagation();
        document.querySelectorAll('.mac-menu-item').forEach(m => m.classList.remove('active'));
        item.classList.add('active');
    };
    item.querySelectorAll('.dropdown-item').forEach(dItem => {
        dItem.onclick = (e) => {
            e.stopPropagation(); 
            const action = dItem.dataset.action;
            handleMacMenuAction(action); 
            item.classList.remove('active');
        };
    });
});
document.addEventListener('click', () => {
    document.querySelectorAll('.mac-menu-item').forEach(m => m.classList.remove('active'));
    document.getElementById('history-menu').style.display = 'none';
});

// 导航按钮
function goBack() {
    const tab = getActiveTab();
    if (tab && tab.historyIdx > 0) {
        tab.historyIdx--;
        loadList(tab.history[tab.historyIdx], false);
    }
}
function goForward() {
    const tab = getActiveTab();
    if (tab && tab.historyIdx < tab.history.length - 1) {
        tab.historyIdx++;
        loadList(tab.history[tab.historyIdx], false);
    }
}
function goUp() {
    const tab = getActiveTab();
    if (!tab || !tab.currentPath) return;
    let path = tab.currentPath;
    let parentPath = path.substring(0, path.lastIndexOf('\\'));
    if (parentPath.length === 2 && parentPath.endsWith(':')) parentPath += '\\';
    if (parentPath === path) return;
    loadList(parentPath);
}
function toggleHistoryDropdown(e) {
    e.stopPropagation();
    const tab = getActiveTab();
    const menu = document.getElementById('history-menu');
    if (menu.style.display === 'block') { menu.style.display = 'none'; return; }
    let html = '';
    for (let i = 0; i < tab.history.length; i++) {
        const p = tab.history[i];
        const isCurrent = i === tab.historyIdx;
        const displayName = p === '' ? '我的电脑' : p.split('\\').pop();
        html += `<div class="menu-item ${isCurrent ? 'menu-disabled' : ''}" onclick="loadList('${p}', true); document.getElementById('history-menu').style.display='none';">${isCurrent ? '> ' : ''} ${displayName}</div>`;
    }
    if (!html) html = '<div class="menu-item menu-disabled">暂无历史记录</div>';
    menu.innerHTML = html;
    const rect = e.target.getBoundingClientRect();
    menu.style.left = rect.left + 'px';
    menu.style.top = (rect.bottom + 4) + 'px';
    menu.style.display = 'block';
}
function updateNavButtons() {
    const tab = getActiveTab();
    document.getElementById('nav-back').disabled = !tab || tab.historyIdx <= 0;
    document.getElementById('nav-forward').disabled = !tab || tab.historyIdx >= tab.history.length - 1;
    document.getElementById('nav-up').disabled = !tab || !tab.currentPath || tab.currentPath === '';
}

// Mac 下拉菜单动作
async function handleMacMenuAction(action) {
    const activeTab = getActiveTab();
    switch(action) {
        case 'newfolder': showInputModal('新建文件夹', '', (val) => createFolder(val)); break;
        case 'newtext': showInputModal('新建文本文档', '新建文本文档.txt', (val) => createTextFile(val)); break;
        case 'close': showModal('提示', '打包版可通过直接关闭黑窗退出。', false); break;
        case 'copy': if(state.selected) { copyFile(state.selected); } else showModal('提示', '请先单击选中一个文件。'); break;
        case 'paste': pasteFile(); break;
        case 'grid': state.viewMode='grid'; toggleViewUI(); renderContent(); break;
        case 'list': state.viewMode='list'; toggleViewUI(); renderContent(); break;
        case 'desktop':
        case 'downloads':
        case 'documents':
            const res = await apiFetch(`/api/get_special_path?name=${action}`);
            if(res.success) loadList(res.path); 
            else showModal('错误', `获取路径失败: ${res.error || '无法获取该特殊路径'}`);
            break;
        case 'about': showModal('关于', '自制文件资源管理器 v1.0\n米黄色风格，真实标签页/全局搜索。', false); break;
    }
}
function toggleViewUI() {
    document.querySelectorAll('#viewToggle button').forEach(b => b.classList.toggle('active', b.dataset.view === state.viewMode));
}

// 模态框控制
let modalCallback = null;
function showModal(title, message, isConfirm = false, callback = null) {
    const overlay = document.getElementById('modal-overlay');
    document.getElementById('modal-title').innerText = title;
    document.getElementById('modal-content').innerText = message;
    overlay.style.display = 'flex';
    const confirmBtn = document.getElementById('modal-confirm-btn');
    const cancelBtn = document.getElementById('modal-cancel-btn');
    if (isConfirm) {
        confirmBtn.style.display = 'block'; cancelBtn.style.display = 'block';
        modalCallback = callback;
        confirmBtn.onclick = () => { if(modalCallback) modalCallback(); hideModal(); };
        cancelBtn.onclick = hideModal;
    } else {
        confirmBtn.style.display = 'block'; cancelBtn.style.display = 'none';
        confirmBtn.onclick = hideModal;
    }
}
function hideModal() { document.getElementById('modal-overlay').style.display = 'none'; }
let inputCallback = null;
function showInputModal(title, defaultValue = '', callback = null) {
    const overlay = document.getElementById('modal-overlay');
    document.getElementById('modal-title').innerText = title;
    document.getElementById('modal-content').innerHTML = `<input type="text" id="modal-input" value="${defaultValue}" style="width:100%;padding:8px;margin-top:8px;border:2px solid #FFB800;border-radius:4px;outline:none;">`;
    overlay.style.display = 'flex';
    inputCallback = callback;
    const confirmBtn = document.getElementById('modal-confirm-btn');
    const cancelBtn = document.getElementById('modal-cancel-btn');
    confirmBtn.style.display = 'block'; cancelBtn.style.display = 'block';
    confirmBtn.onclick = () => {
        const val = document.getElementById('modal-input').value;
        if(inputCallback) inputCallback(val);
        hideModal();
    };
    cancelBtn.onclick = hideModal;
    setTimeout(() => document.getElementById('modal-input')?.focus(), 100);
}

// API 请求
async function apiFetch(url, options = {}) {
    try {
        const res = await fetch(url, options);
        return res.json();
    } catch (e) {
        showModal('网络错误', '无法连接到后端服务。'); return { success: false };
    }
}
async function loadList(path, pushHistory = true) {
    const data = await apiFetch(`/api/list?path=${encodeURIComponent(path)}`);
    if (data.success) {
        const tab = getActiveTab();
        if (!tab) return;
        if (pushHistory && path !== tab.currentPath) {
            tab.history = tab.history.slice(0, tab.historyIdx + 1);
            tab.history.push(path);
            tab.historyIdx = tab.history.length - 1;
        }
        tab.currentPath = data.current_path; 
        tab.items = data.items; 
        // 【核心修改】：接收后端的权限拒绝标记
        tab.is_permission_denied = data.permission_denied === true; 
        state.selected = null;
        document.getElementById('mainSearchBox').value = '';
        tab.title = (!tab.currentPath || tab.currentPath === '') ? '我的电脑' : tab.currentPath.split('\\').pop();
        updateNavButtons();
        renderAll();
    } else { 
        showModal('错误', data.error || '加载失败');
    }
}

// 标签页系统
function renderTabs() {
    const $tabsBar = document.getElementById('tabs-bar');
    let html = '';
    state.tabs.forEach(tab => {
        const isActive = tab.id === state.activeTabId;
        html += `<div class="tab-item ${isActive ? 'active' : ''}" onclick="switchTab(${tab.id})" title="${tab.title}"><span>${tab.title}</span><button class="tab-close" onclick="event.stopPropagation(); closeTab(${tab.id})">×</button></div>`;
    });
    html += `<button class="tab-add-btn" onclick="addTab()">+</button>`;
    $tabsBar.innerHTML = html;
}
function switchTab(id) {
    state.activeTabId = id;
    state.selected = null;
    document.getElementById('mainSearchBox').value = '';
    renderAll();
    updateNavButtons();
}
function addTab() {
    const newTab = createTab();
    state.tabs.push(newTab);
    state.activeTabId = newTab.id;
    state.selected = null;
    document.getElementById('mainSearchBox').value = '';
    renderAll();
    updateNavButtons();
}
function closeTab(id) {
    if (state.tabs.length <= 1) {
        const tab = state.tabs[0];
        Object.assign(tab, { title: '我的电脑', currentPath: '', history: [''], historyIdx: 0, items: [], is_permission_denied: false });
        state.activeTabId = tab.id;
        renderAll(); updateNavButtons();
        return;
    }
    const idx = state.tabs.findIndex(t => t.id === id);
    if (idx === -1) return;
    state.tabs.splice(idx, 1);
    if (id === state.activeTabId) {
        state.activeTabId = idx < state.tabs.length ? state.tabs[idx].id : state.tabs[idx - 1].id;
    }
    state.selected = null;
    document.getElementById('mainSearchBox').value = '';
    renderAll(); updateNavButtons();
}

// 渲染核心
function renderAll() { renderTabs(); renderBreadcrumb(); renderContent(); }

function renderBreadcrumb() {
    const $bread = document.getElementById('breadcrumb');
    const tab = getActiveTab();
    if (!tab || !tab.currentPath) { $bread.innerHTML = `<span>我的电脑</span>`; return; }
    const parts = tab.currentPath.split('\\').filter(p => p);
    let html = `<span onclick="loadList('')">我的电脑</span>`;
    let current = '';
    parts.forEach((p, i) => {
        if (i === 0) current = p.endsWith(':') ? p + '\\' : p;
        else current += '\\' + p;
        html += `<span class="sep">/</span><span onclick="loadList('${current}')">${p}</span>`;
    });
    $bread.innerHTML = html;
}

function renderContent(itemsToRender = null) {
    const $container = document.getElementById('fileContainer');
    const mode = state.viewMode; $container.innerHTML = '';
    const tab = getActiveTab();
    
    // 【核心修改】：如果当前标签页权限被拒绝，直接显示友善提示，绝不弹窗
    if (tab.is_permission_denied) {
        $container.innerHTML = '<div style="text-align:center;color:#999;margin-top:60px;">无权访问该文件夹 (系统权限限制)</div>';
        return;
    }

    let displayItems = itemsToRender !== null ? itemsToRender : tab.items;
    const keyword = document.getElementById('mainSearchBox').value.trim().toLowerCase();
    if (itemsToRender === null && keyword) {
        displayItems = tab.items.filter(i => i.name.toLowerCase().includes(keyword));
    }
    if (displayItems.length === 0) {
        $container.innerHTML = itemsToRender !== null ? '<div style="text-align:center;color:#999;margin-top:60px;">跨盘符搜索未找到匹配的全局文件</div>' : '<div style="text-align:center;color:#999;margin-top:60px;">此文件夹为空或未匹配到结果</div>';
        return;
    }
    const container = document.createElement('div');
    container.className = mode === 'grid' ? 'file-grid' : 'file-list';
    if (mode === 'list') {
        const header = document.createElement('div');
        header.className = 'list-header';
        header.innerHTML = `<div>名称</div><div>大小</div><div>修改时间</div>`;
        container.appendChild(header);
    }
    displayItems.forEach(item => {
        const div = document.createElement('div');
        const isSelected = state.selected === item.name;
        let iconEmoji = '📄'; 
        if (item.is_drive) iconEmoji = '💿';
        else if (item.is_dir) iconEmoji = '📁';
        if (mode === 'grid') {
            div.className = 'file-item-grid' + (isSelected ? ' selected' : '');
            div.innerHTML = `<div class="icon">${iconEmoji}</div><div class="name">${item.name}</div>`;
        } else {
            div.className = 'list-row' + (isSelected ? ' selected' : '');
            const size = item.is_dir ? '--' : formatSize(item.size);
            const time = new Date(item.mtime * 1000).toLocaleString();
            div.innerHTML = `<div><span class="icon">${iconEmoji}</span> ${item.name}</div><div>${size}</div><div>${time}</div>`;
        }
        div.onclick = (e) => { e.stopPropagation(); state.selected = item.name; renderContent(itemsToRender); };
        div.ondblclick = () => {
            if (item.is_dir) { let targetPath = item.path || (tab.currentPath ? tab.currentPath + '\\' + item.name : item.name); loadList(targetPath); }
            else {
                const filePath = item.path || (tab.currentPath ? tab.currentPath + '\\' + item.name : item.name);
                apiFetch('/api/open', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({filepath: filePath}) })
                    .then(data => { if(!data.success) showModal('错误', data.error || '无法打开该文件'); });
            }
        };
        div.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); state.selected = item.name; renderContent(itemsToRender); showContextMenu(e.clientX, e.clientY, item); };
        container.appendChild(div);
    });
    $container.appendChild(container);
}
function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return (bytes / Math.pow(k, i)).toFixed(1) + ' ' + sizes[i];
}

// 文件核心功能
function copyFile(name) {
    const tab = getActiveTab();
    const item = tab.items.find(i => i.name === name);
    if(!item) return;
    state.clipboard = { src_path: item.path, src_name: name, is_cut: false };
    showModal('复制', `已标记复制: ${name}`);
}
function cutFile(name) {
    const tab = getActiveTab();
    const item = tab.items.find(i => i.name === name);
    if(!item) return;
    state.clipboard = { src_path: item.path, src_name: name, is_cut: true };
    showModal('剪切', `已标记剪切: ${name}`);
}
async function pasteFile() {
    if (!state.clipboard) return showModal('粘贴', '剪贴板为空，请先复制或剪切文件。');
    const tab = getActiveTab();
    const res = await apiFetch('/api/copy', {
        method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ src_path: state.clipboard.src_path, dest_path: tab.currentPath, is_cut: state.clipboard.is_cut })
    });
    if (res.success) { state.clipboard = null; loadList(tab.currentPath); showModal('成功', '操作完成！'); } 
    else { showModal('错误', '粘贴失败: ' + res.error); }
}
function createFolder(name) {
    const tab = getActiveTab();
    if (name && name.trim()) {
        apiFetch('/api/mkdir', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({path: tab.currentPath, name: name.trim()}) })
            .then(data => { if (data.success) loadList(tab.currentPath); else showModal('错误', '创建失败: ' + data.error); });
    }
}
function createTextFile(name) {
    const tab = getActiveTab();
    if (name && name.trim()) {
        apiFetch('/api/new_text', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({path: tab.currentPath, name: name.trim()}) })
            .then(data => { if (data.success) loadList(tab.currentPath); else showModal('错误', '创建失败: ' + data.error); });
    }
}
function renameItem(oldName, newName) {
    const tab = getActiveTab();
    if (newName && newName.trim() && newName.trim() !== oldName) {
        apiFetch('/api/rename', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({path: tab.currentPath, old_name: oldName, new_name: newName.trim()}) })
            .then(data => { if (data.success) loadList(tab.currentPath); else showModal('错误', '重命名失败: ' + data.error); });
    }
}

// 纯文字右键菜单
function showContextMenu(x, y, item) {
    const menu = document.getElementById('context-menu');
    const isPasteDisabled = !state.clipboard ? 'menu-disabled' : '';
    menu.innerHTML = `
        <div class="menu-item">新建 <span style="float:right;font-size:10px;">▶</span>
            <div class="submenu">
                <div class="menu-item" data-action="newfolder">新建文件夹</div>
                <div class="menu-item" data-action="newtext">文本文档</div>
            </div>
        </div>
        <div class="menu-item">查看 <span style="float:right;font-size:10px;">▶</span>
            <div class="submenu">
                <div class="menu-item" data-action="grid">图标视图</div>
                <div class="menu-item" data-action="list">列表视图</div>
            </div>
        </div>
        <div class="menu-item">排序方式 <span style="float:right;font-size:10px;">▶</span>
            <div class="submenu">
                <div class="menu-item" data-action="sort_name">按名称</div>
                <div class="menu-item" data-action="sort_size">按大小</div>
                <div class="menu-item" data-action="sort_date">按修改日期</div>
            </div>
        </div>
        <div class="menu-divider"></div>
        <div class="menu-item" data-action="refresh">刷新</div>
        <div class="menu-divider"></div>
        ${item ? `
            <div class="menu-item" data-action="cut">剪切</div>
            <div class="menu-item" data-action="copy">复制</div>
            <div class="menu-item ${isPasteDisabled}" data-action="paste">粘贴</div>
            <div class="menu-divider"></div>
            <div class="menu-item" data-action="delete" style="color:#d32f2f;">删除</div>
            <div class="menu-item" data-action="rename">重命名</div>
            <div class="menu-divider"></div>
            <div class="menu-item" data-action="property">属性</div>
        ` : `<div class="menu-item ${isPasteDisabled}" data-action="paste">粘贴</div>`}
    `;
    menu.style.display = 'block';
    menu.style.left = Math.min(x, window.innerWidth - 200) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 400) + 'px';
    menu.querySelectorAll('.menu-item').forEach(el => {
        el.onclick = (e) => {
            e.stopPropagation();
            const action = el.dataset.action;
            if(action) {
                handleContextAction(action, item);
                menu.style.display = 'none';
            }
        };
    });
    document.onclick = () => { menu.style.display = 'none'; document.onclick = null; };
}

function handleContextAction(action, item) {
    const tab = getActiveTab();
    const path = tab.currentPath;
    const name = item ? item.name : '';
    switch(action) {
        case 'newfolder': showInputModal('新建文件夹', '', (val) => createFolder(val)); break;
        case 'newtext': showInputModal('新建文本文档', '新建文本文档.txt', (val) => createTextFile(val)); break;
        case 'refresh': loadList(path); break;
        case 'grid': state.viewMode='grid'; toggleViewUI(); renderContent(); break;
        case 'list': state.viewMode='list'; toggleViewUI(); renderContent(); break;
        case 'sort_name': tab.items.sort((a,b) => (a.is_dir === b.is_dir) ? a.name.localeCompare(b.name) : (a.is_dir ? -1 : 1)); renderContent(); break;
        case 'sort_size': tab.items.sort((a,b) => (a.is_dir === b.is_dir) ? (a.size - b.size) : (a.is_dir ? -1 : 1)); renderContent(); break;
        case 'sort_date': tab.items.sort((a,b) => (a.is_dir === b.is_dir) ? (b.mtime - a.mtime) : (a.is_dir ? -1 : 1)); renderContent(); break;
        case 'cut': cutFile(name); break;
        case 'copy': copyFile(name); break;
        case 'paste': pasteFile(); break;
        case 'delete':
            showModal('确认删除', `确定要删除 “${name}” 吗？`, true, () => {
                apiFetch('/api/delete', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({path, name}) })
                    .then(data => { if (data.success) loadList(path); else showModal('错误', '删除失败: ' + data.error); });
            }); break;
        case 'rename': showInputModal('重命名', name, (val) => renameItem(name, val)); break;
        case 'property':
            const filePath = item.path || path + '\\' + name;
            const size = item.is_dir ? '文件夹' : formatSize(item.size);
            const ctime = new Date(item.ctime * 1000).toLocaleString();
            const mtime = new Date(item.mtime * 1000).toLocaleString();
            showModal('属性', `名称: ${name}\n位置: ${filePath}\n大小: ${size}\n创建时间: ${ctime}\n修改时间: ${mtime}`, false); break;
    }
}

// 视图切换与全局搜索
document.getElementById('viewToggle').addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    document.querySelectorAll('#viewToggle button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.viewMode = btn.dataset.view; renderContent();
});

const $searchBox = document.getElementById('mainSearchBox');
$searchBox.addEventListener('input', () => { renderContent(); });
$searchBox.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
        const keyword = e.target.value.trim();
        const activeTab = getActiveTab();
        const currentPath = activeTab ? activeTab.currentPath : '';
        if(!keyword) { loadList(currentPath); return; }
        const container = document.getElementById('fileContainer');
        container.innerHTML = '<div style="text-align:center;color:#aaa;margin-top:40px;">正在跨盘符全局搜索（可能需要数秒），请稍候...</div>';
        const searchRes = await apiFetch(`/api/search?keyword=${encodeURIComponent(keyword)}&path=${encodeURIComponent(currentPath)}`);
        if (searchRes.success) {
            if (searchRes.items.length === 0) {
                container.innerHTML = '<div style="text-align:center;color:#999;margin-top:60px;">未找到匹配的全局文件</div>';
                return;
            }
            renderContent(searchRes.items);
        } else {
            showModal('错误', '全局搜索出错: ' + searchRes.error);
        }
    }
});

// 启动程序
loadList('');