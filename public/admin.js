function initDashboard() {
    const API_BASE = window.RESQ_API_BASE || (
        ['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.port === '5501'
            ? 'http://localhost:5000/api'
            : '/api'
    );

    // =========================================================================
    // 1. EOC DARK MODE TOGGLE & THEME PERSISTENCE
    // =========================================================================
    const themeToggleBtn = document.getElementById('theme-toggle');
    const savedTheme = localStorage.getItem('resq_theme') || 'light';

    function applyTheme(theme) {
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
        } else {
            document.documentElement.removeAttribute('data-theme');
        }
        localStorage.setItem('resq_theme', theme);
        // The selected base map does not need to change with the dashboard theme.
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

    // =========================================================================
    // 2. TOAST NOTIFICATION UTILITY (NO BROWSER ALERT)
    // =========================================================================
    const toastContainer = document.getElementById('toast-container');

    function showToast(title, message, type = 'info') {
        if (!toastContainer) return;

        const icons = {
            success: '✓',
            warning: '⚠',
            info: 'ℹ'
        };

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
        }, 4000);
    }


    // =========================================================================
    // USER ACCOUNT DROPDOWN
    // =========================================================================
    const accountToggle = document.getElementById('account-menu-toggle');
    const accountMenu = document.getElementById('account-menu');
    const usersAccountsBtn = document.getElementById('users-accounts-btn');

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

    // =========================================================================
    // 3. SIDEBAR NAVIGATION ACTIVE STATE
    // =========================================================================
    const navLinks = document.querySelectorAll('.nav a');
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            const href = (link.getAttribute('href') || '').trim();
            if (href === '' || href === '#') {
                e.preventDefault();
                return;
            }
            navLinks.forEach(item => {
                item.classList.remove('active');
                item.removeAttribute('aria-current');
            });
            link.classList.add('active');
            link.setAttribute('aria-current', 'page');
        });
    });

    // =========================================================================
    // 4. MAPLIBRE MAP & BASEMAP SWITCHING (BATANGAS PROVINCE)
    // =========================================================================
    const mapTarget = document.getElementById('map-canvas');
    const baseMapUrls = {
        grid: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        // Keep the existing Topographic and Satellite tile services unchanged.
        topo: 'https://a.tile.opentopomap.org/{z}/{x}/{y}.png',
        sat: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
    };
    const baseMapAttributions = {
        grid: 'Tiles &copy; Esri',
        topo: '&copy; OpenTopoMap',
        sat: 'Tiles &copy; Esri'
    };
    let currentViewType = 'grid';

    function buildBaseStyle(type) {
        const key = baseMapUrls[type] ? type : 'grid';

        // Disaster Grid uses OpenFreeMap's Liberty vector style for richer
        // street, road-shield, place-name and point-of-interest detail.
        // Topographic and Satellite remain on their existing raster sources.
        if (key === 'grid') {
            return 'https://tiles.openfreemap.org/styles/liberty';
        }

        return {
            version: 8,
            sources: {
                'resq-basemap': {
                    type: 'raster',
                    tiles: [baseMapUrls[key]],
                    tileSize: 256,
                    attribution: baseMapAttributions[key],
                    maxzoom: key === 'topo' ? 17 : 19
                }
            },
            layers: [{ id: 'resq-basemap-layer', type: 'raster', source: 'resq-basemap', paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }]
        };
    }

    const mapEngine = new maplibregl.Map({
        container: mapTarget,
        style: buildBaseStyle('grid'),
        center: [121.05, 13.82],
        zoom: 8,
        attributionControl: true,
        cooperativeGestures: false
    });
    mapEngine.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    mapEngine.on('error', (event) => {
        const message = event && event.error && event.error.message ? event.error.message : '';
        if (message) console.warn('ResQ-Scan map:', message);
    });

    function updateMapTileLayer() {
        mapEngine.setStyle(buildBaseStyle(currentViewType));
    }

    mapEngine.on('load', () => {
        mapEngine.resize();
        mapEngine.fitBounds([[120.45, 13.35], [121.7, 14.25]], { padding: 38, maxZoom: 9 });
    });
    window.addEventListener('resize', () => mapEngine.resize());
    requestAnimationFrame(() => mapEngine.resize());

    // Sidebar collapse toggle (does not alter map style, zoom, or layers)
    const sidebarCollapseBtn = document.getElementById('sidebar-collapse-btn');
    if (sidebarCollapseBtn) {
        sidebarCollapseBtn.addEventListener('click', () => {
            const collapsed = document.body.classList.toggle('sidebar-collapsed');
            sidebarCollapseBtn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
            sidebarCollapseBtn.setAttribute('title', collapsed ? 'Expand sidebar' : 'Collapse sidebar');

            // Update navigation tooltips while labels are visually hidden.
            navLinks.forEach(link => {
                const label = link.textContent.trim().replace(/\s+/g, ' ');
                link.setAttribute('title', label);
            });

            // Recalculate the map canvas after the sidebar transition.
            window.setTimeout(() => mapEngine.resize(), 270);
        });
    }


    const tabButtons = document.querySelectorAll('.tabs button');
    tabButtons.forEach(btn => btn.addEventListener('click', () => {
        tabButtons.forEach(b => {
            b.classList.remove('on');
            b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
        });
        btn.classList.add('on');
        currentViewType = btn.getAttribute('data-view') || 'grid';
        updateMapTileLayer();
    }));

    const map = {
        zoomIn: () => mapEngine.zoomIn({ duration: 180 }),
        zoomOut: () => mapEngine.zoomOut({ duration: 180 }),
        flyTo: (coords, zoom = 14, opts = {}) => mapEngine.flyTo({
            center: [coords[1], coords[0]],
            zoom,
            duration: Math.round((opts.duration || 1) * 1000)
        }),
        addLayer: marker => marker && marker.addTo(),
        removeLayer: marker => marker && marker.removeFrom(),
        hasLayer: marker => !!marker && marker.isOnMap === true
    };

    function makeMapMarker(coords, html, popupHtml = '') {
        const element = document.createElement('div');
        element.className = 'maplibre-marker-host';
        element.innerHTML = html;
        const popup = new maplibregl.Popup({ offset: 18, closeButton: true, closeOnClick: true });
        let content = popupHtml;
        const marker = new maplibregl.Marker({ element, anchor: 'center' })
            .setLngLat([coords[1], coords[0]])
            .addTo(mapEngine);
        const api = {
            isOnMap: true,
            addTo: () => { if (!api.isOnMap) { marker.addTo(mapEngine); api.isOnMap = true; } return api; },
            removeFrom: () => { if (api.isOnMap) { marker.remove(); popup.remove(); api.isOnMap = false; } },
            bindPopup: htmlText => { content = htmlText; return api; },
            setPopupContent: htmlText => { content = htmlText; },
            setIcon: icon => { element.innerHTML = icon.html; },
            openPopup: () => popup.setLngLat(marker.getLngLat()).setHTML(content || '').addTo(mapEngine),
            setLatLng: next => marker.setLngLat([next[1], next[0]])
        };
        element.addEventListener('click', () => api.openPopup());
        return api;
    }

    // =========================================================================
    // 5. RADAR PULSE MAP PINS & INCIDENT DATA STORE
    // =========================================================================
    function createRadarIcon(severity) {
        const isSevere = severity === 'sev';
        return { html: `<div class="radar-marker ${severity}">${isSevere ? '<span class="pulse-wave"></span>' : ''}<span class="pin-dot"></span></div>` };
    }

    // Live Metrics Counters
    const metrics = {
        sev: 0,
        mod: 0,
        min: 0,
        aw: 0
    };

    const metricSevereCount = document.getElementById('metric-severe-count');
    const metricModerateCount = document.getElementById('metric-moderate-count');
    const metricMinorCount = document.getElementById('metric-minor-count');
    const metricQueueCount = document.getElementById('metric-queue-count');
    const navQueueCount = document.getElementById('nav-queue-count');
    const navVerifiedRate = document.getElementById('nav-verified-rate');
    const badgeQueueCount = document.getElementById('badge-queue-count');

    function updateMetricsUI() {
        if (metricSevereCount) metricSevereCount.textContent = metrics.sev;
        if (metricModerateCount) metricModerateCount.textContent = metrics.mod;
        if (metricMinorCount) metricMinorCount.textContent = metrics.min;
        if (metricQueueCount) metricQueueCount.textContent = metrics.aw;
        if (navQueueCount) navQueueCount.textContent = metrics.aw;
        if (badgeQueueCount) badgeQueueCount.textContent = `${metrics.aw} queue`;
        const total = metrics.sev + metrics.mod + metrics.min + metrics.aw;
        const verified = metrics.sev + metrics.mod + metrics.min;
        if (navVerifiedRate) navVerifiedRate.textContent = `${total ? Math.round((verified / total) * 100) : 0}%`;
    }

    const incidentStore = [];

    function escapeMapText(value = '') {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function createPopupHTML(item) {
        const sevColors = {
            sev: { label: 'Severe', color: '#DC2626', bg: '#FEE2E2' },
            mod: { label: 'Moderate', color: '#D97706', bg: '#FEF3C7' },
            min: { label: 'Minor', color: '#059669', bg: '#D1FAE5' }
        };
        const current = sevColors[item.severity] || sevColors.sev;

        return `
            <div style="font-size:12px; line-height:1.45; min-width:210px; font-family:system-ui, sans-serif;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                    <b style="font-size:13px; color:#0F172A;">${item.brgy}${item.municipality ? `, ${item.municipality}` : ''}</b>
                    <span style="font-size:10px; font-weight:800; padding:2px 6px; border-radius:4px; text-transform:uppercase; background:${current.bg}; color:${current.color};">
                        ${current.label}
                    </span>
                </div>
                <div style="font-weight:700; color:#1E293B; margin-bottom:4px;">${item.title}</div>
                <div style="font-size:11px; color:#64748B; margin-bottom:8px;">${item.desc}</div>
                <div style="font-size:10px; color:#475569; border-top:1px solid #E2E8F0; padding-top:6px;">
                    <div><b>Report:</b> ${item.reportId || '#RPT-0000'}</div>
                    <div><b>Location:</b> ${item.location || item.title} · ${item.municipality || 'Municipality not recorded'}</div>
                    <div><b>Exact pin:</b> ${item.coords[0].toFixed(6)}, ${item.coords[1].toFixed(6)}</div>
                    <div><b>Source:</b> ${item.source} • <span style="font-family:monospace;">AI: ${item.score}</span></div>
                    <div><b>Status:</b> ${item.verified ? '<span style="color:#059669; font-weight:700;">✓ Verified by DRRMO</span>' : '<span style="color:#D97706; font-weight:700;">Preliminary (Awaiting Review)</span>'}</div>
                </div>
            </div>
        `;
    }

    // Attach incident markers to the map
    incidentStore.forEach(item => {
        const marker = makeMapMarker(item.coords, createRadarIcon(item.severity).html, createPopupHTML(item));
        item.marker = marker;
    });

    // =========================================================================
    // 6. HUMAN-IN-THE-LOOP VERIFICATION WORKFLOW (CONFIRM VS RECLASSIFY)
    // =========================================================================
    const incidentList = document.getElementById('incident-list');

    async function handleConfirmation(item, card) {
        if (item.verified || item.verificationPending) return;

        item.verificationPending = true;
        try {
            await window.ResQAdminAuth.verifyReport(API_BASE, item.id, {
                severity: item.severity,
                officer: 'Duty Officer (CDRRMO)',
                decision: 'confirmed'
            });
        } catch (error) {
            item.verificationPending = false;
            showToast('Verification Failed', error.message, 'error');
            return;
        }
        item.verificationPending = false;

        item.verified = true;
        item.verifiedSeverity = item.severity;

        // Decrement Awaiting Queue, Increment Severity Count
        if (metrics.aw > 0) metrics.aw--;
        metrics[item.severity]++;
        updateMetricsUI();

        // Update card visual oversight state
        const oversightContainer = card.querySelector('.human-oversight');
        if (oversightContainer) {
            oversightContainer.innerHTML = `
                <div class="verified-badge">
                    <span>✓</span> Verified: <strong>${item.severity === 'sev' ? 'Severe' : item.severity === 'mod' ? 'Moderate' : 'Minor'}</strong> <small>(DRRMO Confirmed)</small>
                </div>
            `;
        }

        card.classList.add('verified');

        // Update map marker popup
        if (item.marker) {
            item.marker.setPopupContent(createPopupHTML(item));
        }

        const sevLabel = item.severity === 'sev' ? 'Severe' : item.severity === 'mod' ? 'Moderate' : 'Minor';
        showToast('Classification Confirmed', `${item.brgy} damage validated as ${sevLabel} by DRRMO officer.`, 'success');
        if (typeof applyIncidentFilters === 'function') applyIncidentFilters();
    }

    async function handleReclassification(item, card, newSeverity) {
        if (!newSeverity || item.verificationPending || newSeverity === item.severity && item.verified) return;

        const oldSeverity = item.severity;
        item.verificationPending = true;
        try {
            await window.ResQAdminAuth.verifyReport(API_BASE, item.id, {
                severity: newSeverity,
                officer: 'Duty Officer (CDRRMO)',
                decision: 'reclassified'
            });
        } catch (error) {
            item.verificationPending = false;
            const select = card.querySelector('.reclass-select');
            if (select) select.value = oldSeverity;
            showToast('Verification Failed', error.message, 'error');
            return;
        }
        item.verificationPending = false;

        const oldSevLabel = oldSeverity === 'sev' ? 'Severe' : oldSeverity === 'mod' ? 'Moderate' : 'Minor';
        const newSevLabel = newSeverity === 'sev' ? 'Severe' : newSeverity === 'mod' ? 'Moderate' : 'Minor';

        // If previously not verified, decrement awaiting queue
        if (!item.verified) {
            if (metrics.aw > 0) metrics.aw--;
        } else {
            // Already verified once, decrement previous verified category
            if (metrics[oldSeverity] > 0) metrics[oldSeverity]--;
        }

        item.severity = newSeverity;
        item.verified = true;
        item.verifiedSeverity = newSeverity;
        item.reclassified = true;

        metrics[newSeverity]++;
        updateMetricsUI();

        // Update Card Styles & Badges
        card.classList.remove('sev', 'mod', 'min');
        card.classList.add(newSeverity, 'verified');
        card.setAttribute('data-severity', newSeverity);

        const tag = card.querySelector('.r2 .tag');
        if (tag) tag.textContent = newSevLabel;

        const oversightContainer = card.querySelector('.human-oversight');
        if (oversightContainer) {
            oversightContainer.innerHTML = `
                <div class="verified-badge reclassified">
                    <span>✓</span> Reclassified: <strong>${newSevLabel}</strong> <small>(from ${oldSevLabel} • DRRMO)</small>
                </div>
            `;
        }

        // Update map marker icon & popup
        if (item.marker) {
            item.marker.setIcon(createRadarIcon(newSeverity));
            item.marker.setPopupContent(createPopupHTML(item));
        }

        showToast('Severity Reclassified', `${item.brgy} reclassified from ${oldSevLabel} to ${newSevLabel} by DRRMO officer.`, 'warning');
        if (typeof applyIncidentFilters === 'function') applyIncidentFilters();
    }

    if (incidentList) {
        // Event delegation for confirm button
        incidentList.addEventListener('click', (e) => {
            const confirmBtn = e.target.closest('.btn-confirm');
            if (confirmBtn) {
                e.stopPropagation();
                const card = confirmBtn.closest('.inc');
                const incId = card.getAttribute('data-incident-id');
                const item = incidentStore.find(i => i.id === incId);
                if (item) {
                    handleConfirmation(item, card);
                }
                return;
            }

            // Click card to fly to marker on map
            const card = e.target.closest('.inc');
            if (card && !e.target.closest('select') && !e.target.closest('button') && !e.target.closest('.dd')) {
                const incId = card.getAttribute('data-incident-id');
                const item = incidentStore.find(i => i.id === incId);
                if (item && item.marker) {
                    map.flyTo(item.coords, 15, { duration: 1.2 });
                    item.marker.openPopup();
                }
            }
        });

        // Event delegation for reclassify select dropdown
        incidentList.addEventListener('change', (e) => {
            const reclassSelect = e.target.closest('.reclass-select');
            if (reclassSelect) {
                e.stopPropagation();
                const card = reclassSelect.closest('.inc');
                const incId = card.getAttribute('data-incident-id');
                const item = incidentStore.find(i => i.id === incId);
                if (item) {
                    handleReclassification(item, card, reclassSelect.value);
                }
            }
        });
    }

    // =========================================================================
    // 6B. AI-FLAGGED QUEUE FILTERS
    // =========================================================================
    const filterBtn = document.getElementById('filter-btn');
    const filterPanel = document.getElementById('filter-panel');
    const filterSeverity = document.getElementById('filter-severity');
    const filterSource = document.getElementById('filter-source');
    const filterStatus = document.getElementById('filter-status');
    const filterResetBtn = document.getElementById('filter-reset-btn');
    const filterIndicatorBar = document.getElementById('filter-indicator-bar');
    const filterIndicatorText = document.getElementById('filter-indicator-text');
    const filterClearBtn = document.getElementById('filter-clear-btn');
    const showingText = document.getElementById('showing-text');

    function applyIncidentFilters() {
        if (!incidentList) return;

        const sevVal = filterSeverity ? filterSeverity.value : 'all';
        const srcVal = filterSource ? filterSource.value : 'all';
        const statusVal = filterStatus ? filterStatus.value : 'all';

        const cards = [...incidentList.querySelectorAll('.inc')];
        let visibleCount = 0;

        cards.forEach(card => {
            const incId = card.getAttribute('data-incident-id');
            const item = incidentStore.find(i => i.id === incId);
            const cardSev = item ? item.severity : (card.getAttribute('data-severity') || '');
            const cardSrc = item ? item.source : ((card.querySelector('.source-tag') || {}).textContent || '').trim();
            const cardVerified = item ? !!item.verified : card.classList.contains('verified');

            const matchSev = sevVal === 'all' || cardSev === sevVal;
            const matchSrc = srcVal === 'all' || cardSrc === srcVal;
            const matchStatus = statusVal === 'all'
                || (statusVal === 'verified' && cardVerified)
                || (statusVal === 'pending' && !cardVerified);

            const show = matchSev && matchSrc && matchStatus;
            card.style.display = show ? '' : 'none';
            if (show) visibleCount++;
        });

        let emptyState = incidentList.querySelector('.filter-empty-state');
        if (visibleCount === 0) {
            if (!emptyState) {
                emptyState = document.createElement('div');
                emptyState.className = 'filter-empty-state';
                incidentList.appendChild(emptyState);
            }
            const hasReports = cards.length > 0;
            emptyState.innerHTML = hasReports
                ? '<b>No matching reports</b><p>No reports match the selected filters.</p><button type="button" class="filter-reset-btn" id="filter-empty-reset">Clear Filters</button>'
                : '<b>No reports yet</b><p>Submitted reports will appear here after they are saved.</p>';
            const emptyReset = emptyState.querySelector('#filter-empty-reset');
            if (emptyReset) emptyReset.onclick = resetIncidentFilters;
        } else if (emptyState) {
            emptyState.remove();
        }

        const activeLabels = [];
        if (sevVal !== 'all') activeLabels.push(sevVal === 'sev' ? 'Severe' : sevVal === 'mod' ? 'Moderate' : 'Minor');
        if (srcVal !== 'all') activeLabels.push(srcVal);
        if (statusVal !== 'all') activeLabels.push(statusVal === 'verified' ? 'Verified' : 'Pending Review');

        const activeCount = activeLabels.length;
        if (filterBtn) {
            filterBtn.classList.toggle('active', activeCount > 0);
            filterBtn.textContent = activeCount > 0 ? `Filters (${activeCount})` : 'Filters';
        }

        if (filterIndicatorBar && filterIndicatorText) {
            if (activeCount > 0) {
                filterIndicatorText.textContent = `Filtered: ${activeLabels.join(' • ')}`;
                filterIndicatorBar.hidden = false;
            } else {
                filterIndicatorBar.hidden = true;
            }
        }

        if (showingText) {
            const totalQueue = Math.max(metrics.aw + cards.filter(c => {
                const item = incidentStore.find(i => i.id === c.getAttribute('data-incident-id'));
                return item && item.verified;
            }).length, cards.length);
            showingText.textContent = activeCount > 0
                ? `Showing ${visibleCount} matching of ${cards.length} reports`
                : `Showing ${cards.length} of ${totalQueue} reports`;
        }
    }

    function resetIncidentFilters() {
        [filterSeverity, filterSource, filterStatus].forEach(sel => {
            if (!sel) return;
            sel.value = 'all';
            sel.dispatchEvent(new Event('change', { bubbles: true }));
        });
        applyIncidentFilters();
    }

    if (filterBtn && filterPanel) {
        filterBtn.addEventListener('click', () => {
            const isHidden = filterPanel.hidden;
            filterPanel.hidden = !isHidden;
            filterBtn.setAttribute('aria-expanded', String(isHidden));
        });
    }

    [filterSeverity, filterSource, filterStatus].forEach(sel => {
        if (sel) sel.addEventListener('change', applyIncidentFilters);
    });
    if (filterResetBtn) filterResetBtn.addEventListener('click', resetIncidentFilters);
    if (filterClearBtn) filterClearBtn.addEventListener('click', resetIncidentFilters);

    // =========================================================================
    // 7. DASHBOARD SUMMARY METRICS (INFORMATIONAL ONLY)
    // =========================================================================
    // These cards display live totals only. updateMetricsUI() refreshes the
    // counts after incident verification or reclassification. They do not
    // filter the map or the AI-flagged photo queue.

    // =========================================================================
    // 9. SITREP PDF & MSWDO BARANGAY SUMMARY MODALS (CLEAN PREVIEW)
    // =========================================================================
    const btnSitrep = document.getElementById('btn-sitrep');
    const modalSitrep = document.getElementById('modal-sitrep-preview');
    const btnCloseSitrep = document.getElementById('btn-close-sitrep-modal');
    const btnCancelSitrep = document.getElementById('btn-cancel-sitrep');
    const btnPrintSitrep = document.getElementById('btn-print-sitrep');

    const btnMswdo = document.getElementById('btn-mswdo-summary');
    const modalMswdo = document.getElementById('modal-mswdo-preview');
    const btnCloseMswdo = document.getElementById('btn-close-mswdo-modal');
    const btnCancelMswdo = document.getElementById('btn-cancel-mswdo');
    const btnExportMswdoCsv = document.getElementById('btn-export-mswdo-csv');
    const mswdoTableBody = document.getElementById('mswdo-table-body');

    // SITREP Trigger
    if (btnSitrep) {
        btnSitrep.addEventListener('click', () => {
            const timeEl = document.getElementById('sitrep-timestamp');
            if (timeEl) timeEl.textContent = window.ResQTime.formatDateTime(new Date());

            const sevEl = document.getElementById('sitrep-sev-count');
            const modEl = document.getElementById('sitrep-mod-count');
            const minEl = document.getElementById('sitrep-min-count');
            const awEl = document.getElementById('sitrep-aw-count');

            if (sevEl) sevEl.textContent = metrics.sev;
            if (modEl) modEl.textContent = metrics.mod;
            if (minEl) minEl.textContent = metrics.min;
            if (awEl) awEl.textContent = metrics.aw;

            if (modalSitrep) modalSitrep.style.display = 'flex';
        });
    }

    if (btnCloseSitrep) btnCloseSitrep.addEventListener('click', () => modalSitrep.style.display = 'none');
    if (btnCancelSitrep) btnCancelSitrep.addEventListener('click', () => modalSitrep.style.display = 'none');

    if (btnPrintSitrep) {
        btnPrintSitrep.addEventListener('click', () => {
            showToast('SITREP Report Generated', 'Official SITREP PDF preview prepared for printing and transmission to NDRRMC.', 'success');
            window.print();
        });
    }

    // MSWDO Summary Trigger
    if (btnMswdo) {
        btnMswdo.addEventListener('click', () => {
            if (mswdoTableBody) {
                // Aggregate counts per barangay
                const aggregated = {};

                incidentStore.forEach(i => {
                    if (!aggregated[i.brgy]) {
                        aggregated[i.brgy] = { sev: 0, mod: 0, min: 0, aw: 0, verifiedCount: 0, total: 0 };
                    }
                    aggregated[i.brgy].total++;
                    if (i.verified) {
                        aggregated[i.brgy].verifiedCount++;
                        aggregated[i.brgy][i.severity]++;
                    } else {
                        aggregated[i.brgy].aw++;
                    }
                });

                mswdoTableBody.innerHTML = Object.entries(aggregated).map(([brgy, d]) => {
                    const priority = d.sev > 0 ? '<span style="color:#DC2626; font-weight:800;">Tier 1 (High)</span>'
                        : d.mod > 0 ? '<span style="color:#D97706; font-weight:700;">Tier 2 (Moderate)</span>'
                            : '<span style="color:#059669; font-weight:600;">Tier 3 (Standard)</span>';

                    const status = d.aw === 0 ? '<span style="color:#059669; font-weight:700;">✓ Fully Verified</span>'
                        : `<span style="color:#D97706;">${d.aw} Pending Review</span>`;

                    return `
                        <tr>
                            <td><b>${brgy}</b></td>
                            <td style="color:#DC2626; font-weight:700;">${d.sev}</td>
                            <td style="color:#D97706; font-weight:700;">${d.mod}</td>
                            <td style="color:#059669; font-weight:700;">${d.min}</td>
                            <td>${d.aw}</td>
                            <td>${status}</td>
                            <td>${priority}</td>
                        </tr>
                    `;
                }).join('');
            }

            if (modalMswdo) modalMswdo.style.display = 'flex';
        });
    }

    if (btnCloseMswdo) btnCloseMswdo.addEventListener('click', () => modalMswdo.style.display = 'none');
    if (btnCancelMswdo) btnCancelMswdo.addEventListener('click', () => modalMswdo.style.display = 'none');

    // CSV Download
    if (btnExportMswdoCsv) {
        btnExportMswdoCsv.addEventListener('click', () => {
            const csvRows = [
                ['Barangay', 'Severe Damage', 'Moderate Damage', 'Minor Damage', 'Awaiting Verification', 'DRRMO Status'],
                ...incidentStore.map(i => [
                    i.brgy,
                    i.severity === 'sev' && i.verified ? '1' : '0',
                    i.severity === 'mod' && i.verified ? '1' : '0',
                    i.severity === 'min' && i.verified ? '1' : '0',
                    i.verified ? '0' : '1',
                    i.verified ? 'DRRMO Confirmed' : 'Preliminary AI'
                ])
            ];

            const csvContent = 'data:text/csv;charset=utf-8,' + csvRows.map(e => e.join(',')).join('\n');
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement('a');
            link.setAttribute('href', encodedUri);
            link.setAttribute('download', `ResQ-Scan_MSWDO_Barangay_Summary_${Date.now()}.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();

            showToast('CSV Exported', 'Barangay summary downloaded for MSWDO logistics planning.', 'success');
        });
    }

    // Close modals on ESC key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (modalSitrep && modalSitrep.style.display === 'flex') modalSitrep.style.display = 'none';
            if (modalMswdo && modalMswdo.style.display === 'flex') modalMswdo.style.display = 'none';
        }
    });

    // Close modals on backdrop click
    [modalSitrep, modalMswdo].forEach(m => {
        if (m) {
            m.addEventListener('click', (e) => {
                if (e.target === m) m.style.display = 'none';
            });
        }
    });

    // =========================================================================
    // 10. PROVINCE-WIDE EVACUATION-CENTER AREA REFERENCES
    // =========================================================================
    const evacuationCenters = window.BATANGAS_EVACUATION_CENTERS;
    if (!Array.isArray(evacuationCenters)) {
        console.error('Evacuation-center reference data could not be loaded.');
        showToast('Evacuation References Unavailable', 'The province-wide center list could not be loaded. Please reload the dashboard.', 'error');
    }
    const evacuationCenterMarkers = [];
    (Array.isArray(evacuationCenters) ? evacuationCenters : []).forEach(center => {
        const location = [center.barangay, center.municipality].filter(Boolean).join(', ');
        const popup = `<div style="font-size:12px;line-height:1.45;min-width:190px;">
            <b>${center.name}</b>
            <div>${location}</div>
            <div>${center.precision}; pin is not a confirmed building location.</div>
            <div>${center.reported}. Current availability and capacity are unverified.</div>
            <div>Source: ${center.sourceLabel}</div>
        </div>`;
        evacuationCenterMarkers.push(makeMapMarker(
            [center.lat, center.lng],
            '<div class="evac-marker">E</div>',
            popup
        ));
    });
    const evacLayerGroup = {
        isOnMap: true,
        addTo() {
            evacuationCenterMarkers.forEach(marker => marker.addTo());
            evacLayerGroup.isOnMap = true;
            return evacLayerGroup;
        },
        removeFrom() {
            evacuationCenterMarkers.forEach(marker => marker.removeFrom());
            evacLayerGroup.isOnMap = false;
        }
    };

    const chkEvac = document.getElementById('ov-evac');
    if (chkEvac) chkEvac.addEventListener('change', e => e.target.checked ? evacLayerGroup.addTo() : evacLayerGroup.removeFrom());

    // =========================================================================
    // 11. MODERN ACCESSIBLE CUSTOM DROPDOWN ENGINE (MATCHING USER PORTAL)
    // =========================================================================
    function enhanceSelects(root = document) {
        root.querySelectorAll('select').forEach(sel => {
            if (sel.dataset.dd) return;
            sel.dataset.dd = '1';

            const wrap = document.createElement('div');
            wrap.className = 'dd';
            sel.parentNode.insertBefore(wrap, sel);
            wrap.appendChild(sel);
            sel.tabIndex = -1;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'dd-btn';
            btn.setAttribute('aria-haspopup', 'listbox');
            btn.setAttribute('aria-expanded', 'false');
            if (sel.getAttribute('aria-label')) btn.setAttribute('aria-label', sel.getAttribute('aria-label'));
            btn.innerHTML = '<span class="dd-label"></span><svg class="i chev"><use href="#chevron-down" /></svg>';

            const menu = document.createElement('div');
            menu.className = 'dd-menu';
            menu.setAttribute('role', 'listbox');
            wrap.append(btn, menu);

            let opts = [];
            let items = [];
            let search = null;
            let searchWrap = null;
            const empty = document.createElement('div');
            empty.className = 'dd-empty';
            empty.textContent = 'No matches found';
            empty.hidden = true;

            const label = btn.querySelector('.dd-label');
            function sync() {
                const o = sel.options[sel.selectedIndex];
                const ph = !o || o.disabled || o.value === '';
                label.textContent = o ? o.textContent : '';
                label.classList.toggle('ph', ph);
                btn.disabled = sel.disabled;
                items.forEach((d, i) => d.setAttribute('aria-selected', String(!ph && opts[i] === o)));
            }

            function build() {
                menu.innerHTML = '';
                opts = [...sel.options];
                search = null;
                if (opts.length > 5) {
                    searchWrap = document.createElement('div');
                    searchWrap.className = 'dd-search-wrap';
                    searchWrap.innerHTML = `
                    <svg class="i dd-search-icon" viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    <input type="text" class="dd-search" placeholder="Search options..." aria-label="Search options">
                `;
                    search = searchWrap.querySelector('.dd-search');
                    menu.appendChild(searchWrap);
                    search.addEventListener('input', () => { filter(search.value); mark(0); });
                    search.addEventListener('click', e => e.stopPropagation());
                }

                items = opts.map(o => {
                    const d = document.createElement('div');
                    d.className = 'dd-opt';
                    d.setAttribute('role', 'option');
                    d.dataset.value = o.value;
                    d.textContent = o.textContent;
                    if (o.disabled) d.setAttribute('aria-disabled', 'true');
                    d.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (d.getAttribute('aria-disabled') !== 'true') pick(d);
                    });
                    menu.appendChild(d);
                    return d;
                });

                empty.hidden = true;
                menu.appendChild(empty);
                sync();
            }

            const visible = () => items.filter(d => d.getAttribute('aria-disabled') !== 'true' && d.style.display !== 'none');
            let hl = -1;
            function mark(i) {
                const v = visible();
                items.forEach(d => d.classList.remove('hl'));
                if (!v.length) return;
                hl = (i + v.length) % v.length;
                v[hl].classList.add('hl');
                v[hl].scrollIntoView({ block: 'nearest' });
            }

            function close() {
                wrap.classList.remove('open');
                btn.setAttribute('aria-expanded', 'false');
                const card = wrap.closest('.inc');
                if (card) card.classList.remove('dd-active');
            }

            function open() {
                document.querySelectorAll('.dd.open').forEach(x => {
                    x.classList.remove('open');
                    const b = x.querySelector('.dd-btn');
                    if (b) b.setAttribute('aria-expanded', 'false');
                    const c = x.closest('.inc');
                    if (c) c.classList.remove('dd-active');
                });
                const r = btn.getBoundingClientRect();
                const scrollParent = btn.closest('.list');
                const bottomBound = scrollParent ? Math.min(window.innerHeight, scrollParent.getBoundingClientRect().bottom) : window.innerHeight;
                const topBound = scrollParent ? Math.max(0, scrollParent.getBoundingClientRect().top) : 0;
                wrap.classList.toggle('up', bottomBound - r.bottom < 180 && r.top - topBound > 140);
                wrap.classList.toggle('right', r.left + 220 > window.innerWidth);
                wrap.classList.add('open');
                btn.setAttribute('aria-expanded', 'true');
                const card = wrap.closest('.inc');
                if (card) card.classList.add('dd-active');
                if (search) { search.value = ''; filter(''); search.focus(); }
                mark(Math.max(0, visible().findIndex(d => d.getAttribute('aria-selected') === 'true')));
            }

            function filter(q) {
                q = q.trim().toLowerCase();
                let n = 0;
                items.forEach(d => {
                    const m = !q || d.textContent.toLowerCase().includes(q);
                    d.style.display = m ? '' : 'none';
                    if (m) n++;
                });
                empty.hidden = n > 0;
            }

            function pick(d) {
                sel.value = d.dataset.value;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                sync();
                close();
                btn.focus();
            }

            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                wrap.classList.contains('open') ? close() : open();
            });

            wrap.addEventListener('keydown', (e) => {
                const isOpen = wrap.classList.contains('open');
                if (e.key === 'Escape' && isOpen) { e.stopPropagation(); close(); btn.focus(); }
                else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (!isOpen) open(); else mark(hl + (e.key === 'ArrowDown' ? 1 : -1));
                } else if (e.key === 'Enter' && isOpen) {
                    const v = visible(); if (v[hl]) { e.preventDefault(); pick(v[hl]); }
                } else if (e.key === 'Tab') close();
            });

            sel.addEventListener('change', sync);
            sel.addEventListener('dd:refresh', build);

            const formParent = sel.closest('form');
            if (formParent) formParent.addEventListener('reset', () => setTimeout(sync, 0));
            build();
        });

        // Full Screen GIS View Toggle (Map Footer)
        const fullscreenGisBtn = document.getElementById('fullscreen-gis');
        const spatialMapCard = document.getElementById('spatial-map-card');
        if (fullscreenGisBtn && spatialMapCard) {
            fullscreenGisBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                try {
                    if (!document.fullscreenElement) {
                        await spatialMapCard.requestFullscreen();
                    } else {
                        await document.exitFullscreen();
                    }
                } catch (_) {
                    spatialMapCard.classList.toggle('is-fullscreen');
                    mapEngine.resize();
                }
            });

            document.addEventListener('fullscreenchange', () => {
                const isFs = document.fullscreenElement === spatialMapCard;
                fullscreenGisBtn.textContent = isFs ? 'Exit Full Screen GIS ✕' : 'Full Screen GIS View →';
                setTimeout(() => mapEngine.resize(), 120);
            });
        }
    }

    document.addEventListener('click', () => {
        document.querySelectorAll('.dd.open').forEach(x => {
            x.classList.remove('open');
            const b = x.querySelector('.dd-btn');
            if (b) b.setAttribute('aria-expanded', 'false');
            const c = x.closest('.inc');
            if (c) c.classList.remove('dd-active');
        });
    });

    const sosMarkers = [];

    function renderIncidentCard(item) {
        const card = document.createElement('article');
        const sevTitle = item.severity === 'sev' ? 'Severe' : item.severity === 'mod' ? 'Moderate' : 'Minor';
        card.className = `inc ${item.severity}${item.verified ? ' verified' : ''}`;
        card.setAttribute('data-severity', item.severity);
        card.setAttribute('data-incident-id', item.id);
        card.setAttribute('title', 'Click to locate on map');

        const sourceClass = item.source === 'Field Volunteer' ? 'plain-source' : 'resident-source';
        const oversightHtml = item.verified
            ? `<div class="verified-badge"><span>✓</span> Verified: <strong>${sevTitle}</strong> <small>(DRRMO ${item.reclassified ? 'Reclassified' : 'Confirmed'})</small></div>`
            : `<button class="btn-confirm" data-action="confirm" title="Validate AI prediction as ${sevTitle}">Confirm</button>
               <div class="reclass-wrapper">
                   <select class="reclass-select" aria-label="Reclassify Severity">
                       <option value="" disabled selected>Reclassify...</option>
                       <option value="sev">Severe</option>
                       <option value="mod">Moderate</option>
                       <option value="min">Minor</option>
                   </select>
               </div>`;

        card.innerHTML = `
            <div class="thumb"><span>${item.tag || 'HAZARD'}</span></div>
            <div class="body">
                <span class="source-tag ${sourceClass}">${item.source}</span>
                <div class="r1"><b>${item.brgy}${item.municipality ? `, ${item.municipality}` : ''} <span style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--muted);margin-left:4px;">${item.reportId || item.id}</span></b><time>${item.time}</time></div>
                <div class="r2"><span>AI score: <b>${item.score}</b></span><span class="tag">${sevTitle}</span></div>
                <p class="snip">${item.title}</p>
            </div>
            <div class="human-oversight">${oversightHtml}</div>
        `;
        return card;
    }

    let lastReportsSig = null;
    let lastSosSig = '';

    async function syncLiveDashboardData() {
        try {
            const [repRes, sosRes] = await Promise.all([
                fetch(`${API_BASE}/reports`),
                fetch(`${API_BASE}/sos`)
            ]);

            if (repRes.ok) {
                const repData = await repRes.json();
                const list = Array.isArray(repData) ? repData : (repData.reports || []);
                const nextReportsSig = list.map(r => `${r.id}:${r.status_code}:${r.severity}`).join('|');

                if (nextReportsSig !== lastReportsSig) {
                    const isFirstSync = lastReportsSig === null;
                    lastReportsSig = nextReportsSig;
                    incidentStore.forEach(item => item.marker && item.marker.remove());
                    incidentStore.length = 0;

                    metrics.sev = 0;
                    metrics.mod = 0;
                    metrics.min = 0;
                    metrics.aw = 0;

                    list.forEach(row => {
                        const sev = ['sev', 'mod', 'min'].includes(row.severity) ? row.severity : 'mod';
                        const isVerified = Boolean(row.verified || row.status_code === 'verified');
                        const rawCoords = Array.isArray(row.coords) && row.coords.length === 2
                            ? row.coords
                            : [Number(row.lat), Number(row.lng)];
                        const coords = rawCoords.every(Number.isFinite) ? rawCoords : null;

                        const normalized = {
                            id: row.id,
                            reportId: `#RPT-${String(row.reportId || row.report_id || row.id).replace(/\D/g, '').slice(-4).padStart(4, '0')}`,
                            brgy: row.brgy || row.barangay || 'Barangay not provided',
                            municipality: row.municipality || '',
                            location: row.location || row.description || row.title || 'Location description unavailable',
                            title: row.title || row.description || 'Damage report',
                            desc: row.desc || row.ai_summary || 'Submitted via ResQ-Scan.',
                            tag: row.tag || row.category || 'HAZARD',
                            severity: sev,
                            source: row.source || (String(row.role || '').toLowerCase().includes('volunteer') ? 'Field Volunteer' : 'Resident Upload'),
                            score: row.score || (typeof row.ai_confidence === 'number' ? `${Math.round(row.ai_confidence)}%` : '—'),
                            time: row.created_at ? window.ResQTime.formatDateTime(row.created_at) : (row.time || '—'),
                            coords,
                            verified: isVerified,
                            verifiedSeverity: isVerified ? sev : null,
                            reclassified: row.decision === 'reclassified'
                        };

                        if (isVerified) {
                            metrics[sev]++;
                        } else {
                            metrics.aw++;
                        }

                        if (normalized.coords) {
                            normalized.marker = makeMapMarker(normalized.coords, createRadarIcon(normalized.severity).html, createPopupHTML(normalized));
                        }
                        incidentStore.push(normalized);
                    });

                    updateMetricsUI();

                    if (incidentList) {
                        incidentList.innerHTML = '';
                        incidentStore.forEach(item => incidentList.appendChild(renderIncidentCard(item)));
                        enhanceSelects(incidentList);
                        applyIncidentFilters();
                    }

                    if (!isFirstSync && list.length > 0) {
                        showToast('Live Queue Updated', 'New or updated field report synced to Command Dashboard.', 'info');
                    }
                }
            }

            if (sosRes.ok) {
                const sosData = await sosRes.json();
                const alerts = Array.isArray(sosData) ? sosData : (sosData.sos_alerts || []);
                const nextSosSig = alerts.map(a => a.id).join('|');

                if (nextSosSig !== lastSosSig) {
                    lastSosSig = nextSosSig;
                    sosMarkers.forEach(marker => marker.removeFrom());
                    sosMarkers.length = 0;

                    let alertsWithoutExactPin = 0;
                    alerts.forEach(alert => {
                        const hasCoordinates = alert.lat !== null && alert.lat !== undefined && alert.lat !== ''
                            && alert.lng !== null && alert.lng !== undefined && alert.lng !== '';
                        const lat = Number(alert.lat);
                        const lng = Number(alert.lng);
                        if (!hasCoordinates || !Number.isFinite(lat) || !Number.isFinite(lng)) {
                            alertsWithoutExactPin++;
                            return;
                        }
                        const sosHtml = `<div class="radar-marker sev" title="SOS Alert"><span class="pulse-wave"></span><span class="pin-dot" style="background:#DC2626;border:2px solid #FFF;"></span></div>`;
                        const popupHtml = `
                            <div style="font-size:12px;line-height:1.45;min-width:200px;font-family:system-ui,sans-serif;">
                                <div style="color:#DC2626;font-weight:800;margin-bottom:4px;">SOS ALERT — ${escapeMapText(alert.sos_type || 'Emergency')}</div>
                                <div><b>Location:</b> ${escapeMapText([alert.barangay, alert.municipality].filter(Boolean).join(', ') || 'Location unavailable')}</div>
                                ${alert.address ? `<div><b>Address:</b> ${escapeMapText(alert.address)}</div>` : ''}
                                <div><b>People:</b> ${escapeMapText(alert.people_count || '1')}</div>
                                ${alert.contact ? `<div><b>Contact:</b> ${escapeMapText(alert.contact)}</div>` : ''}
                            </div>`;
                        sosMarkers.push(makeMapMarker([lat, lng], sosHtml, popupHtml));
                    });

                    if (alerts.length > 0) {
                        showToast('SOS Alerts Received', `${alerts.length - alertsWithoutExactPin} alert(s) have exact map pins; ${alertsWithoutExactPin} require location review. Call the listed contact for dispatch.`, 'warning');
                    }
                }
            }
        } catch (error) {
            console.error('Unable to sync dashboard reports:', error);
        }
    }

    enhanceSelects();
    applyIncidentFilters();
    syncLiveDashboardData();
    setInterval(syncLiveDashboardData, 5000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) syncLiveDashboardData();
    });

}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDashboard, { once: true });
} else {
    initDashboard();
}
