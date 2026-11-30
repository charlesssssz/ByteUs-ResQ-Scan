(function (global) {
    const TIME_ZONE = 'Asia/Manila';

    function toDate(value) {
        const date = value instanceof Date ? value : new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    function formatDateTime(value) {
        const date = toDate(value);
        if (!date) return typeof value === 'string' && value.trim() ? value : '—';
        return `${new Intl.DateTimeFormat('en-PH', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: TIME_ZONE
        }).format(date)} PHT`;
    }

    function formatTime(value) {
        const date = toDate(value);
        if (!date) return typeof value === 'string' && value.trim() ? value : '—';
        return `${new Intl.DateTimeFormat('en-PH', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
            timeZone: TIME_ZONE
        }).format(date)} PHT`;
    }

    function dateKey(value) {
        const date = toDate(value);
        if (!date) return '';
        const parts = new Intl.DateTimeFormat('en-CA', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            timeZone: TIME_ZONE
        }).formatToParts(date);
        const partValues = Object.fromEntries(parts.map(part => [part.type, part.value]));
        return `${partValues.year}-${partValues.month}-${partValues.day}`;
    }

    global.ResQTime = Object.freeze({ formatDateTime, formatTime, dateKey });
})(window);
