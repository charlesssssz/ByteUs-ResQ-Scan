(function () {
    const SESSION_KEY = 'resq_admin_session';
    let loginInProgress = null;

    function showLoginDialog(apiBase) {
        if (loginInProgress) return loginInProgress;

        loginInProgress = new Promise((resolve, reject) => {
            const overlay = document.createElement('div');
            overlay.style.cssText = 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:rgba(15,23,42,.65);padding:20px;';
            const dialog = document.createElement('form');
            dialog.style.cssText = 'width:min(100%,420px);padding:28px;background:#fff;color:#172033;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.25);font:16px/1.5 Arial,sans-serif;';
            dialog.setAttribute('role', 'dialog');
            dialog.setAttribute('aria-modal', 'true');
            dialog.setAttribute('aria-labelledby', 'resq-admin-login-title');
            dialog.innerHTML = `
                <h2 id="resq-admin-login-title" style="margin:0 0 8px;font-size:22px;">Admin verification login</h2>
                <p style="margin:0 0 18px;">Enter the configured admin password to verify reports.</p>
                <label for="resq-admin-password" style="display:block;margin-bottom:6px;font-weight:600;">Admin password</label>
                <input id="resq-admin-password" type="password" autocomplete="current-password" required
                    style="box-sizing:border-box;width:100%;padding:11px 12px;border:1px solid #9aa4b2;border-radius:6px;font:inherit;">
                <p class="resq-admin-login-error" role="alert" style="min-height:24px;margin:8px 0;color:#b42318;"></p>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px;">
                    <button type="button" class="resq-admin-login-cancel" style="padding:9px 14px;">Cancel</button>
                    <button type="submit" style="padding:9px 14px;">Sign in</button>
                </div>
            `;
            overlay.appendChild(dialog);
            document.body.appendChild(overlay);

            const passwordInput = dialog.querySelector('#resq-admin-password');
            const errorMessage = dialog.querySelector('.resq-admin-login-error');
            const cancelButton = dialog.querySelector('.resq-admin-login-cancel');

            function close() {
                overlay.remove();
                loginInProgress = null;
            }

            cancelButton.addEventListener('click', () => {
                close();
                reject(new Error('Admin login was cancelled.'));
            });

            dialog.addEventListener('submit', async event => {
                event.preventDefault();
                const submitButton = dialog.querySelector('button[type="submit"]');
                submitButton.disabled = true;
                errorMessage.textContent = '';
                try {
                    const response = await fetch(`${apiBase}/admin/login`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ password: passwordInput.value })
                    });
                    const result = await response.json().catch(() => ({}));
                    if (!response.ok) throw new Error(result.error || `Admin login failed (${response.status}).`);
                    sessionStorage.setItem(SESSION_KEY, 'authenticated');
                    close();
                    resolve();
                } catch (error) {
                    errorMessage.textContent = error.message;
                    passwordInput.select();
                    submitButton.disabled = false;
                }
            });

            passwordInput.focus();
        }).finally(() => {
            loginInProgress = null;
        });

        return loginInProgress;
    }

    async function verifyReport(apiBase, reportId, details) {
        const baseUrl = String(apiBase).replace(/\/+$/, '');
        for (let attempt = 0; attempt < 2; attempt++) {
            if (!sessionStorage.getItem(SESSION_KEY)) await showLoginDialog(baseUrl);

            const response = await fetch(`${baseUrl}/reports/${encodeURIComponent(reportId)}/verify`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(details)
            });
            const result = await response.json().catch(() => ({}));

            if (response.status === 401 && attempt === 0) {
                sessionStorage.removeItem(SESSION_KEY);
                continue;
            }
            if (!response.ok) throw new Error(result.error || `Report verification failed (${response.status}).`);
            return result;
        }

        throw new Error('Admin login expired. Please try verifying the report again.');
    }

    window.ResQAdminAuth = Object.freeze({ verifyReport });
})();
