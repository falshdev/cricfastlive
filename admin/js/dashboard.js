// ============================================================
//  CricFast Admin - Dashboard Controller
//  Uses Firebase Firestore for real-time CRUD operations.
//  NO server, NO JSON files required.
// ============================================================

import { AuthService, FirestoreService } from './firebase.js';

document.addEventListener('DOMContentLoaded', () => {

    // ── Track current section & its Firestore listener (for cleanup)
    let currentSection = 'streams';
    let currentUnsubscribe = null;

    // ── Section title map
    const titles = {
        highlights: 'Highlights Manager',
        categories: 'Category Manager',
        matches: 'Upcoming Matches Manager',
        banners: 'Banner Manager',
        streams: 'Live Streams Manager'
    };

    // ── Wait for auth before doing anything
    AuthService.onAuthChanged((user) => {
        if (!user) {
            window.location.href = 'login.html';
            return;
        }
        document.getElementById('adminName').textContent = user.email || 'Admin';
        loadSection('streams');  // Default section
    });

    // ── Navigation
    document.querySelectorAll('.menu-item[data-section]').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.getAttribute('data-section');

            document.querySelectorAll('.menu-item').forEach(i => i.classList.remove('active'));
            item.classList.add('active');
            document.getElementById('currentSectionTitle').textContent = titles[section];

            loadSection(section);

            if (window.innerWidth <= 768) {
                document.getElementById('sidebar').classList.remove('open');
            }
        });
    });

    document.getElementById('menuToggle').addEventListener('click', () => {
        document.getElementById('sidebar').classList.toggle('open');
    });

    document.getElementById('logoutBtn').addEventListener('click', () => AuthService.logout());

    // ── Close modal
    document.getElementById('closeModal').onclick = () => {
        document.getElementById('modalOverlay').style.display = 'none';
    };

    // ============================================================
    //  SECTION LOADER — sets up a real-time listener per section
    // ============================================================
    function loadSection(section) {
        currentSection = section;
        const container = document.getElementById('managerContent');
        container.innerHTML = '<div style="padding:2rem;color:var(--text-muted)">Loading from Firestore…</div>';

        // Unsubscribe from previous listener
        if (currentUnsubscribe) {
            currentUnsubscribe();
            currentUnsubscribe = null;
        }

        if (section === 'streams') {
            currentUnsubscribe = FirestoreService.listenStreams(data => {
                container.innerHTML = renderStreamsManager(data);
                attachStreamsListeners(data);
            });
        } else if (section === 'highlights') {
            currentUnsubscribe = FirestoreService.listenHighlights(data => {
                container.innerHTML = renderHighlightsManager(data);
                attachGenericListeners('highlights', data);
            });
        } else if (section === 'categories') {
            currentUnsubscribe = FirestoreService.listenCategories(data => {
                container.innerHTML = renderCategoriesManager(data);
                attachGenericListeners('categories', data);
            });
        } else if (section === 'matches') {
            currentUnsubscribe = FirestoreService.listenMatches(data => {
                container.innerHTML = renderMatchesManager(data);
                attachGenericListeners('matches', data);
            });
        } else if (section === 'banners') {
            currentUnsubscribe = FirestoreService.listenBanners(data => {
                container.innerHTML = renderBannersManager(data);
                attachGenericListeners('banners', data);
            });
        }
    }

    // ============================================================
    //  LIVE STREAM  (single document: live/current)
    // ============================================================
    async function loadLiveSection(container) {
        let liveDoc = { title: '', embed: '' };
        try {
            const docs = await FirestoreService.getLive();
            const cur = docs.find(d => d.id === 'current');
            if (cur) liveDoc = cur;
        } catch (e) {
            console.warn('Could not fetch live doc:', e);
        }

        container.innerHTML = `
            <div class="content-card">
                <div class="card-header">
                    <h3>Current Live Stream</h3>
                    <span style="font-size:0.75rem;color:var(--text-muted)">Saved to Firestore: <b>live/current</b></span>
                </div>
                <div class="card-body">
                    <form id="liveStreamForm">
                        <div class="form-group">
                            <label>Live Title</label>
                            <input type="text" class="form-control" name="title" value="${escHtml(liveDoc.title || '')}" required>
                        </div>
                        <div class="form-group">
                            <label>Iframe Embed Code</label>
                            <textarea class="form-control" name="embed" rows="6" required placeholder="Paste iframe embed code here...">${escHtml(liveDoc.embed || '')}</textarea>
                        </div>
                        <button type="submit" class="btn">Update Live Stream</button>
                    </form>
                </div>
            </div>
        `;

        document.getElementById('liveStreamForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const btn = e.target.querySelector('button[type=submit]');
            btn.disabled = true;
            btn.textContent = 'Saving…';
            try {
                await FirestoreService.setLive({
                    title: fd.get('title'),
                    embed: fd.get('embed')
                });
                showToast('Live stream updated in Firestore!');
            } catch (err) {
                showToast('Error: ' + err.message, true);
            } finally {
                btn.disabled = false;
                btn.textContent = 'Update Live Stream';
            }
        });
    }

    // ============================================================
    //  STREAMS RENDERER
    // ============================================================
    function renderStreamsManager(data) {
        return `
            <div class="header-row">
                <div></div>
                <button class="btn btn-sm" id="addItemBtn"><i class="fa-solid fa-plus"></i> Add Stream</button>
            </div>
            <div class="content-card">
                <div class="card-header">
                    <h3>Live Streams</h3>
                    <span style="font-size:0.75rem;color:var(--text-muted)">Collection: <b>streams</b></span>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>Order</th>
                            <th>Name</th>
                            <th>Title</th>
                            <th>Active</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.length === 0 ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:2rem">No streams yet. Click "Add Stream" to create one.</td></tr>` : ''}
                        ${data.map(s => `
                            <tr>
                                <td>${s.order ?? 0}</td>
                                <td>${escHtml(s.name)}</td>
                                <td>${escHtml(s.title)}</td>
                                <td>
                                    <button class="toggle-btn ${s.active ? 'active' : ''}" data-id="${s.id}" data-active="${s.active}" title="${s.active ? 'Click to deactivate' : 'Click to activate'}">
                                        ${s.active
                                            ? '<i class="fa-solid fa-circle-check" style="color:#10B981"></i> On'
                                            : '<i class="fa-solid fa-circle-xmark" style="color:var(--accent)"></i> Off'}
                                    </button>
                                </td>
                                <td class="actions">
                                    <button class="btn btn-sm btn-outline edit-btn" data-id="${s.id}">Edit</button>
                                    <button class="btn btn-sm btn-outline delete-btn" data-id="${s.id}" style="color:var(--accent)">Delete</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function attachStreamsListeners(data) {
        document.getElementById('addItemBtn')?.addEventListener('click', () =>
            showStreamModal(null)
        );

        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const item = data.find(s => s.id === btn.dataset.id);
                showStreamModal(item);
            });
        });

        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (confirm('Delete this stream from Firestore?')) {
                    try {
                        await FirestoreService.deleteStream(btn.dataset.id);
                        showToast('Stream deleted.');
                    } catch (e) {
                        showToast('Error: ' + e.message, true);
                    }
                }
            });
        });

        document.querySelectorAll('.toggle-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const currentActive = btn.dataset.active === 'true';
                try {
                    await FirestoreService.toggleStream(btn.dataset.id, currentActive);
                    showToast(`Stream ${currentActive ? 'deactivated' : 'activated'}.`);
                } catch (e) {
                    showToast('Error: ' + e.message, true);
                }
            });
        });
    }

    function showStreamModal(item) {
        const isEdit = item !== null;
        document.getElementById('modalTitle').textContent = isEdit ? 'Edit Stream' : 'Add Stream';
        document.getElementById('modalOverlay').style.display = 'flex';

        document.getElementById('editForm').innerHTML = `
            <div class="form-group"><label>Stream Name (Button Label)</label>
                <input type="text" name="name" class="form-control" value="${escHtml(item?.name || '')}" required></div>
            <div class="form-group"><label>Live Title (Header)</label>
                <input type="text" name="title" class="form-control" value="${escHtml(item?.title || '')}" required></div>
            <div class="form-group"><label>Iframe Embed Code</label>
                <textarea name="embedCode" class="form-control" rows="6" required placeholder="Paste iframe embed code here...">${escHtml(item?.embedCode || item?.url || '')}</textarea></div>
            <div class="form-group"><label>Order (lower = first)</label>
                <input type="number" name="order" class="form-control" value="${item?.order ?? 1}" required></div>
            <div class="form-group" style="display:flex;align-items:center;gap:10px">
                <input type="checkbox" name="active" id="activeCheck" ${item === null || item?.active ? 'checked' : ''}>
                <label for="activeCheck" style="margin:0">Active (Show on App)</label>
            </div>
            <button type="submit" class="btn">Save Stream</button>
        `;

        document.getElementById('editForm').onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const btn = e.target.querySelector('button[type=submit]');
            btn.disabled = true;
            btn.textContent = 'Saving…';

            const payload = {
                name: fd.get('name'),
                title: fd.get('title'),
                embedCode: fd.get('embedCode'),
                order: parseInt(fd.get('order')) || 1,
                active: fd.get('active') === 'on'
            };

            try {
                if (isEdit) {
                    await FirestoreService.updateStream(item.id, payload);
                    showToast('Stream updated in Firestore!');
                } else {
                    await FirestoreService.addStream(payload);
                    showToast('Stream added to Firestore!');
                }
                document.getElementById('modalOverlay').style.display = 'none';
            } catch (err) {
                showToast('Error: ' + err.message, true);
            } finally {
                btn.disabled = false;
                btn.textContent = 'Save to Firestore';
            }
        };
    }

    // ============================================================
    //  HIGHLIGHTS
    // ============================================================
    function renderHighlightsManager(data) {
        return `
            <div class="header-row">
                <div></div>
                <button class="btn btn-sm" id="addItemBtn"><i class="fa-solid fa-plus"></i> Add Highlight</button>
            </div>
            <div class="content-card">
                <div class="card-header">
                    <h3>Highlights</h3>
                    <span style="font-size:0.75rem;color:var(--text-muted)">Collection: <b>highlights</b></span>
                </div>
                <table>
                    <thead>
                        <tr><th>Thumbnail</th><th>Title</th><th>Category</th><th>Date</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                        ${data.length === 0 ? `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:2rem">No highlights yet.</td></tr>` : ''}
                        ${data.map(h => `
                            <tr>
                                <td><img src="${escHtml(h.thumbnailUrl || h.thumbnail || '')}" width="60" style="border-radius:4px;object-fit:cover;height:40px" onerror="this.style.display='none'"></td>
                                <td>${escHtml(h.title)}</td>
                                <td>${escHtml(h.category)}</td>
                                <td>${escHtml(h.date || '')}</td>
                                <td class="actions">
                                    <button class="btn btn-sm btn-outline edit-btn" data-id="${h.id}">Edit</button>
                                    <button class="btn btn-sm btn-outline delete-btn" data-id="${h.id}" style="color:var(--accent)">Delete</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // ============================================================
    //  CATEGORIES
    // ============================================================
    function renderCategoriesManager(data) {
        return `
            <div class="header-row">
                <div></div>
                <button class="btn btn-sm" id="addItemBtn"><i class="fa-solid fa-plus"></i> Add Category</button>
            </div>
            <div class="content-card">
                <div class="card-header">
                    <h3>Categories</h3>
                    <span style="font-size:0.75rem;color:var(--text-muted)">Collection: <b>categories</b></span>
                </div>
                <table>
                    <thead>
                        <tr><th>Name</th><th>Order</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                        ${data.length === 0 ? `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:2rem">No categories yet.</td></tr>` : ''}
                        ${data.map(c => `
                            <tr>
                                <td>${escHtml(c.name)}</td>
                                <td>${c.order ?? 0}</td>
                                <td class="actions">
                                    <button class="btn btn-sm btn-outline edit-btn" data-id="${c.id}">Edit</button>
                                    <button class="btn btn-sm btn-outline delete-btn" data-id="${c.id}" style="color:var(--accent)">Delete</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // ============================================================
    //  MATCHES
    // ============================================================
    function renderMatchesManager(data) {
        return `
            <div class="header-row">
                <div></div>
                <button class="btn btn-sm" id="addItemBtn"><i class="fa-solid fa-plus"></i> Add Match</button>
            </div>
            <div class="content-card">
                <div class="card-header">
                    <h3>Upcoming Matches</h3>
                    <span style="font-size:0.75rem;color:var(--text-muted)">Collection: <b>matches</b></span>
                </div>
                <table>
                    <thead>
                        <tr><th>Match</th><th>Series</th><th>Date / Time</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                        ${data.length === 0 ? `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:2rem">No matches yet.</td></tr>` : ''}
                        ${data.map(m => `
                            <tr>
                                <td>
                                    <div style="display:flex;align-items:center;gap:8px">
                                        <img src="${escHtml(m.teamALogo)}" width="24" height="24" style="border-radius:50%;object-fit:cover" onerror="this.style.display='none'">
                                        <span>${escHtml(m.teamA)}</span>
                                        <span style="color:var(--text-muted);font-size:0.75rem">vs</span>
                                        <img src="${escHtml(m.teamBLogo)}" width="24" height="24" style="border-radius:50%;object-fit:cover" onerror="this.style.display='none'">
                                        <span>${escHtml(m.teamB)}</span>
                                    </div>
                                </td>
                                <td>${escHtml(m.series)}</td>
                                <td>${escHtml(m.date)} | ${escHtml(m.time)}</td>
                                <td class="actions">
                                    <button class="btn btn-sm btn-outline edit-btn" data-id="${m.id}">Edit</button>
                                    <button class="btn btn-sm btn-outline delete-btn" data-id="${m.id}" style="color:var(--accent)">Delete</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // ============================================================
    //  BANNERS
    // ============================================================
    function renderBannersManager(data) {
        return `
            <div class="header-row">
                <div></div>
                <button class="btn btn-sm" id="addItemBtn"><i class="fa-solid fa-plus"></i> Add Banner</button>
            </div>
            <div class="content-card">
                <div class="card-header">
                    <h3>Banners</h3>
                    <span style="font-size:0.75rem;color:var(--text-muted)">Collection: <b>banners</b></span>
                </div>
                <table>
                    <thead>
                        <tr><th>Image</th><th>Title</th><th>Link</th><th>Actions</th></tr>
                    </thead>
                    <tbody>
                        ${data.length === 0 ? `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:2rem">No banners yet.</td></tr>` : ''}
                        ${data.map(b => `
                            <tr>
                                <td><img src="${escHtml(b.image)}" width="100" style="border-radius:4px;object-fit:cover;height:48px" onerror="this.style.display='none'"></td>
                                <td>${escHtml(b.title)}</td>
                                <td><a href="${escHtml(b.link)}" target="_blank" style="color:var(--text-muted)">${escHtml(b.link)}</a></td>
                                <td class="actions">
                                    <button class="btn btn-sm btn-outline edit-btn" data-id="${b.id}">Edit</button>
                                    <button class="btn btn-sm btn-outline delete-btn" data-id="${b.id}" style="color:var(--accent)">Delete</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // ============================================================
    //  GENERIC ADD/EDIT/DELETE LISTENERS (for non-streams sections)
    // ============================================================
    function attachGenericListeners(section, data) {
        document.getElementById('addItemBtn')?.addEventListener('click', () =>
            showGenericModal(section, null, data)
        );
        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const item = data.find(d => d.id === btn.dataset.id);
                showGenericModal(section, item, data);
            });
        });
        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (confirm(`Delete this ${section.slice(0, -1)} from Firestore?`)) {
                    try {
                        await FirestoreService.delete(section, btn.dataset.id);
                        showToast('Deleted successfully.');
                    } catch (e) {
                        showToast('Error: ' + e.message, true);
                    }
                }
            });
        });
    }

    function showGenericModal(section, item, allData) {
        const isEdit = item !== null;
        document.getElementById('modalTitle').textContent = isEdit
            ? `Edit ${section.slice(0, -1)}`
            : `Add ${section.slice(0, -1)}`;
        document.getElementById('modalOverlay').style.display = 'flex';

        let formHtml = '';
        if (section === 'highlights') {
            formHtml = `
                <div class="form-group"><label>Title</label><input type="text" name="title" class="form-control" value="${escHtml(item?.title || '')}" required></div>
                <div class="form-group"><label>Thumbnail URL</label><input type="url" name="thumbnailUrl" class="form-control" value="${escHtml(item?.thumbnailUrl || item?.thumbnail || '')}" required></div>
                <div class="form-group"><label>Iframe Embed Code</label><textarea name="embedCode" class="form-control" rows="6" required placeholder="Paste iframe embed code here...">${escHtml(item?.embedCode || item?.video || '')}</textarea></div>
                <div class="form-group"><label>Category</label><input type="text" name="category" class="form-control" value="${escHtml(item?.category || '')}" required></div>
                <div class="form-group"><label>Date (e.g. 2025-03-15)</label><input type="text" name="date" class="form-control" value="${escHtml(item?.date || '')}"></div>
            `;
        } else if (section === 'categories') {
            formHtml = `
                <div class="form-group"><label>Category Name</label><input type="text" name="name" class="form-control" value="${escHtml(item?.name || '')}" required></div>
                <div class="form-group"><label>Order</label><input type="number" name="order" class="form-control" value="${item?.order ?? 0}"></div>
            `;
        } else if (section === 'matches') {
            formHtml = `
                <div class="form-group"><label>Team A Name</label><input type="text" name="teamA" class="form-control" value="${escHtml(item?.teamA || '')}" required></div>
                <div class="form-group"><label>Team A Logo URL</label><input type="url" name="teamALogo" class="form-control" value="${escHtml(item?.teamALogo || '')}" placeholder="https://..."></div>
                <div class="form-group"><label>Team B Name</label><input type="text" name="teamB" class="form-control" value="${escHtml(item?.teamB || '')}" required></div>
                <div class="form-group"><label>Team B Logo URL</label><input type="url" name="teamBLogo" class="form-control" value="${escHtml(item?.teamBLogo || '')}" placeholder="https://..."></div>
                <div class="form-group"><label>Date (e.g. 15 March, 2025)</label><input type="text" name="date" class="form-control" value="${escHtml(item?.date || '')}" required></div>
                <div class="form-group"><label>Time (e.g. 07:30 PM)</label><input type="text" name="time" class="form-control" value="${escHtml(item?.time || '')}" required></div>
                <div class="form-group"><label>Series Name</label><input type="text" name="series" class="form-control" value="${escHtml(item?.series || '')}" required></div>
            `;
        } else if (section === 'banners') {
            formHtml = `
                <div class="form-group"><label>Title</label><input type="text" name="title" class="form-control" value="${escHtml(item?.title || '')}" required></div>
                <div class="form-group"><label>Image URL</label><input type="url" name="image" class="form-control" value="${escHtml(item?.image || '')}" required></div>
                <div class="form-group"><label>Link / URL</label><input type="url" name="link" class="form-control" value="${escHtml(item?.link || '')}"></div>
            `;
        }

        document.getElementById('editForm').innerHTML = formHtml + '<button type="submit" class="btn">Save to Firestore</button>';

        document.getElementById('editForm').onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const btn = e.target.querySelector('button[type=submit]');
            btn.disabled = true;
            btn.textContent = 'Saving…';

            const payload = {};
            fd.forEach((v, k) => {
                payload[k] = v;
            });

            // Coerce number fields
            if (payload.order !== undefined) payload.order = parseInt(payload.order) || 0;

            try {
                if (isEdit) {
                    await FirestoreService.update(section, item.id, payload);
                    showToast('Updated in Firestore!');
                } else {
                    await FirestoreService.add(section, payload);
                    showToast('Added to Firestore!');
                }
                document.getElementById('modalOverlay').style.display = 'none';
            } catch (err) {
                showToast('Error: ' + err.message, true);
            } finally {
                btn.disabled = false;
                btn.textContent = 'Save to Firestore';
            }
        };
    }

    // ============================================================
    //  UTILITIES
    // ============================================================
    function escHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function showToast(msg, isError = false) {
        let toast = document.getElementById('adminToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'adminToast';
            toast.style.cssText = `
                position:fixed; bottom:24px; right:24px; z-index:9999;
                background:${isError ? '#EF4444' : '#10B981'}; color:#fff;
                padding:0.875rem 1.5rem; border-radius:0.75rem;
                font-size:0.9rem; font-weight:500;
                box-shadow:0 4px 20px rgba(0,0,0,0.4);
                transition:opacity 0.3s ease; opacity:0;
            `;
            document.body.appendChild(toast);
        }
        toast.style.background = isError ? '#EF4444' : '#10B981';
        toast.textContent = msg;
        toast.style.opacity = '1';
        setTimeout(() => { toast.style.opacity = '0'; }, 3000);
    }
});
