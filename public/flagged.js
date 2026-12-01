document.addEventListener('DOMContentLoaded', () => {
    const API_BASE = window.RESQ_API_BASE || (
        ['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.port === '5501'
            ? 'http://localhost:5000/api'
            : '/api'
    );
    const SERVER_BASE = API_BASE.replace(/\/api\/?$/, '');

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

    // Sidebar collapse matches the admin dashboard navigation behavior.
    const sidebarCollapseBtn = document.getElementById('sidebar-collapse-btn');
    if (sidebarCollapseBtn) {
        sidebarCollapseBtn.addEventListener('click', () => {
            const collapsed = document.body.classList.toggle('sidebar-collapsed');
            sidebarCollapseBtn.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
            sidebarCollapseBtn.setAttribute('title', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
            window.dispatchEvent(new Event('resize'));
        });
    }

    // 1. DATASET OF FLAGGED REPORTS & USER PROFILE LOCATION INTEGRATION

    function loadUserProfileIndex() {
        const byId = {};
        const byName = {};
        Object.values(byId).forEach(profile => {
            if (profile && profile.name) byName[profile.name] = profile;
        });

        try {
            const storedList = JSON.parse(localStorage.getItem('resq_user_profiles') || 'null');
            if (Array.isArray(storedList)) {
                storedList.forEach(profile => {
                    if (!profile || typeof profile !== 'object') return;
                    if (profile.id) byId[profile.id] = profile;
                    if (profile.name) byName[profile.name] = profile;
                });
            } else if (storedList && typeof storedList === 'object') {
                Object.entries(storedList).forEach(([key, profile]) => {
                    if (!profile || typeof profile !== 'object') return;
                    byId[profile.id || key] = profile;
                    if (profile.name) byName[profile.name] = profile;
                });
            }

            const singleProfile = JSON.parse(localStorage.getItem('resq_user_profile') || 'null');
            if (singleProfile && typeof singleProfile === 'object') {
                if (singleProfile.id) byId[singleProfile.id] = singleProfile;
                if (singleProfile.name) byName[singleProfile.name] = singleProfile;
            }
        } catch (err) {
            console.warn('Unable to read stored user profiles:', err);
        }

        return { byId, byName };
    }

    const userProfileIndex = loadUserProfileIndex();

    function cleanLocationPart(value) {
        if (value === null || value === undefined) return '';
        const text = String(value).trim();
        if (!text || text.toLowerCase() === 'null' || text.toLowerCase() === 'undefined') {
            return '';
        }
        return text;
    }

    function getAssociatedUserProfile(report) {
        if (!report) return null;
        if (report.userProfile && typeof report.userProfile === 'object') return report.userProfile;
        if (report.profile && typeof report.profile === 'object') return report.profile;
        if (report.user && typeof report.user === 'object') return report.user;

        const profileId = report.userId || report.reporterId;
        if (profileId && userProfileIndex.byId[profileId]) {
            return userProfileIndex.byId[profileId];
        }
        if (report.reporter && userProfileIndex.byName[report.reporter]) {
            return userProfileIndex.byName[report.reporter];
        }
        return null;
    }

    function formatUserLocation(profile, fallbackReport = null) {
        const source = profile || fallbackReport || {};
        const barangay = cleanLocationPart(source.barangay ?? source.Barangay ?? source.brgy);
        const municipality = cleanLocationPart(source.municipality ?? source.Municipality ?? source.city);
        const parts = [barangay, municipality].filter(Boolean);
        return {
            hasLocation: parts.length > 0,
            text: parts.length > 0 ? parts.join(', ') : 'Location unavailable'
        };
    }

    const flaggedReports = [];

    // 2. STATE & URL QUERY PARSER

    const urlParams = new URLSearchParams(window.location.search);
    let currentIncidentId = urlParams.get('id');
    let currentIndex = flaggedReports.findIndex(r => r.id === currentIncidentId);
    if (currentIndex === -1) currentIndex = -1;

    let currentReport = currentIndex >= 0 ? flaggedReports[currentIndex] : null;
    let selectedDecision = currentReport ? currentReport.severity : 'mod';
    let reportLoadError = '';
    const navQueueCount = document.getElementById('nav-queue-count');
    const navVerifiedRate = document.getElementById('nav-verified-rate');

    function getFilteredReports() {
        return flaggedReports;
    }

    function updateQueueBadges() {
        const remaining = flaggedReports.filter(r => !r.verified).length;
        if (navQueueCount) navQueueCount.textContent = String(remaining);
    }

    // Toast Utility
    const toastStack = document.getElementById('toast-stack');
    function showToast(title, message, type = 'info') {
        if (!toastStack) return;
        const toast = document.createElement('div');
        toast.className = `flagged-toast ${type}`;
        toast.innerHTML = `
            <div class="toast-body">
                <b>${title}</b>
                <p>${message}</p>
            </div>
        `;
        toastStack.appendChild(toast);
        setTimeout(() => {
            toast.style.transition = 'opacity .3s, transform .3s';
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(20px)';
            setTimeout(() => toast.remove(), 320);
        }, 3600);
    }

    // 3. MAPLIBRE MAP & HAZARD OVERLAY

    const mapElement = document.getElementById('flagged-map');
    let map = null;
    let hazardBadgeMarker = null;
    let reportMarker = null;
    let currentMapStyle = 'streets';

    const baseMapUrls = {
        satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
    };

    const baseMapAttributions = {
        satellite: 'Tiles &copy; Esri'
    };

    function buildFlaggedMapStyle(type) {
        if (type === 'satellite') {
            return {
                version: 8,
                sources: {
                    'flagged-basemap': {
                        type: 'raster',
                        tiles: [baseMapUrls.satellite],
                        tileSize: 256,
                        attribution: baseMapAttributions.satellite,
                        maxzoom: 19
                    }
                },
                layers: [{
                    id: 'flagged-basemap-layer',
                    type: 'raster',
                    source: 'flagged-basemap',
                    paint: {
                        'raster-fade-duration': 0,
                        'raster-resampling': 'linear'
                    }
                }]
            };
        }

        // Match the Admin Dashboard's default detailed street map.
        return 'https://tiles.openfreemap.org/styles/liberty';
    }

    function initMap() {
        if (!mapElement || typeof maplibregl === 'undefined') {
            console.error('MapLibre could not be loaded for the flagged report map.');
            return;
        }

        try {
            map = new maplibregl.Map({
                container: mapElement,
                style: buildFlaggedMapStyle(currentMapStyle),
                center: currentReport && currentReport.coords
                    ? [currentReport.coords[1], currentReport.coords[0]]
                    : [121.05, 13.82],
                zoom: currentReport && currentReport.coords ? 14 : 8,
                attributionControl: true,
                cooperativeGestures: false
            });

            map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

            map.on('error', (event) => {
                const message = event && event.error && event.error.message ? event.error.message : '';
                if (message) console.warn('ResQ-Scan flagged map:', message);
            });

            map.on('load', () => {
                map.resize();
                renderHazardBox();
            });

            map.on('style.load', () => {
                renderHazardBox();
            });

            window.addEventListener('resize', () => map && map.resize());
            requestAnimationFrame(() => map && map.resize());
        } catch (err) {
            console.error('Error initializing MapLibre flagged map:', err);
        }
    }

    function renderHazardBox() {
        if (!map || !map.isStyleLoaded()) return;
        if (hazardBadgeMarker) {
            hazardBadgeMarker.remove();
            hazardBadgeMarker = null;
        }
        if (reportMarker) {
            reportMarker.remove();
            reportMarker = null;
        }
        if (map.getLayer('flagged-hazard-fill')) map.removeLayer('flagged-hazard-fill');
        if (map.getLayer('flagged-hazard-outline')) map.removeLayer('flagged-hazard-outline');
        if (map.getSource('flagged-hazard')) map.removeSource('flagged-hazard');
        if (!currentReport) {
            return;
        }

        const sevColors = {
            sev: '#DC2626',
            mod: '#EAB308',
            min: '#16A34A'
        };
        const activeColor = sevColors[selectedDecision] || '#DC2626';
        const labelText = selectedDecision === 'sev' ? 'Severe' : selectedDecision === 'mod' ? 'Moderate' : 'Minor';

        if (currentReport.coords) {
            reportMarker = new maplibregl.Marker({ color: activeColor })
                .setLngLat([currentReport.coords[1], currentReport.coords[0]])
                .addTo(map);
        }
        if (!currentReport.bounds) {
            if (currentReport.coords) {
                map.flyTo({ center: [currentReport.coords[1], currentReport.coords[0]], zoom: 16, duration: 500 });
            }
            return;
        }

        // GeoJSON polygon follows the same report bounds as the original map.
        const ring = [
            [currentReport.bounds[0][1], currentReport.bounds[0][0]],
            [currentReport.bounds[1][1], currentReport.bounds[0][0]],
            [currentReport.bounds[1][1], currentReport.bounds[1][0]],
            [currentReport.bounds[0][1], currentReport.bounds[1][0]],
            [currentReport.bounds[0][1], currentReport.bounds[0][0]]
        ];
        const hazardFeature = {
            type: 'Feature',
            properties: {},
            geometry: { type: 'Polygon', coordinates: [ring] }
        };

        if (map.getLayer('flagged-hazard-fill')) map.removeLayer('flagged-hazard-fill');
        if (map.getLayer('flagged-hazard-outline')) map.removeLayer('flagged-hazard-outline');
        if (map.getSource('flagged-hazard')) map.removeSource('flagged-hazard');

        map.addSource('flagged-hazard', {
            type: 'geojson',
            data: hazardFeature
        });

        map.addLayer({
            id: 'flagged-hazard-fill',
            type: 'fill',
            source: 'flagged-hazard',
            paint: {
                'fill-color': activeColor,
                'fill-opacity': 0.08
            }
        });

        map.addLayer({
            id: 'flagged-hazard-outline',
            type: 'line',
            source: 'flagged-hazard',
            paint: {
                'line-color': activeColor,
                'line-width': 3.5
            }
        });

        // Keep the severity badge at the top-center when exact bounds are supplied.
        const topCenter = [
            (currentReport.bounds[0][1] + currentReport.bounds[1][1]) / 2,
            currentReport.bounds[1][0]
        ];
        const badgeElement = document.createElement('div');
        badgeElement.className = 'hazard-box-badge';
        badgeElement.textContent = labelText;

        hazardBadgeMarker = new maplibregl.Marker({
            element: badgeElement,
            anchor: 'bottom'
        }).setLngLat(topCenter).addTo(map);

        map.fitBounds([
            [currentReport.bounds[0][1], currentReport.bounds[0][0]],
            [currentReport.bounds[1][1], currentReport.bounds[1][0]]
        ], {
            padding: 50,
            duration: 900,
            maxZoom: 16
        });
    }

    // Switch base map only; all report details and actions remain unchanged.
    const tileStyleButtons = document.querySelectorAll('.tile-btn');
    tileStyleButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            tileStyleButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentMapStyle = btn.dataset.style === 'satellite' ? 'satellite' : 'streets';
            if (map) {
                map.setStyle(buildFlaggedMapStyle(currentMapStyle));
            }
        });
    });

    // 4. VIEW TOGGLE: GEOSPATIAL MAP VS DISASTER PHOTO

    const btnViewMap = document.getElementById('btn-view-map');
    const btnViewPhoto = document.getElementById('btn-view-photo');
    const photoOverlay = document.getElementById('photo-overlay');
    const mapStyleToggles = document.getElementById('map-style-toggles');
    const photoImg = document.getElementById('flagged-photo-img');
    const photoEmptyState = document.getElementById('photo-empty-state');
    const aiBoxTag = document.getElementById('ai-box-tag');

    if (photoImg) {
        photoImg.addEventListener('error', () => {
            photoImg.removeAttribute('src');
            photoImg.hidden = true;
            if (photoEmptyState) {
                photoEmptyState.textContent = 'Evidence photo file is unavailable.';
                photoEmptyState.hidden = false;
            }
            if (aiPhotoBox) aiPhotoBox.hidden = true;
        });
    }

    if (btnViewMap && btnViewPhoto) {
        btnViewMap.addEventListener('click', () => {
            btnViewMap.classList.add('active');
            btnViewPhoto.classList.remove('active');
            if (photoOverlay) photoOverlay.style.display = 'none';
            if (mapStyleToggles) mapStyleToggles.style.display = 'inline-flex';
            if (map) setTimeout(() => map.resize(), 50);
        });

        btnViewPhoto.addEventListener('click', () => {
            if (!currentReport) return;
            btnViewPhoto.classList.add('active');
            btnViewMap.classList.remove('active');
            if (photoOverlay) photoOverlay.style.display = 'flex';
            if (mapStyleToggles) mapStyleToggles.style.display = 'none';
            if (photoImg) {
                photoImg.hidden = !currentReport.photoUrl;
                if (currentReport.photoUrl) photoImg.src = currentReport.photoUrl;
                else photoImg.removeAttribute('src');
            }
            if (photoEmptyState) photoEmptyState.hidden = Boolean(currentReport.photoUrl);
            if (aiPhotoBox) aiPhotoBox.hidden = !currentReport.photoUrl;
            if (aiBoxTag) {
                aiBoxTag.textContent = `${currentReport.hazardType} • ${currentReport.score}`;
            }
        });
    }

    // 5. RENDER CURRENT REPORT DETAILS IN UI

    const headerReportId = document.getElementById('header-report-id');
    const queueCounterText = document.getElementById('queue-counter-text');
    const aiBadgePill = document.getElementById('ai-badge-pill');
    const aiScoreNumber = document.getElementById('ai-score-number');
    const DAMAGE_FEATURE_LABELS = {
        'ROOF OFF': 'Roof Detachment / Wind Damage',
        'COLLAPSE': 'Structural Failure / Wall Collapse',
        'WATER': 'Water Inundation / Flash Flood',
        'DEBRIS': 'Downed Trees / Blocked Route',
        'LANDSLIDE': 'Landslide / Soil Erosion',
        'STORM SURGE': 'Coastal Erosion / Storm Surge Damage',
        'POWER LINES': 'Downed Power Lines / Electrical Poles',
        'GROUND CRACKS': 'Ground Cracks / Road Damage',
        'BRIDGE COLLAPSE': 'Damaged Bridge / Road Collapse',
        'FIRE': 'Fire',
        'ASHFALL': 'Volcanic Ashfall Damage',
        'CROP DAMAGE': 'Crop / Farmland Damage',
        'FISHING BOATS': 'Damaged Fishing Boats / Fish Cages',
        'WATER SUPPLY': 'Water Supply / Pipe Damage',
        'COMMS': 'Communication Tower / Network Damage',
        'PUBLIC FACILITY': 'Damaged Public Facility / Evacuation Center',
        'HAZMAT': 'Fuel / Gas Leak / Chemical Spill'
    };

    function formatDamageFeature(hazardType) {
        const key = cleanLocationPart(hazardType).toUpperCase();
        if (!key) return 'Not specified';
        return DAMAGE_FEATURE_LABELS[key] || cleanLocationPart(hazardType);
    }

    const valLocation = document.getElementById('val-location');
    const valUserLocation = document.getElementById('val-user-location');
    const valDamageFeature = document.getElementById('val-damage-feature');
    const valReporter = document.getElementById('val-reporter');
    const valSubmitted = document.getElementById('val-submitted');
    const officerNote = document.getElementById('officer-note');
    const verifyStatusBar = document.getElementById('verify-status-bar');
    const photoReportId = document.getElementById('photo-report-id');
    const photoSeverityBadge = document.getElementById('photo-severity-badge');
    const photoLocationText = document.getElementById('photo-location-text');
    const photoDamageFeature = document.getElementById('photo-damage-feature');
    const photoDamageNotes = document.getElementById('photo-damage-notes');
    const photoReporterMeta = document.getElementById('photo-reporter-meta');
    const aiPhotoBox = document.getElementById('ai-photo-box');

    function syncPhotoOverlaySeverity(sev) {
        const sevClass = sev === 'sev' ? 'severe' : sev === 'mod' ? 'moderate' : 'minor';
        const sevLabel = sev === 'sev' ? 'Severe' : sev === 'mod' ? 'Moderate' : 'Minor';
        if (photoSeverityBadge) {
            photoSeverityBadge.className = `photo-hud-sev ${sevClass}`;
            photoSeverityBadge.textContent = sevLabel;
        }
        if (aiPhotoBox) {
            aiPhotoBox.className = `ai-box-marker ${sevClass}`;
        }
    }

    function renderReportUI(report) {
        if (!report) {
            selectedDecision = 'mod';
            if (headerReportId) headerReportId.textContent = reportLoadError ? 'Reports unavailable' : 'No pending reports';
            if (queueCounterText) queueCounterText.textContent = '0 of 0';
            if (aiScoreNumber) aiScoreNumber.textContent = '—';
            if (aiBadgePill) {
                aiBadgePill.className = 'severity-badge-pill';
                aiBadgePill.textContent = 'No report';
            }
            if (valUserLocation) valUserLocation.textContent = '—';
            if (valDamageFeature) valDamageFeature.textContent = '—';
            if (valLocation) valLocation.textContent = reportLoadError || 'No pending reports are available for review.';
            if (valReporter) valReporter.textContent = '—';
            if (valSubmitted) valSubmitted.textContent = '—';
            if (officerNote) {
                officerNote.value = '';
                officerNote.disabled = true;
            }
            if (verifyStatusBar) verifyStatusBar.style.display = 'none';
            if (photoImg) {
                photoImg.removeAttribute('src');
                photoImg.hidden = true;
            }
            if (photoEmptyState) photoEmptyState.hidden = true;
            if (aiPhotoBox) aiPhotoBox.hidden = true;
            if (photoReportId) photoReportId.textContent = '—';
            if (photoSeverityBadge) {
                photoSeverityBadge.className = 'photo-hud-sev';
                photoSeverityBadge.textContent = '—';
            }
            if (photoLocationText) photoLocationText.textContent = '—';
            if (photoDamageFeature) photoDamageFeature.textContent = '—';
            if (photoDamageNotes) photoDamageNotes.textContent = '—';
            if (photoReporterMeta) photoReporterMeta.textContent = '—';
            if (aiBoxTag) aiBoxTag.textContent = '';
            if (photoOverlay) photoOverlay.style.display = 'none';
            if (mapStyleToggles) mapStyleToggles.style.display = 'inline-flex';
            if (btnViewMap) btnViewMap.classList.add('active');
            if (btnViewPhoto) {
                btnViewPhoto.classList.remove('active');
                btnViewPhoto.disabled = true;
            }
            if (btnVerify) btnVerify.disabled = true;
            if (btnRequestPhoto) btnRequestPhoto.disabled = true;
            triageButtons.forEach(button => { button.disabled = true; });
            updateDecisionButtons('');
            if (map) map.fitBounds([[120.45, 13.35], [121.7, 14.25]], { padding: 38, duration: 300, maxZoom: 9 });
            renderHazardBox();
            window.history.replaceState({}, '', window.location.pathname);
            return;
        }

        selectedDecision = report.severity;
        reportLoadError = '';
        if (officerNote) officerNote.disabled = false;
        if (btnViewPhoto) btnViewPhoto.disabled = false;
        if (btnRequestPhoto) btnRequestPhoto.disabled = false;
        if (btnVerify) btnVerify.disabled = Boolean(report.verified);
        triageButtons.forEach(button => { button.disabled = Boolean(report.verified); });

        if (headerReportId) headerReportId.textContent = report.reportId;
        const visibleList = getFilteredReports();
        const visibleIdx = Math.max(0, visibleList.findIndex(r => r.id === report.id));
        if (queueCounterText) queueCounterText.textContent = `${visibleIdx + 1} of ${visibleList.length}`;

        // AI Result Card
        if (aiScoreNumber) aiScoreNumber.textContent = report.score;
        if (aiBadgePill) {
            aiBadgePill.className = `severity-badge-pill ${report.severity === 'sev' ? 'severe' : report.severity === 'mod' ? 'moderate' : 'minor'}`;
            aiBadgePill.textContent = report.severity === 'sev' ? 'Severe' : report.severity === 'mod' ? 'Moderate' : 'Minor';
        }

        const associatedProfile = getAssociatedUserProfile(report);
        const formattedLocation = formatUserLocation(associatedProfile, report);
        const formattedFeature = formatDamageFeature(report.hazardType);

        if (valUserLocation) {
            valUserLocation.textContent = formattedLocation.text;
            valUserLocation.classList.toggle('is-missing', !formattedLocation.hasLocation);
        }
        if (valDamageFeature) {
            valDamageFeature.textContent = formattedFeature;
        }
        if (valLocation) valLocation.textContent = report.location;
        if (valReporter) valReporter.textContent = report.reporter;
        if (valSubmitted) valSubmitted.textContent = report.submitted;

        // Officer Decision Triage Buttons
        updateDecisionButtons(selectedDecision);

        if (officerNote) officerNote.value = report.notes || '';
        if (verifyStatusBar) {
            verifyStatusBar.style.display = report.verified ? 'flex' : 'none';
        }

        // Update photo view if active
        if (photoImg) {
            photoImg.hidden = !report.photoUrl;
            if (report.photoUrl) photoImg.src = report.photoUrl;
            else photoImg.removeAttribute('src');
        }
        if (photoEmptyState) {
            photoEmptyState.textContent = report.photoUrl
                ? 'Evidence photo file is unavailable.'
                : 'Evidence photo is not available for this report.';
            photoEmptyState.hidden = Boolean(report.photoUrl);
        }
        if (aiPhotoBox) aiPhotoBox.hidden = !report.photoUrl;
        if (aiBoxTag) {
            aiBoxTag.textContent = `${report.hazardType} • ${report.score}`;
        }
        if (photoReportId) photoReportId.textContent = report.reportId;
        if (photoLocationText) photoLocationText.textContent = formattedLocation.text;
        if (photoDamageFeature) photoDamageFeature.textContent = formattedFeature;
        if (photoDamageNotes) photoDamageNotes.textContent = report.location || 'No additional notes';
        if (photoReporterMeta) photoReporterMeta.textContent = `${report.reporter} • ${report.submitted}`;
        syncPhotoOverlaySeverity(selectedDecision);

        // Update map hazard box
        renderHazardBox();

        // Update URL query state
        const newUrl = `${window.location.pathname}?id=${report.id}`;
        window.history.replaceState({ id: report.id }, '', newUrl);
    }

    function updateDecisionButtons(val) {
        const triageButtons = document.querySelectorAll('.triage-btn');
        triageButtons.forEach(btn => {
            if (btn.dataset.val === val) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
    }

    // 6. OFFICER TRIAGE BUTTONS & ACTIONS

    const triageButtons = document.querySelectorAll('.triage-btn');
    triageButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            selectedDecision = btn.dataset.val;
            updateDecisionButtons(selectedDecision);

            // Dynamically reflect decision on AI Result badge & map box
            if (aiBadgePill) {
                aiBadgePill.className = `severity-badge-pill ${selectedDecision === 'sev' ? 'severe' : selectedDecision === 'mod' ? 'moderate' : 'minor'}`;
                aiBadgePill.textContent = selectedDecision === 'sev' ? 'Severe' : selectedDecision === 'mod' ? 'Moderate' : 'Minor';
            }
            syncPhotoOverlaySeverity(selectedDecision);
            renderHazardBox();
        });
    });

    // Verify Report Button
    const btnVerify = document.getElementById('btn-verify-report');
    if (btnVerify) {
        btnVerify.addEventListener('click', async () => {
            if (!currentReport) return;
            btnVerify.disabled = true;
            try {
                await window.ResQAdminAuth.verifyReport(API_BASE, currentReport.id, {
                    severity: selectedDecision,
                    officer: 'Duty Officer (CDRRMO)',
                    notes: officerNote ? officerNote.value : ''
                });
            } catch (err) {
                showToast('Verification Failed', err.message, 'error');
                btnVerify.disabled = false;
                return;
            }

            currentReport.verified = true;
            currentReport.severity = selectedDecision;
            currentReport.notes = officerNote ? officerNote.value : '';

            // Persist verified state
            try {
                const verifiedList = JSON.parse(localStorage.getItem('resq_verified_ids') || '[]');
                if (!verifiedList.includes(currentReport.id)) {
                    verifiedList.push(currentReport.id);
                    localStorage.setItem('resq_verified_ids', JSON.stringify(verifiedList));
                }
            } catch (e) {
                console.warn('Storage sync failed:', e);
            }

            if (verifyStatusBar) verifyStatusBar.style.display = 'flex';
            updateQueueBadges();

            showToast(
                'Report Verified by DRRMO',
                `${currentReport.reportId} (${currentReport.brgy}) verified as ${selectedDecision.toUpperCase()}. Relief & clearance dispatched.`,
                'success'
            );
            btnVerify.disabled = true;

            // Auto-advance to next report after 1.4s if more exist
            setTimeout(() => {
                const nextPending = getFilteredReports().find(report => !report.verified);
                currentReport = nextPending || null;
                currentIndex = nextPending ? flaggedReports.findIndex(r => r.id === nextPending.id) : -1;
                renderReportUI(currentReport);
            }, 1400);
        });
    }

    // Request New Photo Button
    const btnRequestPhoto = document.getElementById('btn-request-photo');
    if (btnRequestPhoto) {
        btnRequestPhoto.addEventListener('click', () => {
            if (!currentReport) return;
            const noteText = officerNote && officerNote.value ? officerNote.value : 'Insufficient visual clarity for damage classification.';
            showToast(
                'Photo Re-Request Dispatched',
                `Prompt sent to ${currentReport.reporter} for ${currentReport.brgy}: "${noteText}"`,
                'warning'
            );
        });
    }

    // Previous / Next Report Navigation
    const btnPrevReport = document.getElementById('btn-prev-report');
    const btnNextReport = document.getElementById('btn-next-report');

    if (btnPrevReport) {
        btnPrevReport.addEventListener('click', () => {
            if (!currentReport) {
                showToast('Queue Notice', 'There are no pending reports to review.', 'info');
                return;
            }
            const visibleList = getFilteredReports();
            const pos = visibleList.findIndex(r => r.id === currentReport.id);
            if (pos > 0) {
                currentReport = visibleList[pos - 1];
                currentIndex = flaggedReports.findIndex(r => r.id === currentReport.id);
                renderReportUI(currentReport);
            } else {
                showToast('Queue Notice', 'You are at the first flagged report in this view.', 'info');
            }
        });
    }

    if (btnNextReport) {
        btnNextReport.addEventListener('click', () => {
            if (!currentReport) {
                showToast('Queue Notice', 'There are no pending reports to review.', 'info');
                return;
            }
            const visibleList = getFilteredReports();
            const pos = visibleList.findIndex(r => r.id === currentReport.id);
            if (pos < visibleList.length - 1) {
                currentReport = visibleList[pos + 1];
                currentIndex = flaggedReports.findIndex(r => r.id === currentReport.id);
                renderReportUI(currentReport);
            } else {
                showToast('Queue Notice', 'You are at the last flagged report in this view.', 'info');
            }
        });
    }

    function normalizeFlaggedReport(row, idx) {
        const rawCoords = Array.isArray(row.coords) ? row.coords
            : Array.isArray(row.coordinates) ? row.coordinates : [row.lat, row.lng];
        const coords = rawCoords.length === 2 && rawCoords.every(value =>
            value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value))
        )
            ? [Number(rawCoords[0]), Number(rawCoords[1])]
            : null;
        let photoUrl = row.photo_url || row.photoUrl || '';
        if (photoUrl && photoUrl.startsWith('/uploads')) {
            photoUrl = `${SERVER_BASE}${photoUrl}`;
        }
        const sev = ['sev', 'mod', 'min'].includes(row.severity) ? row.severity : 'mod';
        const scoreStr = typeof row.ai_confidence === 'number' ? `${Math.round(row.ai_confidence)}%` : (row.score || '—');
        const rawId = String(row.reportId || row.report_id || row.id || '');
        return {
            id: row.id || `inc-${idx + 1}`,
            reportId: `#RPT-${rawId.replace(/\D/g, '').slice(-4).padStart(4, '0')}`,
            userId: row.userId || '',
            brgy: row.barangay || row.brgy || 'Barangay not provided',
            municipality: row.municipality || '',
            location: row.location || row.description || row.title || 'Location description unavailable',
            reporter: row.reporter || row.role || 'Community Resident',
            submitted: row.created_at
                ? window.ResQTime.formatDateTime(row.created_at)
                : (row.submitted || row.time || '—'),
            score: scoreStr,
            severity: sev,
            hazardType: row.category || row.hazardType || 'WATER',
            coords,
            bounds: Array.isArray(row.bounds) ? row.bounds : null,
            notes: row.notes || '',
            verified: Boolean(row.verified || row.status_code === 'verified'),
            photoUrl
        };
    }

    let lastPendingSig = null;

    async function loadFlaggedReports() {
        try {
            const [pendingRes, allRes] = await Promise.all([
                fetch(`${API_BASE}/reports?status=pending`),
                fetch(`${API_BASE}/reports`)
            ]);
            if (!pendingRes.ok || !allRes.ok) throw new Error('Failed to fetch report queues');
            const pendingData = await pendingRes.json();
            const allData = await allRes.json();
            const list = Array.isArray(pendingData) ? pendingData : (pendingData.reports || []);
            const allReports = Array.isArray(allData) ? allData : (allData.reports || []);
            const verifiedCount = allReports.filter(report =>
                Boolean(report.verified || report.status_code === 'verified')
            ).length;
            if (navVerifiedRate) {
                navVerifiedRate.textContent = `${allReports.length ? Math.round((verifiedCount / allReports.length) * 100) : 0}%`;
            }
            const sig = list.map(r => `${r.id}:${r.severity}:${r.status_code}`).join('|');
            reportLoadError = '';
            if (sig !== lastPendingSig) {
                lastPendingSig = sig;
                const activeId = currentReport ? currentReport.id : currentIncidentId;
                flaggedReports.splice(0, flaggedReports.length, ...list.map(normalizeFlaggedReport));
                const idx = flaggedReports.findIndex(r => r.id === activeId);
                currentIndex = idx !== -1 ? idx : (flaggedReports.length ? 0 : -1);
                currentReport = currentIndex >= 0 ? flaggedReports[currentIndex] : null;
                currentIncidentId = currentReport ? currentReport.id : null;
                renderReportUI(currentReport);
                updateQueueBadges();
            }
        } catch (error) {
            console.error('Unable to load pending reports:', error);
            if (flaggedReports.length === 0) {
                reportLoadError = 'Could not load reports from the server. Check your connection and try again.';
                renderReportUI(null);
            }
        }
    }

    // 7. INITIAL RENDER
  
    initMap();
    renderReportUI(currentReport);
    updateQueueBadges();
    loadFlaggedReports();
    setInterval(loadFlaggedReports, 5000);
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) loadFlaggedReports();
    });

});
