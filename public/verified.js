function initVerifiedReportsPage() {
    const API_BASE = window.RESQ_API_BASE || (
        ['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.port === '5501'
            ? 'http://localhost:5000/api'
            : '/api'
    );
    const SERVER_BASE = API_BASE.replace(/\/api\/?$/, '');

    // 1. THEME PERSISTENCE & DARK MODE TOGGLE

    const themeToggleBtn = document.getElementById('theme-toggle');
    const savedTheme = localStorage.getItem('resq_theme') || 'light';

    function applyTheme(theme) {
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
        localStorage.setItem('resq_theme', theme);
    }

    if (savedTheme === 'dark') {
        applyTheme('dark');
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            applyTheme(isDark ? 'light' : 'dark');
        });
    }

    // 2. TOAST NOTIFICATION UTILITY

    const toastContainer = document.getElementById('toast-container');

    function showToast(title, message, type = 'info') {
        if (!toastContainer) return;
        const icons = { success: '✓', warning: '⚠', info: 'ℹ' };

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <div class="toast-icon">${icons[type] || 'ℹ'}</div>
            <div class="toast-content">
                <b>${title}</b>
                <p>${message}</p>
            </div>
        `;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(100%)';
            setTimeout(() => toast.remove(), 320);
        }, 3800);
    }

    // 3. SIDEBAR COLLAPSE & ACCOUNT DROPDOWN

    const sidebarCollapseBtn = document.getElementById('sidebar-collapse-btn');
    const navLinks = document.querySelectorAll('.nav a');

    if (sidebarCollapseBtn) {
        sidebarCollapseBtn.addEventListener('click', () => {
            const collapsed = document.body.classList.toggle('sidebar-collapsed');
            sidebarCollapseBtn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
            sidebarCollapseBtn.setAttribute('title', collapsed ? 'Expand sidebar' : 'Collapse sidebar');

            navLinks.forEach(link => {
                const label = link.textContent.trim().replace(/\s+/g, ' ');
                link.setAttribute('title', label);
            });
        });
    }

    const accountToggle = document.getElementById('account-menu-toggle');
    const accountMenu = document.getElementById('account-menu');

    if (accountToggle && accountMenu) {
        accountToggle.addEventListener('click', (event) => {
            event.stopPropagation();
            const open = accountMenu.hidden;
            accountMenu.hidden = !open;
            accountToggle.setAttribute('aria-expanded', String(open));
        });

        document.addEventListener('click', (event) => {
            if (!event.target.closest('.account-menu-wrap')) {
                accountMenu.hidden = true;
                accountToggle.setAttribute('aria-expanded', 'false');
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !accountMenu.hidden) {
                accountMenu.hidden = true;
                accountToggle.setAttribute('aria-expanded', 'false');
                accountToggle.focus();
            }
        });
    }

    // 4. VERIFIED REPORTS DATASET (BATANGAS PROVINCE)
    const verifiedReports = [];

    // 5. FILTERING, SEARCH & TABLE RENDERING

    const tableBody = document.getElementById('verified-table-body');
    const emptyState = document.getElementById('empty-ledger-state');
    const countLabel = document.getElementById('ledger-count-label');
    const searchInput = document.getElementById('verified-search');
    const decisionFilter = document.getElementById('decision-filter');
    const sevTabs = document.querySelectorAll('.ledger-toolbar .tabs button');
    const resetBtn = document.getElementById('btn-reset-filters');

    const state = {
        severity: 'all',
        decision: 'all',
        query: ''
    };
    let reportLoadError = '';
    let pendingReportCount = 0;

    const sevLabels = {
        sev: 'Severe',
        mod: 'Moderate',
        min: 'Minor'
    };

    function getFilteredReports() {
        return verifiedReports.filter(item => {
            if (state.severity !== 'all' && item.severity !== state.severity) return false;
            if (state.decision !== 'all' && item.decision !== state.decision) return false;

            if (state.query) {
                const q = state.query.toLowerCase();
                const haystack = `${item.id} ${item.brgy} ${item.municipality} ${item.title} ${item.desc} ${item.officer} ${item.role}`.toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }

    function renderTable() {
        if (!tableBody) return;
        const rows = getFilteredReports();
        const footerSummary = document.getElementById('ledger-footer-summary');
        if (footerSummary) {
            footerSummary.textContent = reportLoadError
                ? 'Live report updates are unavailable; displayed records may be out of date.'
                : 'Verified report counts are based on records currently loaded from the server.';
        }
        const counts = { sev: 0, mod: 0, min: 0 };
        verifiedReports.forEach(item => {
            if (Object.prototype.hasOwnProperty.call(counts, item.severity)) counts[item.severity]++;
        });
        const metricSevere = document.getElementById('v-metric-sev');
        const metricModerate = document.getElementById('v-metric-mod');
        const metricMinor = document.getElementById('v-metric-min');
        const metricTotal = document.getElementById('v-metric-total');
        const navQueueCount = document.getElementById('nav-queue-count');
        const navVerifiedRate = document.getElementById('nav-verified-rate');
        if (metricSevere) metricSevere.textContent = counts.sev;
        if (metricModerate) metricModerate.textContent = counts.mod;
        if (metricMinor) metricMinor.textContent = counts.min;
        if (metricTotal) metricTotal.textContent = verifiedReports.length;
        if (navQueueCount) navQueueCount.textContent = pendingReportCount;
        const totalReports = verifiedReports.length + pendingReportCount;
        if (navVerifiedRate) {
            navVerifiedRate.textContent = `${totalReports ? Math.round((verifiedReports.length / totalReports) * 100) : 0}%`;
        }

        const allTabBtn = document.querySelector('.ledger-toolbar .tabs button[data-sev="all"]');
        if (allTabBtn) {
            allTabBtn.textContent = `All (${verifiedReports.length})`;
        }

        if (countLabel) {
            countLabel.textContent = `Showing ${rows.length} of ${verifiedReports.length} verified records`;
        }

        if (rows.length === 0) {
            tableBody.innerHTML = '';
            if (emptyState) {
                emptyState.hidden = false;
                const title = emptyState.querySelector('strong');
                const detail = emptyState.querySelectorAll('p')[1];
                if (title) title.textContent = reportLoadError
                    ? 'Verified reports are currently unavailable.'
                    : verifiedReports.length
                        ? 'No verified reports match your current filters.'
                        : 'No verified reports yet.';
                if (detail) detail.textContent = reportLoadError
                    || (verifiedReports.length
                        ? 'Try clearing the search query or switching back to all severity levels.'
                        : 'Reports will appear here after an admin verifies them.');
                if (resetBtn) resetBtn.hidden = verifiedReports.length === 0;
            }
            return;
        }

        if (emptyState) emptyState.hidden = true;
        if (resetBtn) resetBtn.hidden = false;

        tableBody.innerHTML = rows.map(item => {
            const sevText = sevLabels[item.severity] || 'Not recorded';
            const decisionHtml = item.decision === 'confirmed'
                ? `<span class="decision-badge confirmed">✓ AI Confirmed</span>
                   <span class="decision-sub">AI: ${item.aiInitial} (${item.aiScore})</span>`
                : item.decision === 'reclassified'
                    ? `<span class="decision-badge reclassified">↻ Reclassified</span>
                       <span class="decision-sub">From ${item.aiInitial} (${item.aiScore})</span>`
                    : '<span class="decision-badge">Decision not recorded</span>';

            return `
                <tr data-report-id="${item.id}">
                    <td><span class="rpt-id">${item.id}</span></td>
                    <td>
                        <div class="evidence-cell">
                            <div class="mini-thumb${item.photoUrl ? ' has-photo' : ''}">${item.photoUrl ? `<img src="${item.photoUrl}" alt="${item.tag}" loading="lazy" />` : `<span>${item.tag}</span>`}</div>
                            <div class="evidence-text">
                                <b>${item.title}</b>
                                <span>${item.role}</span>
                            </div>
                        </div>
                    </td>
                    <td>
                        <div class="brgy-cell">
                            <b>${item.brgy}</b>
                            <small>${item.municipality || 'Municipality not recorded'}</small>
                        </div>
                    </td>
                    <td><span class="sev-pill ${item.severity}">${sevText}</span></td>
                    <td><div class="decision-cell">${decisionHtml}</div></td>
                    <td>
                        <div class="officer-cell">
                            <b>${item.officer}</b>
                            <small>MDRRMO Ops</small>
                        </div>
                    </td>
                    <td><span class="time-cell">${item.timestamp}</span></td>
                    <td class="col-right">
                        <button type="button" class="btn-inspect" data-inspect-id="${item.id}">
                            <svg class="i"><use href="#eye" /></svg> Inspect
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        tableBody.querySelectorAll('.mini-thumb img').forEach(image => {
            image.addEventListener('error', () => {
                const unavailable = document.createElement('span');
                unavailable.className = 'photo-unavailable';
                unavailable.textContent = 'Photo unavailable';
                image.replaceWith(unavailable);
            }, { once: true });
        });
    }

    sevTabs.forEach(btn => {
        btn.addEventListener('click', () => {
            sevTabs.forEach(b => {
                b.classList.remove('on');
                b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
            });
            btn.classList.add('on');
            state.severity = btn.getAttribute('data-sev') || 'all';
            renderTable();
        });
    });

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            state.query = e.target.value.trim();
            renderTable();
        });
    }

    if (decisionFilter) {
        decisionFilter.addEventListener('change', (e) => {
            state.decision = e.target.value;
            renderTable();
        });
    }

    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            state.severity = 'all';
            state.decision = 'all';
            state.query = '';

            if (searchInput) searchInput.value = '';
            if (decisionFilter) decisionFilter.value = 'all';

            sevTabs.forEach(b => {
                const isAll = b.getAttribute('data-sev') === 'all';
                b.classList.toggle('on', isAll);
                b.setAttribute('aria-selected', String(isAll));
            });

            renderTable();
        });
    }

    // 6. REPORT INSPECTION MODAL

    const detailModal = document.getElementById('modal-report-detail');
    const closeDetailBtn = document.getElementById('btn-close-detail');
    const closeDetailFootBtn = document.getElementById('btn-close-detail-foot');
    const printSingleBtn = document.getElementById('btn-print-single');

    function openDetailModal(reportId) {
        const item = verifiedReports.find(r => r.id === reportId);
        if (!item || !detailModal) return;

        document.getElementById('detail-report-id').textContent = item.id;
        document.getElementById('detail-subtitle').textContent = `${item.brgy} • ${item.municipality || 'Municipality not recorded'}`;
        const detailLocation = document.getElementById('detail-location');
        if (detailLocation) {
            const coordsText = item.coords
                ? `${item.coords[0].toFixed(6)}, ${item.coords[1].toFixed(6)}`
                : 'Exact coordinates unavailable';
            detailLocation.textContent = `${item.location || 'Location description unavailable'} • ${coordsText}`;
        }
        const thumbLabel = document.getElementById('detail-thumb-label');
        const thumbBox = thumbLabel ? thumbLabel.closest('.detail-thumb-box') : null;
        if (thumbBox && thumbLabel) {
            if (item.photoUrl) {
                thumbBox.classList.add('has-photo');
                thumbLabel.innerHTML = `<img src="${item.photoUrl}" alt="Verified Evidence Photo" />`;
                const thumbnail = thumbLabel.querySelector('img');
                thumbnail.addEventListener('error', () => {
                    thumbBox.classList.remove('has-photo');
                    thumbLabel.textContent = 'Photo unavailable';
                }, { once: true });
            } else {
                thumbBox.classList.remove('has-photo');
                thumbLabel.textContent = item.tag;
            }
        }
        const evidencePanel = document.getElementById('detail-evidence-panel');
        const evidencePhoto = document.getElementById('detail-evidence-photo');
        const evidenceEmpty = document.getElementById('detail-evidence-empty');
        if (evidencePanel && evidencePhoto && evidenceEmpty) {
            evidencePanel.hidden = false;
            evidencePhoto.hidden = !item.photoUrl;
            evidenceEmpty.hidden = Boolean(item.photoUrl);
            if (item.photoUrl) {
                evidencePhoto.src = item.photoUrl;
                evidencePhoto.alt = `Evidence photo for ${item.id}`;
                evidencePhoto.onerror = () => {
                    evidencePhoto.hidden = true;
                    evidencePhoto.removeAttribute('src');
                    evidenceEmpty.textContent = 'Evidence photo file is unavailable.';
                    evidenceEmpty.hidden = false;
                };
            } else {
                evidencePhoto.removeAttribute('src');
            }
        }
        document.getElementById('detail-incident-title').textContent = item.title;
        document.getElementById('detail-incident-desc').textContent = item.desc;
        document.getElementById('detail-source').textContent = item.role;
        document.getElementById('detail-ai-pred').textContent = `${item.aiInitial} (${item.aiScore} confidence)`;
        document.getElementById('detail-decision').textContent = item.decision === 'confirmed'
            ? `Confirmed as ${sevLabels[item.severity] || 'Not recorded'}`
            : item.decision === 'reclassified'
                ? `Reclassified from ${item.aiInitial} to ${sevLabels[item.severity] || 'Not recorded'}`
                : 'Decision not recorded';
        document.getElementById('detail-officer-time').textContent = `${item.officer} • ${item.timestamp}`;
        document.getElementById('detail-officer-notes').textContent = item.notes;

        const badgesEl = document.getElementById('detail-badges');
        badgesEl.innerHTML = `
            <span class="sev-pill ${item.severity}">${sevLabels[item.severity]}</span>
            <span class="decision-badge ${item.decision}">${item.decision === 'confirmed' ? '✓ AI Confirmed' : '↻ Officer Reclassified'}</span>
        `;

        detailModal.style.display = 'flex';
    }

    if (tableBody) {
        tableBody.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-inspect-id]');
            if (btn) {
                openDetailModal(btn.getAttribute('data-inspect-id'));
            }
        });
    }

    if (closeDetailBtn) closeDetailBtn.addEventListener('click', () => detailModal.style.display = 'none');
    if (closeDetailFootBtn) closeDetailFootBtn.addEventListener('click', () => detailModal.style.display = 'none');

    if (printSingleBtn) {
        printSingleBtn.addEventListener('click', () => {
            showToast('Verification Sheet Ready', 'Prepared individual DRRMO verification sheet for printing.', 'success');
            window.print();
        });
    }

    // 7. SITREP MODAL & CSV EXPORT

    const btnOpenSitrep = document.getElementById('btn-open-sitrep');
    const modalSitrep = document.getElementById('modal-sitrep-preview');
    const btnCloseSitrep = document.getElementById('btn-close-sitrep');
    const btnCancelSitrep = document.getElementById('btn-cancel-sitrep');
    const btnPrintSitrep = document.getElementById('btn-print-sitrep');
    const btnExportCsv = document.getElementById('btn-export-verified-csv');

    if (btnOpenSitrep && modalSitrep) {
        btnOpenSitrep.addEventListener('click', () => {
            const ts = document.getElementById('sitrep-timestamp');
            if (ts) ts.textContent = window.ResQTime.formatDateTime(new Date());
            const counts = { sev: 0, mod: 0, min: 0 };
            verifiedReports.forEach(item => {
                if (Object.prototype.hasOwnProperty.call(counts, item.severity)) counts[item.severity]++;
            });
            document.getElementById('sitrep-sev-count').textContent = counts.sev;
            document.getElementById('sitrep-mod-count').textContent = counts.mod;
            document.getElementById('sitrep-min-count').textContent = counts.min;
            document.getElementById('sitrep-total-count').textContent = verifiedReports.length;
            modalSitrep.style.display = 'flex';
        });
    }

    if (btnCloseSitrep) btnCloseSitrep.addEventListener('click', () => modalSitrep.style.display = 'none');
    if (btnCancelSitrep) btnCancelSitrep.addEventListener('click', () => modalSitrep.style.display = 'none');

    if (btnPrintSitrep) {
        btnPrintSitrep.addEventListener('click', () => {
            showToast('SITREP Extract Prepared', 'Verified damage summary ready for print or PDF export.', 'success');
            window.print();
        });
    }

    if (btnExportCsv) {
        btnExportCsv.addEventListener('click', () => {
            const rows = getFilteredReports();
            const quoteCsv = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
            const csvLines = [
                ['Report ID', 'Barangay', 'Municipality', 'Incident', 'Verified Severity', 'AI Initial', 'AI Score', 'Decision', 'Verified By', 'Timestamp'].join(','),
                ...rows.map(r => [
                    r.id,
                    quoteCsv(r.brgy),
                    quoteCsv(r.municipality),
                    quoteCsv(r.title),
                    sevLabels[r.severity],
                    r.aiInitial,
                    r.aiScore,
                    r.decision === 'confirmed' ? 'AI Confirmed' : 'Reclassified',
                    quoteCsv(r.officer),
                    quoteCsv(r.timestamp)
                ].join(','))
            ];

            const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `ResQ-Scan_Verified_Reports_${window.ResQTime.dateKey(new Date())}.csv`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);

            showToast('CSV Exported', `Exported ${rows.length} verified report records.`, 'success');
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (detailModal && detailModal.style.display === 'flex') detailModal.style.display = 'none';
            if (modalSitrep && modalSitrep.style.display === 'flex') modalSitrep.style.display = 'none';
        }
    });

    [detailModal, modalSitrep].forEach(modal => {
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) modal.style.display = 'none';
            });
        }
    });

    function normalizeVerifiedReport(row) {
        const sev = ['sev', 'mod', 'min'].includes(row.severity) ? row.severity : null;
        const aiSev = row.aiInitial || (row.ai_severity === 'sev' ? 'Severe' : row.ai_severity === 'min' ? 'Minor' : row.ai_severity === 'mod' ? 'Moderate' : 'Not recorded');
        const aiScore = row.aiScore || (typeof row.ai_confidence === 'number' ? `${Math.round(row.ai_confidence)}%` : (row.score || '—'));
        let photoUrl = row.photo_url || row.photoUrl || '';
        if (photoUrl && photoUrl.startsWith('/uploads')) {
            photoUrl = `${SERVER_BASE}${photoUrl}`;
        }
        const rawId = String(row.reportId || row.report_id || row.id || '');
        const cleanId = `#RPT-${rawId.replace(/\D/g, '').slice(-4).padStart(4, '0')}`;
        const rawCoords = Array.isArray(row.coords) ? row.coords : null;
        const lat = Number(row.lat ?? (rawCoords ? rawCoords[0] : NaN));
        const lng = Number(row.lng ?? (rawCoords ? rawCoords[1] : NaN));
        return {
            id: cleanId,
            tag: row.tag || row.category || 'DAMAGE REPORT',
            title: row.title || row.description || 'Damage report',
            desc: row.desc || row.ai_summary || '—',
            brgy: row.brgy || row.barangay || 'Barangay not provided',
            municipality: row.municipality || '',
            severity: sev,
            aiInitial: aiSev,
            aiScore,
            decision: row.decision || 'unknown',
            officer: row.officer || '—',
            role: row.role || 'Community Resident',
            timestamp: row.verified_at || row.created_at
                ? window.ResQTime.formatDateTime(row.verified_at || row.created_at)
                : (row.timestamp || row.submitted || '—'),
            notes: row.notes || '—',
            location: row.location || row.description || '',
            coords: Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null,
            photoUrl
        };
    }

    let lastVerifiedSig = null;

    async function loadVerifiedReports() {
        try {
            const res = await fetch(`${API_BASE}/reports`);
            if (!res.ok) throw new Error('Failed to fetch reports');
            const data = await res.json();
            const allReports = Array.isArray(data) ? data : (data.reports || []);
            const isVerified = report => Boolean(report.verified || report.status_code === 'verified');
            const list = allReports.filter(isVerified);
            const nextPendingCount = allReports.filter(report =>
                !isVerified(report) && (report.status_code === 'pending' || report.status === 'pending')
            ).length;
            const sig = allReports.map(r => `${r.id}:${r.status_code}:${r.severity}:${r.verified_at || ''}:${r.photo_url || ''}:${r.lat || ''}:${r.lng || ''}`).join('|');
            const hadLoadError = Boolean(reportLoadError);
            reportLoadError = '';
            pendingReportCount = nextPendingCount;
            if (sig !== lastVerifiedSig) {
                lastVerifiedSig = sig;
                verifiedReports.splice(0, verifiedReports.length, ...list.map(normalizeVerifiedReport));
                renderTable();
            } else if (hadLoadError) {
                renderTable();
            }
        } catch (error) {
            console.error('Unable to load verified reports:', error);
            reportLoadError = 'Could not load reports from the server. Check your connection and try again.';
            renderTable();
        }
    }

    renderTable();
    loadVerifiedReports();
    setInterval(loadVerifiedReports, 5000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) loadVerifiedReports();
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVerifiedReportsPage, { once: true });
} else {
    initVerifiedReportsPage();
}
